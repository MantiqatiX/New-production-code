const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmptyString = (value, max = 200) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max &&
  !/[\\u0000-\\u001f\\u007f]/.test(value);
const safeInteger = (value) => Number.isSafeInteger(value);

function validateMoney(value, path, errors, supportedCurrencies) {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!safeInteger(value.amountMinor) || value.amountMinor <= 0) {
    errors.push(`${path}.amountMinor must be a positive safe integer in minor units.`);
  }
  if (typeof value.currency !== "string" || !/^[A-Z]{3}$/.test(value.currency)) {
    errors.push(`${path}.currency must be a three-letter uppercase ISO 4217 code.`);
  } else if (!(supportedCurrencies instanceof Set) || !supportedCurrencies.has(value.currency)) {
    errors.push(`${path}.currency is not in the configured supported-currency allowlist.`);
  }
}

function validateIdempotencyKey(value, path, errors) {
  if (!isNonEmptyString(value, 255) || value.length < 16 || /[\u0000-\u001f\u007f]/.test(value)) {
    errors.push(`${path} must be 16–255 printable characters.`);
  }
}

function validateHttpsUrl(value, path, allowedOrigins, errors) {
  if (!isNonEmptyString(value, 2048)) {
    errors.push(`${path} is required and must be at most 2048 characters.`);
    return;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    errors.push(`${path} must be a valid absolute URL.`);
    return;
  }
  if (parsed.protocol !== "https:") errors.push(`${path} must use HTTPS.`);
  if (parsed.username || parsed.password) errors.push(`${path} must not contain embedded credentials.`);
  if (parsed.hash) errors.push(`${path} must not contain a fragment.`);
  if (!(allowedOrigins instanceof Set) || !allowedOrigins.has(parsed.origin)) {
    errors.push(`${path} origin is not allowlisted.`);
  }
}

/**
 * Validate trusted server-side payment initiation input before calling a provider.
 * allowedReturnOrigins must be a deployment-configured set, never client input.
 */
export function validatePaymentIntentRequest(request, { allowedReturnOrigins, supportedCurrencies } = {}) {
  const errors = [];
  if (!isRecord(request)) return ["request must be an object."];
  if (!isNonEmptyString(request.tenantId)) errors.push("tenantId is required.");
  if (!isNonEmptyString(request.orderId)) errors.push("orderId is required.");
  validateMoney(request.amount, "amount", errors, supportedCurrencies);
  validateIdempotencyKey(request.idempotencyKey, "idempotencyKey", errors);
  validateHttpsUrl(request.returnUrl, "returnUrl", allowedReturnOrigins, errors);

  if (request.metadata !== undefined) {
    if (!isRecord(request.metadata)) {
      errors.push("metadata must be a string map.");
    } else {
      const entries = Object.entries(request.metadata);
      if (entries.length > 32) errors.push("metadata may contain at most 32 entries.");
      for (const [key, value] of entries) {
        if (!/^[A-Za-z0-9_.-]{1,40}$/.test(key)) errors.push("metadata keys must be 1–40 safe characters.");
        if (typeof value !== "string" || value.length > 500 || /[\\u0000-\\u001f\\u007f]/.test(value)) {
          errors.push("metadata values must be control-character-free strings up to 500 characters.");
        }
      }
    }
  }
  return errors;
}

/**
 * Validate a refund against trusted server-side captured payment totals.
 * The paid amount/currency must come from the persisted provider-confirmed payment,
 * not from browser input.
 */
export function validateRefundRequest(
  request,
  { paidAmountMinor, alreadyRefundedMinor = 0, paidCurrency, supportedCurrencies } = {},
) {
  const errors = [];
  if (!isRecord(request)) return ["request must be an object."];
  if (!isNonEmptyString(request.tenantId)) errors.push("tenantId is required.");
  if (!isNonEmptyString(request.orderId)) errors.push("orderId is required.");
  if (!isNonEmptyString(request.providerPaymentId)) errors.push("providerPaymentId is required.");
  validateMoney(request.amount, "amount", errors, supportedCurrencies);
  validateIdempotencyKey(request.idempotencyKey, "idempotencyKey", errors);
  if (!isNonEmptyString(request.reasonCode, 80)) errors.push("reasonCode is required.");
  if (!safeInteger(paidAmountMinor) || paidAmountMinor < 0) {
    errors.push("paidAmountMinor must be a trusted non-negative safe integer.");
  }
  if (!safeInteger(alreadyRefundedMinor) || alreadyRefundedMinor < 0) {
    errors.push("alreadyRefundedMinor must be a trusted non-negative safe integer.");
  }
  if (request.amount && request.amount.currency !== paidCurrency) {
    errors.push("refund currency must match the captured payment currency.");
  }
  if (safeInteger(paidAmountMinor) && safeInteger(alreadyRefundedMinor) &&
      isRecord(request.amount) && safeInteger(request.amount.amountMinor) &&
      request.amount.amountMinor > paidAmountMinor - alreadyRefundedMinor) {
    errors.push("refund amount exceeds the remaining captured amount.");
  }
  return errors;
}

/**
 * Validate a provider response before persisting its normalized state.
 * Checkout origins must be allowlisted per provider/environment.
 */
export function validatePaymentIntentResult(request, intent, { allowedCheckoutOrigins, supportedCurrencies } = {}) {
  const errors = [];
  if (!isRecord(request) || !isRecord(intent)) return ["request and intent must be objects."];
  if (!isNonEmptyString(request.orderId)) errors.push("trusted request orderId is required.");
  validateMoney(request.amount, "request.amount", errors, supportedCurrencies);
  if (!isNonEmptyString(intent.provider)) errors.push("provider is required.");
  if (!isNonEmptyString(intent.providerPaymentId)) errors.push("providerPaymentId is required.");
  if (intent.orderId !== request.orderId) errors.push("provider order ID does not match the trusted order.");
  validateMoney(intent.amount, "intent.amount", errors, supportedCurrencies);
  if (isRecord(request.amount) && isRecord(intent.amount) &&
      (request.amount.amountMinor !== intent.amount.amountMinor || request.amount.currency !== intent.amount.currency)) {
    errors.push("provider amount/currency does not match the trusted request.");
  }
  const allowedStatuses = new Set(["PENDING", "REQUIRES_ACTION", "SUCCEEDED", "FAILED", "CANCELLED"]);
  if (!allowedStatuses.has(intent.status)) errors.push("provider status is unsupported.");
  if (intent.status === "REQUIRES_ACTION") {
    validateHttpsUrl(intent.checkoutUrl, "checkoutUrl", allowedCheckoutOrigins, errors);
  } else if (intent.checkoutUrl !== undefined) {
    errors.push("checkoutUrl is allowed only when status is REQUIRES_ACTION.");
  }
  return errors;
}
