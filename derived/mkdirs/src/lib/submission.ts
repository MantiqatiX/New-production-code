import type { ItemInfo } from "@/types";
import { canPublishMkdirsItem } from "@/lib/workflow-security.mjs";

export enum PricePlans {
  FREE = "free",
  PRO = "pro",
  SPONSOR = "sponsor",
}

export enum FreePlanStatus {
  APPROVED = "approved",
  REJECTED = "rejected",
  PENDING = "pending",
  SUBMITTING = "submitting",
}

export enum ProPlanStatus {
  SUCCESS = "success",
  FAILED = "failed",
  PENDING = "pending",
  SUBMITTING = "submitting",
}

export enum SponsorPlanStatus {
  SUCCESS = "success",
  FAILED = "failed",
  PENDING = "pending",
  SUBMITTING = "submitting",
}

export const getPublishable = (item: ItemInfo): boolean =>
  canPublishMkdirsItem(item);

export const BadgeStyles = {
  SUCCESS: "success",
  WARNING: "warning",
  DANGER: "danger",
  NORMAL: "normal",
} as const;

export type BadgeStyle = (typeof BadgeStyles)[keyof typeof BadgeStyles];

export const getBadgeStyle = (item: ItemInfo): BadgeStyle => {
  if (item.pricePlan === PricePlans.FREE) {
    switch (item.freePlanStatus) {
      case FreePlanStatus.APPROVED:
        return BadgeStyles.SUCCESS;
      case FreePlanStatus.REJECTED:
        return BadgeStyles.DANGER;
      case FreePlanStatus.PENDING:
        return BadgeStyles.WARNING;
      default:
        return BadgeStyles.NORMAL;
    }
  }
  if (item.pricePlan === PricePlans.PRO) {
    switch (item.proPlanStatus) {
      case ProPlanStatus.SUCCESS:
        return BadgeStyles.SUCCESS;
      case ProPlanStatus.FAILED:
        return BadgeStyles.DANGER;
      case ProPlanStatus.PENDING:
        return BadgeStyles.WARNING;
      default:
        return BadgeStyles.NORMAL;
    }
  }
  if (item.pricePlan === PricePlans.SPONSOR) {
    switch (item.sponsorPlanStatus) {
      case SponsorPlanStatus.SUCCESS:
        return BadgeStyles.SUCCESS;
      case SponsorPlanStatus.FAILED:
        return BadgeStyles.DANGER;
      case SponsorPlanStatus.PENDING:
        return BadgeStyles.WARNING;
      default:
        return BadgeStyles.NORMAL;
    }
  }
  return BadgeStyles.NORMAL;
};
