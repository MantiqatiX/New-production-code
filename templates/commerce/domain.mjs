const ORDER_TRANSITIONS = Object.freeze({
  DRAFT: ["PENDING_PAYMENT", "CANCELLED"],
  PENDING_PAYMENT: ["PAID", "PAYMENT_FAILED", "CANCELLED"],
  PAYMENT_FAILED: ["PENDING_PAYMENT", "CANCELLED"],
  PAID: ["FULFILLING", "REFUND_PENDING"],
  FULFILLING: ["FULFILLED", "REFUND_PENDING"],
  FULFILLED: ["REFUND_PENDING"],
  REFUND_PENDING: ["PARTIALLY_REFUNDED", "REFUNDED"],
  PARTIALLY_REFUNDED: ["REFUND_PENDING", "REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
});

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isPositiveSafeInteger = (value) => Number.isSafeInteger(value) && value > 0;
const isNonNegativeSafeInteger = (value) => Number.isSafeInteger(value) && value >= 0;
const hasText = (value, max = 200) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

export function allowedOrderTransitions() {
  return Object.fromEntries(Object.entries(ORDER_TRANSITIONS).map(([state, next]) => [state, [...next]]));
}

/**
 * This validates only the domain state machine. Authentication, actor roles,
 * tenant ownership, concurrency and persistence must be enforced server-side
 * in the transaction/database layer.
 */
export function canTransitionOrder(currentStatus, nextStatus) {
  return typeof currentStatus === "string" &&
    Array.isArray(ORDER_TRANSITIONS[currentStatus]) &&
    ORDER_TRANSITIONS[currentStatus].includes(nextStatus);
}

export function reserveInventory({ onHand, reserved, requested }) {
  if (!isNonNegativeSafeInteger(onHand) || !isNonNegativeSafeInteger(reserved) ||
      !isPositiveSafeInteger(requested)) {
    throw new TypeError("onHand/reserved must be non-negative safe integers and requested must be positive.");
  }
  if (reserved > onHand) throw new RangeError("reserved quantity cannot exceed on-hand quantity.");
  const available = onHand - reserved;
  if (requested > available) throw new RangeError("insufficient available inventory.");
  return Object.freeze({
    onHand,
    reserved: reserved + requested,
    availableAfterReservation: available - requested,
  });
}

/**
 * Validate a single-currency, balanced double-entry journal.
 * The returned value is a validation summary, not a database posting operation.
 */
export function validateJournalEntry(entry) {
  const errors = [];
  if (!isRecord(entry)) return ["entry must be an object."];
  if (!hasText(entry.tenantId)) errors.push("tenantId is required.");
  if (!hasText(entry.entryId)) errors.push("entryId is required.");
  if (typeof entry.currency !== "string" || !/^[A-Z]{3}$/.test(entry.currency)) {
    errors.push("currency must be a three-letter uppercase ISO 4217 code.");
  }
  if (!Array.isArray(entry.lines) || entry.lines.length < 2) {
    errors.push("journal entry must contain at least two lines.");
    return errors;
  }

  let debits = 0n;
  let credits = 0n;
  for (const [index, line] of entry.lines.entries()) {
    if (!isRecord(line)) {
      errors.push(`lines[${index}] must be an object.`);
      continue;
    }
    if (!hasText(line.accountId)) errors.push(`lines[${index}].accountId is required.`);
    if (!isPositiveSafeInteger(line.amountMinor)) {
      errors.push(`lines[${index}].amountMinor must be a positive safe integer.`);
      continue;
    }
    if (line.side === "DEBIT") debits += BigInt(line.amountMinor);
    else if (line.side === "CREDIT") credits += BigInt(line.amountMinor);
    else errors.push(`lines[${index}].side must be DEBIT or CREDIT.`);
  }

  if (debits > BigInt(Number.MAX_SAFE_INTEGER) || credits > BigInt(Number.MAX_SAFE_INTEGER)) {
    errors.push("journal totals exceed the safe integer range.");
  }
  if (debits !== credits) errors.push("journal debits and credits must balance.");
  if (errors.length) return errors;

  return {
    valid: true,
    currency: entry.currency,
    totalDebitMinor: Number(debits),
    totalCreditMinor: Number(credits),
    lineCount: entry.lines.length,
  };
}

/**
 * Create compensating lines. Persist them as a new journal entry referencing
 * the original; never update or delete the original posted lines.
 */
export function reverseJournalLines(lines) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new TypeError("at least two original journal lines are required.");
  }
  return lines.map((line, index) => {
    if (!isRecord(line) || !hasText(line.accountId) || !isPositiveSafeInteger(line.amountMinor) ||
        !["DEBIT", "CREDIT"].includes(line.side)) {
      throw new TypeError(`original line ${index} is invalid.`);
    }
    return Object.freeze({
      accountId: line.accountId,
      side: line.side === "DEBIT" ? "CREDIT" : "DEBIT",
      amountMinor: line.amountMinor,
    });
  });
}

/**
 * Calculate a commission in integer minor units using basis points.
 * Rounding is explicit and the rule version is carried with the result.
 */
export function calculateCommissionMinor({
  baseAmountMinor,
  rateBps,
  ruleVersion,
  rounding,
}) {
  if (!isNonNegativeSafeInteger(baseAmountMinor)) {
    throw new TypeError("baseAmountMinor must be a non-negative safe integer.");
  }
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new RangeError("rateBps must be an integer from 0 through 10000.");
  }
  if (!hasText(ruleVersion, 80)) throw new TypeError("ruleVersion is required.");
  if (!["FLOOR", "HALF_UP"].includes(rounding)) {
    throw new TypeError("rounding must be explicitly FLOOR or HALF_UP.");
  }

  const numerator = BigInt(baseAmountMinor) * BigInt(rateBps);
  const denominator = 10_000n;
  const amount = rounding === "FLOOR"
    ? numerator / denominator
    : (numerator + denominator / 2n) / denominator;
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("commission result exceeds the safe integer range.");
  }
  return Object.freeze({
    amountMinor: Number(amount),
    ruleVersion,
    rateBps,
    rounding,
  });
}

/**
 * Derive available wallet balance from ledger entries and active holds.
 * A caller must load these rows inside a consistent database transaction.
 */
export function calculateWalletAvailableMinor({ entries, holds }) {
  if (!Array.isArray(entries) || !Array.isArray(holds)) {
    throw new TypeError("entries and holds must be arrays.");
  }
  let balance = 0n;
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !isPositiveSafeInteger(entry.amountMinor) ||
        !["CREDIT", "DEBIT"].includes(entry.direction) ||
        !["POSTED", "PENDING", "REVERSED"].includes(entry.status)) {
      throw new TypeError(`wallet entry ${index} is invalid.`);
    }
    if (entry.status === "POSTED") {
      balance += entry.direction === "CREDIT"
        ? BigInt(entry.amountMinor)
        : -BigInt(entry.amountMinor);
    }
  }

  for (const [index, hold] of holds.entries()) {
    if (!isRecord(hold) || !isPositiveSafeInteger(hold.amountMinor) ||
        !["ACTIVE", "RELEASED", "CONSUMED"].includes(hold.status)) {
      throw new TypeError(`wallet hold ${index} is invalid.`);
    }
    if (hold.status === "ACTIVE") balance -= BigInt(hold.amountMinor);
  }

  if (balance < 0n) throw new RangeError("available wallet balance cannot be negative.");
  if (balance > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("wallet balance exceeds the safe integer range.");
  return Number(balance);
}
