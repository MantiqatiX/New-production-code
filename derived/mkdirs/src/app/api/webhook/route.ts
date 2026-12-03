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
import type { ItemInfo } from "@/types";
import type Stripe from "stripe";

type PaymentItem = ItemInfo & {
  _rev: string;
};

function getId(value: string | { id: string } | null | undefined): string | null {
  if (typeof value === "string") return value;
  return value?.id ?? null;
}

function getOrderId(sessionId: string): string {
  const digest = createHash("sha256").update(sessionId).digest("hex");
  return `order.${digest}`;
}

async function updateNotificationStatus(orderId: string, status: "sent" | "failed") {
  try {
    await sanityClient
      .patch(orderId)
      .set({ notificationStatus: status })
      .commit();
  } catch (error) {
    console.error("Unable to update order notification status:", error);
  }
}

/**
 * Stripe webhook handler. All fulfillment writes are derived from the signed
 * Stripe event and verified against server-owned prices, customer identity,
 * item ownership and the actual Stripe line item.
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
    // A deterministic order ID makes a Stripe retry or concurrent duplicate
    // delivery idempotent at the Sanity document boundary.
    const existingOrder = await sanityClient.getDocument(orderId);
    if (existingOrder) {
      return Response.json({ received: true, duplicate: true });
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
        submitter: item.submitter
          ? { _id: item.submitter._id, _ref: item.submitter._ref }
          : null,
      },
      user: {
        _id: user._id,
        stripeCustomerId: user.stripeCustomerId,
      },
      // A second, independently paid session is recorded as a duplicate
      // payment, never as a second fulfillment of the same directory item.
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
    const priceId = validation.priceId;
    const amount = validation.amountTotal / 100;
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
      stripePriceId: priceId,
      pricePlan: validation.plan,
      amountTotal: validation.amountTotal,
      currency: validation.currency,
      duplicateOfId: isDuplicatePayment ? item.order?._ref ?? null : null,
      notificationStatus: "pending",
    };

    if (isDuplicatePayment) {
      await sanityClient.transaction().createIfNotExists(orderDocument).commit();

      // Do not grant a second paid entitlement. Preserve an auditable record
      // and alert the operator that a separate completed payment needs review.
      if (customerId) {
        try {
          await sendMessageToDiscord(
            session.id,
            customerId,
            user.name ?? user.email ?? "Customer",
            amount,
          );
        } catch (error) {
          console.error("Unable to send duplicate-payment alert:", error);
        }
      }
      await updateNotificationStatus(orderId, "sent");
      return Response.json({ received: true, duplicatePayment: true });
    }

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

    const notifications: Promise<unknown>[] = [];
    if (user.email && item.slug?.current) {
      notifications.push(
        sendPaymentSuccessEmail(
          user.name ?? user.email ?? "Customer",
          user.email,
          getItemLinkInWebsite(item.slug.current),
        ),
      );
    }
    if (customerId) {
      notifications.push(
        sendMessageToDiscord(
          session.id,
          customerId,
          user.name ?? user.email ?? "Customer",
          amount,
        ),
      );
    }

    const deliveryResults = await Promise.allSettled(notifications);
    const notificationsSent = deliveryResults.every(
      (result) => result.status === "fulfilled",
    );
    if (!notificationsSent) {
      console.error("One or more payment notifications failed:", deliveryResults);
    }
    await updateNotificationStatus(orderId, notificationsSent ? "sent" : "failed");

    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe checkout fulfillment failed:", error);
    // Stripe retries 5xx responses. The deterministic order ID and atomic
    // Sanity transaction make retrying safe after partial network failures.
    return new Response("Unable to fulfill Stripe checkout", { status: 500 });
  }
}
