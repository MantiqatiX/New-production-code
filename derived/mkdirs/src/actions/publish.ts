"use server";

import { getItemById } from "@/data/item";
import { currentUser } from "@/lib/auth";
import { FreePlanStatus, PricePlans, ProPlanStatus, SponsorPlanStatus } from "@/lib/submission";
import { sanityClient } from "@/sanity/lib/client";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function publish(itemId: string): Promise<ServerActionResponse> {
  try {
    const user = await currentUser();
    if (!user?.id) {
      return { status: "error", message: "Unauthorized" };
    }
    if (typeof itemId !== "string" || itemId.length < 1 || itemId.length > 128) {
      return { status: "error", message: "Invalid item ID" };
    }

    const item = await getItemById(itemId);
    if (!item) {
      return { status: "error", message: "Item not found" };
    }
    if (item.submitter?._ref !== user.id) {
      return { status: "error", message: "You are not allowed to publish this item" };
    }
    if (item.publishDate) {
      return { status: "success", message: "Item is already published" };
    }

    const freePlanApproved =
      item.pricePlan === PricePlans.FREE &&
      item.freePlanStatus === FreePlanStatus.APPROVED;
    const proPlanPaid =
      item.pricePlan === PricePlans.PRO &&
      item.paid === true &&
      item.proPlanStatus === ProPlanStatus.SUCCESS;
    const sponsorPlanPaid =
      item.pricePlan === PricePlans.SPONSOR &&
      item.paid === true &&
      item.sponsorPlanStatus === SponsorPlanStatus.SUCCESS;

    if (!freePlanApproved && !proPlanPaid && !sponsorPlanPaid) {
      return {
        status: "error",
        message: "The item must be approved or fully paid before publishing",
      };
    }

    await sanityClient
      .patch(itemId)
      .ifRevisionId(item._rev)
      .set({ publishDate: new Date().toISOString() })
      .commit();

    return { status: "success", message: "Successfully published" };
  } catch (error) {
    console.error("Publish action failed:", error);
    return { status: "error", message: "Unable to publish item; refresh and try again" };
  }
}
