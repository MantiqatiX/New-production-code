const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolve the tenant for a Stripe subscription without allowing later event
 * references to reassign an already-bound subscription to another tenant.
 *
 * @param {{
 *   existingOrgId?: string | null;
 *   metadataOrgId?: string | null;
 *   checkoutOrgId?: string | null;
 * }} references
 * @returns {string}
 */
export function resolveSubscriptionOrgId(references) {
  const values = [
    references.existingOrgId,
    references.metadataOrgId,
    references.checkoutOrgId,
  ]
    .filter((value) => typeof value === 'string' && value.trim().length > 0)
    .map((value) => value.trim());

  if (values.some((value) => !UUID_PATTERN.test(value))) {
    throw new Error('Stripe subscription contains an invalid organization reference');
  }

  const unique = new Set(values.map((value) => value.toLowerCase()));
  if (unique.size > 1) {
    throw new Error('Stripe subscription organization references do not match');
  }

  const orgId = values[0];
  if (!orgId) {
    throw new Error('Stripe subscription has no trusted organization reference');
  }

  return orgId;
}
