/**
 * Provider-neutral, server-side payment adapter contract.
 *
 * Implementations must validate amounts/currency against trusted order data,
 * enforce idempotency, keep credentials server-side, and normalize provider
 * responses. Validate requests with ../validation.mjs before calling a provider.
 * Never accept a browser redirect as payment confirmation.
 * This interface is not a live Paymob integration.
 */

export type CurrencyCode = string & { readonly __currencyCode: unique symbol };

export interface Money {
  /** Integer minor units; runtime validation must enforce Number.isSafeInteger and a positive value. */
  amountMinor: number;
  currency: CurrencyCode;
}

export interface PaymentIntentRequest {
  tenantId: string;
  orderId: string;
  amount: Money;
  idempotencyKey: string;
  returnUrl: string;
  metadata?: Record<string, string>;
}

export interface PaymentIntent {
  provider: string;
  providerPaymentId: string;
  orderId: string;
  amount: Money;
  status: "PENDING" | "REQUIRES_ACTION" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  checkoutUrl?: string;
  providerReference?: string;
}

export interface RefundRequest {
  tenantId: string;
  orderId: string;
  providerPaymentId: string;
  amount: Money;
  idempotencyKey: string;
  reasonCode: string;
}

export interface RefundResult {
  providerRefundId: string;
  providerPaymentId: string;
  amount: Money;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
}

export interface VerifiedProviderEvent {
  provider: string;
  eventId: string;
  eventType: string;
  occurredAt: string;
  providerPaymentId: string;
  payload: unknown;
}

export interface PaymentProviderAdapter {
  readonly providerName: string;

  createPaymentIntent(request: PaymentIntentRequest): Promise<PaymentIntent>;

  getPayment(providerPaymentId: string): Promise<PaymentIntent>;

  refund(request: RefundRequest): Promise<RefundResult>;

  /**
   * Verify the provider signature over the exact raw request bytes before
   * parsing or acting on the event. Implement replay/timestamp checks here.
   */
  verifyWebhook(rawBody: Uint8Array, headers: Headers): Promise<VerifiedProviderEvent>;
}
