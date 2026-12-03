"use server";

import { getUserById } from "@/data/user";
import { currentUser } from "@/lib/auth";
import { resolveMkdirsPaidPlan } from "@/lib/payment-security";
import { stripe } from "@/lib/stripe";
import { absoluteUrl } from "@/lib/utils";
import { sanityClient } from "@/sanity/lib/client";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemByIdQuery } from "@/sanity/lib/queries";
import type { ItemInfo } from "@/types";
import { redirect } from "next/navigation";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

/**
 * The browser may select a plan key, but never supplies a Stripe Price ID.
 * The authoritative Price ID is resolved from server-only environment values.
 */
export async function createCheckoutSession(
  itemId: string,
  requestedPlan: string,
): Promise<ServerActionResponse> {
  let redirectUrl = "";

  try {
    const user = await currentUser();
    if (!user?.email || !user.id) {
      return { status: "error", message: "Unauthorized" };
    }

    let resolvedPlan;
    try {
      resolvedPlan = resolveMkdirsPaidPlan(requestedPlan);
    } catch {
      return { status: "error", message: "Selected pricing plan is unavailable" };
    }

    if (!itemId || itemId.length > 128) {
      return { status: "error", message: "Invalid item" };
    }

    const item = await sanityFetch<ItemInfo>({
      query: itemByIdQuery,
      params: { id: itemId },
      disableCache: true,
    });
    if (!item) {
      return { status: "error", message: "Item not found" };
    }

    if (item.submitter?._id !== user.id) {
      return { status: "error", message: "You are not allowed to purchase this item" };
    }
    if (item.paid || item.order?._ref) {
      return { status: "error", message: "This item has already been paid" };
    }

    const sanityUser = await getUserById(user.id);
    if (!sanityUser) {
      return { status: "error", message: "User account was not found" };
    }

    let stripeCustomerId = sanityUser.stripeCustomerId;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create(
        {
          email: user.email,
          metadata: { userId: user.id },
        },
        { idempotencyKey: `mkdirs-customer-${user.id}` },
      );

      const result = await sanityClient
        .patch(user.id)
        .set({ stripeCustomerId: customer.id })
        .commit();
      if (!result) {
        return { status: "error", message: "Failed to save Stripe customer" };
      }
      stripeCustomerId = customer.id;
    }

    const successUrl = absoluteUrl(
      `/publish/${encodeURIComponent(itemId)}?session_id={CHECKOUT_SESSION_ID}`,
    );
    const cancelUrl = absoluteUrl(
      `/payment/${encodeURIComponent(itemId)}?pay=failed`,
    );

    const stripeSession = await stripe.checkout.sessions.create(
      {
        customer: stripeCustomerId,
        client_reference_id: itemId,
        mode: "payment",
        line_items: [
          {
            price: resolvedPlan.priceId,
            quantity: 1,
          },
        ],
        metadata: {
          userId: user.id,
          itemId,
          priceId: resolvedPlan.priceId,
          pricePlan: resolvedPlan.plan,
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
        billing_address_collection: "auto",
        allow_promotion_codes: true,
      },
      { idempotencyKey: `mkdirs-checkout-${itemId}-${resolvedPlan.plan}` },
    );

    if (!stripeSession.url) {
      return { status: "error", message: "Stripe did not return a checkout URL" };
    }
    redirectUrl = stripeSession.url;
  } catch (error) {
    console.error("Failed to generate Stripe checkout session:", error);
    return {
      status: "error",
      message: "Failed to generate Stripe checkout session",
    };
  }

  redirect(redirectUrl);
}
