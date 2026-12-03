import { getUserById } from "@/data/user";
import {
  type CheckoutLineItemLike,
  resolveMkdirsPaidPlan,
  validateMkdirsCheckoutPayment,
} from "@/lib/payment-security";
import { sendMessageToDiscord } from "@/lib/discord";
import { sendPaymentSuccessEmail } from "@/lib/mail";
import { stripe } from "@/lib/stripe";
import { PricePlans, ProPlanStatus, SponsorPlanStatus } from "@/lib/submission";
import { getItemLinkInWebsite } from "@/lib/utils";
import { sanityClient } from "@/sanity/lib/client";
import type { Order } from "@/sanity.types";
import { headers } from "next/headers";
import type Stripe from "stripe";

type CheckoutItemSnapshot = {
  _id: string;
  _rev: string;
  paid?: boolean | null;
  order?: { _id?: string | null } | null;
  slug?: { current?: string | null } | null;
  submitter?: { _id?: string | null } | null;
};

function getStripeCustomerId(session: Stripe.Checkout.Session): string | null {
  if (typeof session.customer === "string") return session.customer;
  return session.customer && "id" in session.customer
    ? session.customer.id
    : null;
}

function getPaymentIntentId(session: Stripe.Checkout.Session): string | undefined {
  if (typeof session.payment_intent === "string") return session.payment_intent;
  return session.payment_intent?.id;
}

async function getItemSnapshot(itemId: string) {
  return sanityClient.fetch<CheckoutItemSnapshot | null>(
    `*[_type == "item" && _id == $itemId][0] {
      _id,
      _rev,
      paid,
      order->{_id},
      slug,
      submitter->{_id}
    }`,
    { itemId },
  );
}

async function getOrderBySessionId(orderId: string) {
  return sanityClient.fetch<Order | null>(
    '*[_type == "order" && _id == $orderId][0]',
    { orderId },
  );
}

async function createDuplicatePaymentRecord(input: {
  orderId: string;
  session: Stripe.Checkout.Session;
  userId: string;
  itemId: string;
  priceId: string;
  pricePlan: "pro" | "sponsor";
  amountTotal: number;
  currency: string;
  duplicateOfId?: string | null;
}) {
  const {
    orderId,
    session,
    userId,
    itemId,
    priceId,
    pricePlan,
    amountTotal,
    currency,
    duplicateOfId,
  } = input;

  const duplicateOrder = {
    _id: orderId,
    _type: "order" as const,
    user: { _type: "reference" as const, _ref: userId },
    item: { _type: "reference" as const, _ref: itemId },
    status: "duplicate" as const,
    date: new Date().toISOString(),
    stripeSessionId: session.id,
    stripePaymentIntentId: getPaymentIntentId(session),
    stripePriceId: priceId,
    pricePlan,
    amountTotal,
    currency,
    duplicateOfId: duplicateOfId ?? undefined,
    notificationStatus: "failed" as const,
  };

  await sanityClient.createIfNotExists(
    duplicateOrder as unknown as Parameters<typeof sanityClient.createIfNotExists>[0],
  );
}

async function deliverOrderNotifications(input: {
  orderId: string;
  order: Order;
  session: Stripe.Checkout.Session;
  user: Awaited<ReturnType<typeof getUserById>>;
  item: CheckoutItemSnapshot;
}): Promise<boolean> {
  const { orderId, session, item } = input;
  const user = input.user;
  if (!user?.email || !item.slug?.current) {
    console.error("Payment notification cannot be delivered: user email or item slug is missing");
    return false;
  }

  try {
    const itemLink = getItemLinkInWebsite(item.slug.current);
    const customerId = getStripeCustomerId(session) ?? "";
    const userName = user.name ?? "Customer";
    const amount = (input.order.amountTotal ?? 0) / 100;

    if (!input.order.emailSentAt) {
      await sendPaymentSuccessEmail(userName, user.email, itemLink);
      await sanityClient.patch(orderId).set({
        emailSentAt: new Date().toISOString(),
      }).commit();
    }

    if (!input.order.discordSentAt) {
      await sendMessageToDiscord(session.id, customerId, userName, amount);
      await sanityClient.patch(orderId).set({
        discordSentAt: new Date().toISOString(),
      }).commit();
    }

    await sanityClient.patch(orderId).set({
      notificationStatus: "sent",
    }).commit();
    return true;
  } catch (error) {
    console.error("Payment committed but a downstream notification failed:", error);
    try {
      await sanityClient.patch(orderId).set({
        notificationStatus: "pending",
      }).commit();
    } catch (statusError) {
      console.error("Failed to persist pending notification state:", statusError);
    }
    return false;
  }
}

