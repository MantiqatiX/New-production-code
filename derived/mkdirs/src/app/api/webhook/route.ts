import { createHash } from "node:crypto";
import { getUserById } from "@/data/user";
import { sendMessageToDiscord } from "@/lib/discord";
import { sendPaymentSuccessEmail } from "@/lib/mail";
import {
  resolveMkdirsPaidPlan,
  validateMkdirsCheckoutPayment,
  type CheckoutLineItemLike,
  type CheckoutSessionLike,
} from "@/lib/payment-security";
import { stripe } from "@/lib/stripe";
import { PricePlans, ProPlanStatus, SponsorPlanStatus } from "@/lib/submission";
import { getItemLinkInWebsite } from "@/lib/utils";
import { sanityClient } from "@/sanity/lib/client";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemSimpleFields } from "@/sanity/lib/queries";
import type { Order } from "@/sanity.types";
import type { ItemInfo } from "@/types";
import type Stripe from "stripe";

type PaymentItem = ItemInfo & {
  _rev: string;
};

type PaymentOrder = Order & {
  notificationLeaseUntil?: string;
  emailSentAt?: string;
  discordSentAt?: string;
  discordSkippedAt?: string;
};

function getId(value: string | { id: string } | null | undefined): string | null {
  if (typeof value === "string") return value;
  return value?.id ?? null;
}

function getOrderId(sessionId: string): string {
  const digest = createHash("sha256").update(sessionId).digest("hex");
  return `order.${digest}`;
}

async function updateNotificationStatus(
  orderId: string,
  status: "sent" | "failed",
): Promise<boolean> {
  try {
    await sanityClient
      .patch(orderId)
      .set({ notificationStatus: status })
      .unset(["notificationLeaseUntil"])
      .commit();
    return true;
  } catch (error) {
    console.error("Unable to update order notification status:", error);
    return false;
  }
}

async function stampNotificationChannel(
  orderId: string,
  channel: "email" | "discord" | "discordSkipped",
): Promise<void> {
  const sentAt = new Date().toISOString();
  const patch = sanityClient.patch(orderId);
  if (channel === "email") {
    await patch.set({ emailSentAt: sentAt }).commit();
  } else if (channel === "discord") {
    await patch.set({ discordSentAt: sentAt }).commit();
  } else {
    await patch.set({ discordSkippedAt: sentAt }).commit();
  }
}

/**
 * A short revision-checked lease prevents two concurrent Stripe deliveries from
 * sending the same notification at the same time. Each successful channel is
 * stamped independently; retrying an order therefore skips completed channels.
 */
async function dispatchOrderNotifications(input: {
  order: PaymentOrder;
  session: Stripe.Checkout.Session;
  user: NonNullable<Awaited<ReturnType<typeof getUserById>>>;
  item: PaymentItem;
}): Promise<"sent" | "failed" | "busy"> {
  const { order, session, user, item } = input;
  const now = Date.now();
  if (
    order.notificationLeaseUntil &&
    Date.parse(order.notificationLeaseUntil) > now
  ) {
    return "busy";
  }

  try {
    await sanityClient
      .patch(order._id)
      .ifRevisionId(order._rev)
      .set({
        notificationLeaseUntil: new Date(now + 120_000).toISOString(),
      })
      .commit();
  } catch (error) {
    // Another delivery claimed the lease or the order changed since it was read.
    console.info("Payment notification dispatch already claimed:", order._id, error);
    return "busy";
  }

  let complete = true;
  const customerId = getId(session.customer);
  const userName = user.name ?? user.email ?? "Customer";
  const amount = (order.amountTotal ?? session.amount_total ?? 0) / 100;

  if (order.status === "success" && !order.emailSentAt) {
    if (user.email && item.slug?.current) {
      try {
        await sendPaymentSuccessEmail(
          userName,
          user.email,
          getItemLinkInWebsite(item.slug.current),
        );
        await stampNotificationChannel(order._id, "email");
      } catch (error) {
        complete = false;
        console.error("Payment success email delivery failed:", error);
      }
    } else {
      complete = false;
      console.error("Payment email cannot be sent: user email or item slug is missing");
    }
  }

  if (!order.discordSentAt && !order.discordSkippedAt) {
    if (!customerId) {
      complete = false;
      console.error("Payment Discord notification cannot be sent: Stripe customer is missing");
    } else {
      try {
        const result = await sendMessageToDiscord(
          session.id,
          customerId,
          userName,
          amount,
          order.status === "duplicate" ? "duplicate-payment" : "purchase",
        );
        await stampNotificationChannel(
          order._id,
          result === "sent" ? "discord" : "discordSkipped",
        );
      } catch (error) {
        complete = false;
        console.error("Payment Discord notification delivery failed:", error);
      }
    }
  }

  const statusSaved = await updateNotificationStatus(
    order._id,
    complete ? "sent" : "failed",
  );
  return complete && statusSaved ? "sent" : "failed";
}

async function loadPaymentContext(userId: string, itemId: string) {
  const [user, item] = await Promise.all([
    getUserById(userId),
    sanityFetch<PaymentItem>({
      query: `*[_type == "item" && _id == $id][0] {
        ${itemSimpleFields}
        _rev,
        order
      }`,
      params: { id: itemId },
      disableCache: true,
    }),
  ]);
  return { user, item };
}

