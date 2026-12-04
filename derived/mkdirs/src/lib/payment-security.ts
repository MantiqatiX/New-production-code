export type PaidPlan = "pro" | "sponsor";

type Env = {
  STRIPE_PRO_PRICE_ID?: string;
  STRIPE_SPONSOR_PRICE_ID?: string;
};

export type ResolvedPaidPlan = {
  plan: PaidPlan;
  priceId: string;
};

export type CheckoutSessionLike = {
  id: string;
  client_reference_id?: string | null;
  mode?: string | null;
  status?: string | null;
  payment_status?: string | null;
  metadata?: Record<string, string | null | undefined> | null;
  customer?: string | { id?: string | null } | null;
  currency?: string | null;
  amount_subtotal?: number | null;
  amount_total?: number | null;
};

export type CheckoutLineItemLike = {
  quantity?: number | null;
  amount_subtotal?: number | null;
  amount_total?: number | null;
  currency?: string | null;
  price?: string | {
    id?: string | null;
    currency?: string | null;
    unit_amount?: number | null;
  } | null;
};

export type CheckoutItemLike = {
  _id: string;
  paid?: boolean | null;
  submitter?: { _id?: string | null; _ref?: string | null } | null;
};

export type CheckoutUserLike = {
  _id: string;
  stripeCustomerId?: string | null;
};

export type CheckoutValidation =
  | {
      ok: true;
      plan: PaidPlan;
      priceId: string;
      amountTotal: number;
      currency: string;
    }
  | {
      ok: false;
      reason: string;
    };

const PRICE_ID_PATTERN = /^price_[A-Za-z0-9_]+$/;

/**
 * Resolve an untrusted plan selector to a server-owned Stripe Price ID.
 * The caller never supplies a Price ID and public NEXT_PUBLIC_* variables
 * are deliberately not consulted.
 */
export function resolveMkdirsPaidPlan(
  value: unknown,
  env: Env = process.env,
): ResolvedPaidPlan {
  let plan: PaidPlan;
  let priceId: string | undefined;

  if (value === "pro") {
    plan = "pro";
    priceId = env.STRIPE_PRO_PRICE_ID;
  } else if (value === "sponsor") {
    plan = "sponsor";
    priceId = env.STRIPE_SPONSOR_PRICE_ID;
  } else {
    throw new Error("Unsupported paid plan");
  }

  if (!priceId || !PRICE_ID_PATTERN.test(priceId)) {
    throw new Error("Stripe price is not configured for the selected plan");
  }

  return { plan, priceId };
}

/**
 * Verify the signed Stripe session against the expected server-side plan,
 * actual Stripe line item, user/customer binding, and Sanity item ownership.
 * This function is pure so security decisions can be regression-tested.
 */
export function validateMkdirsCheckoutPayment(input: {
  session: CheckoutSessionLike;
  lineItems: CheckoutLineItemLike[];
  expected: ResolvedPaidPlan;
  item: CheckoutItemLike;
  user: CheckoutUserLike;
  allowAlreadyPaid?: boolean;
}): CheckoutValidation {
  const { session, lineItems, expected, item, user } = input;
  const metadata = session.metadata ?? {};
  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;
  const submitterId = item.submitter?._id ?? item.submitter?._ref ?? null;

  if (session.mode !== "payment" || session.status !== "complete") {
    return { ok: false, reason: "checkout_not_complete" };
  }
  if (session.payment_status !== "paid") {
    return { ok: false, reason: "payment_not_paid" };
  }
  if (
    metadata.userId !== user._id ||
    metadata.itemId !== item._id ||
    session.client_reference_id !== item._id ||
    metadata.pricePlan !== expected.plan ||
    metadata.priceId !== expected.priceId
  ) {
    return { ok: false, reason: "checkout_metadata_mismatch" };
  }
  if (!customerId || !user.stripeCustomerId || customerId !== user.stripeCustomerId) {
    return { ok: false, reason: "stripe_customer_mismatch" };
  }
  if (!submitterId || submitterId !== user._id) {
    return { ok: false, reason: "item_owner_mismatch" };
  }
  if (item.paid && input.allowAlreadyPaid !== true) {
    return { ok: false, reason: "item_already_paid" };
  }
  if (lineItems.length !== 1) {
    return { ok: false, reason: "unexpected_line_item_count" };
  }

  const lineItem = lineItems[0];
  const price = typeof lineItem.price === "object" ? lineItem.price : null;
  if (
    !price ||
    price.id !== expected.priceId ||
    lineItem.quantity !== 1 ||
    typeof price.unit_amount !== "number" ||
    typeof lineItem.amount_subtotal !== "number" ||
    typeof lineItem.amount_total !== "number" ||
    typeof session.amount_subtotal !== "number" ||
    typeof session.amount_total !== "number"
  ) {
    return { ok: false, reason: "invalid_line_item" };
  }

  const currency = (lineItem.currency ?? price.currency ?? "").toLowerCase();
  if (
    !currency ||
    currency !== (session.currency ?? "").toLowerCase() ||
    currency !== (price.currency ?? "").toLowerCase()
  ) {
    return { ok: false, reason: "currency_mismatch" };
  }

  // The product is sold as a single fixed-price line item. Coupons may lower
  // the total, but cannot change the configured base subtotal or add charges.
  if (
    lineItem.amount_subtotal !== price.unit_amount ||
    session.amount_subtotal !== lineItem.amount_subtotal ||
    session.amount_total !== lineItem.amount_total ||
    lineItem.amount_total <= 0 ||
    lineItem.amount_total > lineItem.amount_subtotal
  ) {
    return { ok: false, reason: "amount_mismatch" };
  }

  return {
    ok: true,
    plan: expected.plan,
    priceId: expected.priceId,
    amountTotal: session.amount_total,
    currency,
  };
}
