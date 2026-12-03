import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveMkdirsPaidPlan,
  validateMkdirsCheckoutPayment,
} from "../src/lib/payment-security";

const env = {
  STRIPE_PRO_PRICE_ID: "price_pro_123",
  STRIPE_SPONSOR_PRICE_ID: "price_sponsor_456",
};

function validInput() {
  const expected = resolveMkdirsPaidPlan("pro", env);
  return {
    expected,
    session: {
      id: "cs_test_123",
      client_reference_id: "item-1",
      mode: "payment",
      status: "complete",
      payment_status: "paid",
      metadata: {
        userId: "user-1",
        itemId: "item-1",
        pricePlan: "pro",
        priceId: "price_pro_123",
      },
      customer: "cus_123",
      currency: "usd",
      amount_subtotal: 990,
      amount_total: 990,
    },
    lineItems: [
      {
        quantity: 1,
        amount_subtotal: 990,
        amount_total: 990,
        currency: "usd",
        price: {
          id: "price_pro_123",
          unit_amount: 990,
          currency: "usd",
        },
      },
    ],
    item: {
      _id: "item-1",
      paid: false,
      submitter: { _id: "user-1" },
    },
    user: {
      _id: "user-1",
      stripeCustomerId: "cus_123",
    },
  };
}

test("resolves only server-configured paid plans", () => {
  assert.deepEqual(resolveMkdirsPaidPlan("pro", env), {
    plan: "pro",
    priceId: "price_pro_123",
  });
  assert.deepEqual(resolveMkdirsPaidPlan("sponsor", env), {
    plan: "sponsor",
    priceId: "price_sponsor_456",
  });
  assert.throws(() => resolveMkdirsPaidPlan("free", env));
  assert.throws(() => resolveMkdirsPaidPlan("pro", {}));
  assert.throws(() => resolveMkdirsPaidPlan("pro", {
    STRIPE_PRO_PRICE_ID: "not-a-stripe-price",
  }));
});

test("accepts a paid checkout only when server plan, price, user and item match", () => {
  const input = validInput();
  const result = validateMkdirsCheckoutPayment(input);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.plan, "pro");
    assert.equal(result.priceId, "price_pro_123");
    assert.equal(result.amountTotal, 990);
    assert.equal(result.currency, "usd");
  }
});

test("rejects incomplete or unpaid sessions", () => {
  const incomplete = validInput();
  incomplete.session.status = "open";
  assert.equal(validateMkdirsCheckoutPayment(incomplete).ok, false);

  const unpaid = validInput();
  unpaid.session.payment_status = "unpaid";
  assert.equal(validateMkdirsCheckoutPayment(unpaid).ok, false);
});

test("rejects client metadata that attempts to change plan or price", () => {
  const changedPrice = validInput();
  changedPrice.session.metadata.priceId = "price_attacker_999";
  assert.equal(validateMkdirsCheckoutPayment(changedPrice).ok, false);

  const changedPlan = validInput();
  changedPlan.session.metadata.pricePlan = "sponsor";
  assert.equal(validateMkdirsCheckoutPayment(changedPlan).ok, false);
});

test("rejects customer or item ownership mismatch", () => {
  const wrongCustomer = validInput();
  wrongCustomer.session.customer = "cus_other";
  assert.equal(validateMkdirsCheckoutPayment(wrongCustomer).ok, false);

  const wrongOwner = validInput();
  wrongOwner.item.submitter = { _id: "another-user" };
  assert.equal(validateMkdirsCheckoutPayment(wrongOwner).ok, false);
});

test("rejects multi-line, wrong-price, or quantity-tampered sessions", () => {
  const twoLines = validInput();
  twoLines.lineItems.push(twoLines.lineItems[0]);
  assert.equal(validateMkdirsCheckoutPayment(twoLines).ok, false);

  const wrongPrice = validInput();
  wrongPrice.lineItems[0].price.id = "price_other_111";
  assert.equal(validateMkdirsCheckoutPayment(wrongPrice).ok, false);

  const wrongQuantity = validInput();
  wrongQuantity.lineItems[0].quantity = 2;
  assert.equal(validateMkdirsCheckoutPayment(wrongQuantity).ok, false);
});

test("rejects currency and amount mismatches", () => {
  const wrongCurrency = validInput();
  wrongCurrency.session.currency = "eur";
  assert.equal(validateMkdirsCheckoutPayment(wrongCurrency).ok, false);

  const wrongSubtotal = validInput();
  wrongSubtotal.session.amount_subtotal = 1;
  assert.equal(validateMkdirsCheckoutPayment(wrongSubtotal).ok, false);

  const overcharged = validInput();
  overcharged.lineItems[0].amount_total = 1200;
  overcharged.session.amount_total = 1200;
  assert.equal(validateMkdirsCheckoutPayment(overcharged).ok, false);
});

test("rejects payment attempts for an already-paid item", () => {
  const alreadyPaid = validInput();
  alreadyPaid.item.paid = true;
  assert.equal(validateMkdirsCheckoutPayment(alreadyPaid).ok, false);
  assert.equal(
    validateMkdirsCheckoutPayment({ ...alreadyPaid, allowAlreadyPaid: true }).ok,
    true,
  );
});