/**
 * Stripe webhook handler. Fulfillment is derived from the signed Stripe event
 * and checked against server-owned prices, customer identity, item ownership,
 * and the actual Stripe line item.
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");

  if (!webhookSecret) {
    return new Response("Stripe webhook is not configured", { status: 503 });
  }
  if (!signature) {
    return new Response("Missing Stripe signature", { status: 400 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return new Response("Invalid Stripe signature", { status: 400 });
  }

  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return new Response(null, { status: 200 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const metadata = session.metadata ?? {};
  const userId = metadata.userId;
  const itemId = metadata.itemId;

  if (!userId || !itemId || !session.id) {
    console.error("Stripe checkout session is missing required metadata:", session.id);
    return new Response("Checkout metadata is incomplete", { status: 400 });
  }

  const orderId = getOrderId(session.id);

  try {
    // If fulfillment already committed, retry only outstanding notifications.
    // The order ID is derived from the signed Stripe session ID.
    const existingOrder = await sanityClient.getDocument<PaymentOrder>(orderId);
    if (existingOrder) {
      if (existingOrder.notificationStatus === "sent") {
        return Response.json({ received: true, duplicate: true });
      }

      const { user, item } = await loadPaymentContext(userId, itemId);
      if (!user || !item) {
        return new Response("Notification context is unavailable", { status: 500 });
      }

      const dispatch = await dispatchOrderNotifications({
        order: existingOrder,
        session,
        user,
        item,
      });
      if (dispatch !== "sent") {
        // A concurrent dispatcher owns the lease. Return 5xx so Stripe retries
        // after the lease expires instead of acknowledging undelivered work.
        return new Response("Payment notification dispatch is not complete", {
          status: 500,
        });
      }
      return Response.json({
        received: true,
        duplicate: true,
        notificationDispatch: dispatch,
      });
    }

    const plan = resolveMkdirsPaidPlan(metadata.pricePlan);
    const [user, item, lineItems] = await Promise.all([
      getUserById(userId),
      sanityFetch<PaymentItem>({
        query: `*[_type == "item" && _id == $id][0] {
          ${itemSimpleFields}
          _rev,
          order
        }`,
        params: { id: itemId },
        disableCache: true,
      }),
      stripe.checkout.sessions.listLineItems(session.id, {
        limit: 2,
        expand: ["data.price"],
      }),
    ]);

    if (!user || !item) {
      console.error("Stripe fulfillment could not resolve the user or item:", {
        userId,
        itemId,
      });
      return new Response("Purchase records are not available yet", { status: 500 });
    }

    const validation = validateMkdirsCheckoutPayment({
      session: session as unknown as CheckoutSessionLike,
      lineItems: lineItems.data as unknown as CheckoutLineItemLike[],
      expected: plan,
      item: {
        _id: item._id,
        paid: item.paid,
        submitter: item.submitter ? { _id: item.submitter._id } : null,
      },
      user: {
        _id: user._id,
        stripeCustomerId: user.stripeCustomerId,
      },
      allowAlreadyPaid: true,
    });

    if (!validation.ok) {
      console.error("Stripe checkout payment validation failed:", {
        sessionId: session.id,
        reason: validation.reason,
      });
      return new Response("Checkout payment validation failed", { status: 400 });
    }

    const customerId = getId(session.customer);
    const paymentIntentId = getId(session.payment_intent);
    const isDuplicatePayment = item.paid === true || Boolean(item.order?._ref);

    const orderDocument = {
      _id: orderId,
      _type: "order",
      user: { _type: "reference", _ref: user._id },
      item: { _type: "reference", _ref: item._id },
      status: isDuplicatePayment ? "duplicate" : "success",
      date: new Date().toISOString(),
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      stripePriceId: validation.priceId,
      pricePlan: validation.plan,
      amountTotal: validation.amountTotal,
      currency: validation.currency,
      duplicateOfId: isDuplicatePayment ? item.order?._ref ?? null : null,
      notificationStatus: "pending",
    };

    if (isDuplicatePayment) {
      await sanityClient.transaction().createIfNotExists(orderDocument).commit();
    } else {
      await sanityClient
        .transaction()
        .createIfNotExists(orderDocument)
        .patch(item._id, (patch) =>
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
            order: { _type: "reference", _ref: orderId },
          }),
        )
        .commit();
    }

    const savedOrder = await sanityClient.getDocument<PaymentOrder>(orderId);
    if (!savedOrder) {
      console.error("Payment record was not readable after commit:", orderId);
      return new Response("Payment record could not be verified", { status: 500 });
    }

    const dispatch = await dispatchOrderNotifications({
      order: savedOrder,
      session,
      user,
      item,
    });

    if (dispatch === "failed") {
      return new Response("Payment committed; notification delivery will retry", {
        status: 500,
      });
    }

    if (isDuplicatePayment) {
      console.error(
        "Duplicate payment recorded for manual reconciliation; no second entitlement granted:",
        session.id,
      );
    }

    return Response.json({
      received: true,
      duplicatePayment: isDuplicatePayment,
      notificationDispatch: dispatch,
    });
  } catch (error) {
    console.error("Stripe checkout fulfillment failed:", error);
    // Stripe retries 5xx responses. The deterministic order ID, revision
    // checks and atomic Sanity transaction make fulfillment retries idempotent.
    return new Response("Unable to fulfill Stripe checkout", { status: 500 });
  }
}
