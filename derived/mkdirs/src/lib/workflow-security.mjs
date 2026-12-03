/**
 * The only permitted publish states for a Mkdirs item.
 *
 * FREE is publishable after a moderator approves it.
 * PRO and SPONSOR are publishable only after Stripe has marked the item paid
 * and the corresponding plan status is successful.
 */
export function canPublishMkdirsItem(item) {
  if (!item || typeof item !== "object") return false;

  if (item.pricePlan === "free") {
    return item.paid !== true && item.freePlanStatus === "approved";
  }

  if (item.pricePlan === "pro") {
    return item.paid === true && item.proPlanStatus === "success";
  }

  if (item.pricePlan === "sponsor") {
    return item.paid === true && item.sponsorPlanStatus === "success";
  }

  return false;
}