export async function POST(req: Request) {
  const signature = headers().get("Stripe-Signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !webhookSecret) {
    console.error("Stripe webhook signature or webhook secret is missing");
    return new Response("Webhook is not configured", { status: 500 });
  }

  const body = await req.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return new Response("Invalid webhook signature", { status: 400 });
  }

  if (event.type === "checkout.session.async_payment_failed") {
    console.warn("Stripe asynchronous payment failed:", event.id);
    return new Response(null, { status: 200 });
  }

  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return new Response(null, { status: 200 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") {
    // Some asynchronous methods emit checkout.session.completed before the
    // funds settle. The later async_payment_succeeded event is authoritative.
    return new Response(null, { status: 200 });
  }

  const userId = session.metadata?.userId;
  const itemId = session.metadata?.itemId;
  const requestedPlan = session.metadata?.pricePlan;
  if (!userId || !itemId || !requestedPlan || !session.metadata?.priceId) {
    console.error("Paid Stripe session is missing required server metadata:", session.id);
    return new Response(null, { status: 200 });
  }

  let expectedPlan;
  try {
    expectedPlan = resolveMkdirsPaidPlan(requestedPlan);
  } catch (error) {
    console.error("Paid Stripe session references an unconfigured plan:", error);
    return new Response("Stripe price configuration error", { status: 500 });
  }

  try {
    const user = await getUserById(userId);
    const item = await getItemSnapshot(itemId);
    if (!user || !item) {
      console.error("Paid Stripe session references an unknown user or item:", session.id);
      return new Response(null, { status: 200 });
    }

    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 2,
      expand: ["data.price"],
    });

    const validation = validateMkdirsCheckoutPayment({
      session,
      lineItems: lineItems.data as unknown as CheckoutLineItemLike[],
      expected: expectedPlan,
      item,
      user,
    });

    if (!validation.ok) {
      console.error("Rejected Stripe checkout session:", session.id, validation.reason);
      return new Response(null, { status: 200 });
    }

    const orderId = `stripe-${session.id}`;
    const existingOrder = await getOrderBySessionId(orderId);
    if (existingOrder) {
      if (
        existingOrder.status === "success" &&
        existingOrder.notificationStatus !== "sent"
      ) {
        const delivered = await deliverOrderNotifications({
          orderId,
          order: existingOrder,
          session,
          user,
          item,
        });
        return new Response(null, { status: delivered ? 200 : 500 });
      }
      return new Response(null, { status: 200 });
    }

    const paymentDetails = {
      stripeSessionId: session.id,
      stripePaymentIntentId: getPaymentIntentId(session),
      stripePriceId: validation.priceId,
      pricePlan: validation.plan,
      amountTotal: validation.amountTotal,
      currency: validation.currency,
    };

    // A second completed session for an already-paid item is recorded as a
    // duplicate payment for manual reconciliation; it never grants the item
    // paid status a second time and does not trigger an automatic refund.
    if (item.paid || item.order?._id) {
      await createDuplicatePaymentRecord({
        orderId,
        session,
        userId,
        itemId,
        ...paymentDetails,
        duplicateOfId: item.order?._id,
      });
      console.error("Duplicate payment recorded for manual reconciliation:", session.id);
      return new Response(null, { status: 200 });
    }

    const orderDocument = {
      _id: orderId,
      _type: "order" as const,
      user: { _type: "reference" as const, _ref: userId },
      item: { _type: "reference" as const, _ref: itemId },
      status: "success" as const,
      date: new Date().toISOString(),
      ...paymentDetails,
      notificationStatus: "pending" as const,
    };

    try {
      const transaction = sanityClient.transaction();
      transaction.createIfNotExists(
        orderDocument as unknown as Parameters<typeof sanityClient.createIfNotExists>[0],
      );
      transaction.patch(itemId, (patch) =>
        patch.ifRevisionId(item._rev).set({
          paid: true,
          featured: true,
          pricePlan: validation.plan,
          sponsor: validation.plan === PricePlans.SPONSOR,
          proPlanStatus:
            validation.plan === PricePlans.PRO
              ? ProPlanStatus.SUCCESS
              : ProPlanStatus.SUBMITTING,
          sponsorPlanStatus:
            validation.plan === PricePlans.SPONSOR
              ? SponsorPlanStatus.SUCCESS
              : SponsorPlanStatus.SUBMITTING,
          order: {
            _type: "reference",
            _ref: orderId,
          },
        }),
      );
      await transaction.commit();
    } catch (transactionError) {
      // Concurrent webhook deliveries or separate checkout sessions can race
      // on the same item revision. Re-read state before deciding to retry.
      const [savedOrder, latestItem] = await Promise.all([
        getOrderBySessionId(orderId),
        getItemSnapshot(itemId),
      ]);

      if (savedOrder) {
        const delivered = savedOrder.status === "success"
          ? await deliverOrderNotifications({ orderId, order: savedOrder, session, user, item: latestItem ?? item })
          : true;
        return new Response(null, { status: delivered ? 200 : 500 });
      }

      if (latestItem?.paid || latestItem?.order?._id) {
        await createDuplicatePaymentRecord({
          orderId,
          session,
          userId,
          itemId,
          ...paymentDetails,
          duplicateOfId: latestItem.order?._id,
        });
        console.error("Concurrent duplicate payment recorded:", session.id);
        return new Response(null, { status: 200 });
      }

      console.error("Stripe payment transaction failed:", transactionError);
      return new Response(null, { status: 500 });
    }

    const order = await getOrderBySessionId(orderId);
    if (!order) {
      console.error("Payment transaction committed but order could not be read:", orderId);
      return new Response(null, { status: 500 });
    }

    const delivered = await deliverOrderNotifications({
      orderId,
      order,
      session,
      user,
      item,
    });
    return new Response(null, { status: delivered ? 200 : 500 });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    return new Response(null, { status: 500 });
  }
}
