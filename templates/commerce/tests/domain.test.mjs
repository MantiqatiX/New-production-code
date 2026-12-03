import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedOrderTransitions,
  calculateCommissionMinor,
  calculateWalletAvailableMinor,
  canTransitionOrder,
  reserveInventory,
  reverseJournalLines,
  validateJournalEntry,
} from "../domain.mjs";

test("exposes an explicit order state machine and rejects arbitrary transitions", () => {
  assert.equal(canTransitionOrder("DRAFT", "PENDING_PAYMENT"), true);
  assert.equal(canTransitionOrder("PENDING_PAYMENT", "PAID"), true);
  assert.equal(canTransitionOrder("PAID", "FULFILLED"), false);
  assert.equal(canTransitionOrder("REFUNDED", "PAID"), false);
  assert.deepEqual(allowedOrderTransitions().REFUNDED, []);
});

test("reserves inventory without permitting overselling", () => {
  assert.deepEqual(reserveInventory({ onHand: 12, reserved: 5, requested: 4 }), {
    onHand: 12, reserved: 9, availableAfterReservation: 3,
  });
  assert.throws(() => reserveInventory({ onHand: 10, reserved: 8, requested: 3 }), /insufficient/);
  assert.throws(() => reserveInventory({ onHand: 2, reserved: 3, requested: 1 }), /cannot exceed/);
  assert.throws(() => reserveInventory({ onHand: 5.5, reserved: 0, requested: 1 }), /safe integers/);
});

test("accepts a balanced double-entry journal", () => {
  assert.deepEqual(validateJournalEntry({
    tenantId: "tenant-1", entryId: "journal-1", currency: "EGP",
    lines: [
      { accountId: "cash", side: "DEBIT", amountMinor: 10_000 },
      { accountId: "revenue", side: "CREDIT", amountMinor: 10_000 },
    ],
  }), {
    valid: true, currency: "EGP", totalDebitMinor: 10_000, totalCreditMinor: 10_000, lineCount: 2,
  });
});

test("rejects unbalanced, floating-point and malformed journal lines", () => {
  const entry = {
    tenantId: "tenant-1", entryId: "journal-2", currency: "EGP",
    lines: [
      { accountId: "cash", side: "DEBIT", amountMinor: 10_000 },
      { accountId: "revenue", side: "CREDIT", amountMinor: 9_999 },
    ],
  };
  assert.ok(validateJournalEntry(entry).some((error) => error.includes("must balance")));
  entry.lines[1].amountMinor = 1.25;
  assert.ok(validateJournalEntry(entry).some((error) => error.includes("positive safe integer")));
  entry.lines[1].amountMinor = 10_000;
  entry.lines[1].side = "OUTFLOW";
  assert.ok(validateJournalEntry(entry).some((error) => error.includes("DEBIT or CREDIT")));
});

test("rejects journal totals that exceed Number.MAX_SAFE_INTEGER", () => {
  const errors = validateJournalEntry({
    tenantId: "tenant-1", entryId: "journal-3", currency: "EGP",
    lines: [
      { accountId: "a", side: "DEBIT", amountMinor: Number.MAX_SAFE_INTEGER },
      { accountId: "b", side: "DEBIT", amountMinor: 1 },
      { accountId: "c", side: "CREDIT", amountMinor: Number.MAX_SAFE_INTEGER },
      { accountId: "d", side: "CREDIT", amountMinor: 1 },
    ],
  });
  assert.ok(errors.some((error) => error.includes("safe integer range")));
});

test("creates reversing journal lines without mutating the original", () => {
  const original = [
    { accountId: "cash", side: "DEBIT", amountMinor: 2500 },
    { accountId: "revenue", side: "CREDIT", amountMinor: 2500 },
  ];
  const reversed = reverseJournalLines(original);
  assert.deepEqual(reversed, [
    { accountId: "cash", side: "CREDIT", amountMinor: 2500 },
    { accountId: "revenue", side: "DEBIT", amountMinor: 2500 },
  ]);
  assert.deepEqual(original, [
    { accountId: "cash", side: "DEBIT", amountMinor: 2500 },
    { accountId: "revenue", side: "CREDIT", amountMinor: 2500 },
  ]);
});

test("calculates commissions deterministically using integer minor units and explicit rounding", () => {
  assert.equal(calculateCommissionMinor({
    baseAmountMinor: 10_005, rateBps: 333, ruleVersion: "v3", rounding: "FLOOR",
  }).amountMinor, 333);
  assert.equal(calculateCommissionMinor({
    baseAmountMinor: 10_005, rateBps: 333, ruleVersion: "v3", rounding: "HALF_UP",
  }).amountMinor, 333);
  assert.equal(calculateCommissionMinor({
    baseAmountMinor: 1, rateBps: 5_000, ruleVersion: "v1", rounding: "HALF_UP",
  }).amountMinor, 1);
});

test("rejects invalid commission rate, rounding or rule version", () => {
  assert.throws(() => calculateCommissionMinor({ baseAmountMinor: 10, rateBps: 10_001, ruleVersion: "v1", rounding: "FLOOR" }), /rateBps/);
  assert.throws(() => calculateCommissionMinor({ baseAmountMinor: 10, rateBps: 100, ruleVersion: "v1", rounding: "BANKERS" }), /rounding/);
  assert.throws(() => calculateCommissionMinor({ baseAmountMinor: 10, rateBps: 100, ruleVersion: "", rounding: "FLOOR" }), /ruleVersion/);
});

test("derives wallet availability from posted entries and active holds only", () => {
  assert.equal(calculateWalletAvailableMinor({
    entries: [
      { amountMinor: 10_000, direction: "CREDIT", status: "POSTED" },
      { amountMinor: 2_000, direction: "DEBIT", status: "POSTED" },
      { amountMinor: 3_000, direction: "DEBIT", status: "PENDING" },
      { amountMinor: 1_000, direction: "CREDIT", status: "REVERSED" },
    ],
    holds: [
      { amountMinor: 1_500, status: "ACTIVE" },
      { amountMinor: 1_000, status: "RELEASED" },
    ],
  }), 6_500);
});

test("rejects negative available wallet balance and malformed entries", () => {
  assert.throws(() => calculateWalletAvailableMinor({
    entries: [{ amountMinor: 100, direction: "DEBIT", status: "POSTED" }],
    holds: [],
  }), /cannot be negative/);
  assert.throws(() => calculateWalletAvailableMinor({
    entries: [{ amountMinor: 1.5, direction: "CREDIT", status: "POSTED" }],
    holds: [],
  }), /entry 0 is invalid/);
});
