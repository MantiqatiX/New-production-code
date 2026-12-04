"use server";

import { getItemById } from "@/data/item";
import { currentUser } from "@/lib/auth";
import { sendNotifySubmissionEmail } from "@/lib/mail";
import { FreePlanStatus, PricePlans } from "@/lib/submission";
import { getItemLinkInStudio, getItemStatusLinkInWebsite } from "@/lib/utils";
import { sanityClient } from "@/sanity/lib/client";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export const submitToReview = async (
  itemId: string,
): Promise<ServerActionResponse> => {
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
      return { status: "error", message: "You are not allowed to submit this item" };
    }
    if (
      item.pricePlan !== PricePlans.FREE ||
      item.freePlanStatus !== FreePlanStatus.SUBMITTING ||
      item.paid === true
    ) {
      return { status: "error", message: "Item is not eligible for free-plan review" };
    }

    const result = await sanityClient
      .patch(itemId)
      .ifRevisionId(item._rev)
      .set({
        pricePlan: PricePlans.FREE,
        freePlanStatus: FreePlanStatus.PENDING,
      })
      .commit();

    const statusLink = getItemStatusLinkInWebsite(itemId);
    const reviewLink = getItemLinkInStudio(itemId);
    if (user.email) {
      try {
        await sendNotifySubmissionEmail(
          user.name ?? user.email,
          user.email,
          result.name ?? item.name ?? "Directory item",
          statusLink,
          reviewLink,
        );
      } catch (notificationError) {
        // The review transition is already committed. Do not report the action
        // as failed merely because an optional email notification could not send.
        console.error("Review notification failed after successful submission:", notificationError);
      }
    }

    return { status: "success", message: "Item submitted to review" };
  } catch (error) {
    console.error("Submit-to-review action failed:", error);
    return { status: "error", message: "Unable to submit item; refresh and try again" };
  }
};
