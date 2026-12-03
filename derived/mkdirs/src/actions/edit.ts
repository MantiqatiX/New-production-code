"use server";

import { getItemById } from "@/data/item";
import { currentUser } from "@/lib/auth";
import type { SUPPORT_ITEM_ICON } from "@/lib/constants";
import { sendNotifySubmissionEmail } from "@/lib/mail";
import { EditSchema } from "@/lib/schemas";
import { FreePlanStatus, PricePlans } from "@/lib/submission";
import {
  getItemLinkInStudio,
  getItemStatusLinkInWebsite,
  slugify,
} from "@/lib/utils";
import { sanityClient } from "@/sanity/lib/client";
import { revalidatePath } from "next/cache";

type BaseEditFormData = {
  id: string;
  name: string;
  link: string;
  description: string;
  introduction: string;
  tags: string[];
  categories: string[];
  imageId: string;
  // Kept for compatibility with the existing form payload only. These values
  // are never used to decide or update billing/review status.
  pricePlan: string;
  planStatus: string;
};

export type EditFormData = typeof SUPPORT_ITEM_ICON extends true
  ? BaseEditFormData & { iconId: string }
  : BaseEditFormData;

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function edit(
  formData: EditFormData,
): Promise<ServerActionResponse> {
  try {
    const user = await currentUser();
    if (!user?.id) {
      return { status: "error", message: "Unauthorized" };
    }

    const {
      id,
      name,
      link,
      description,
      introduction,
      imageId,
      tags,
      categories,
      ...rest
    } = EditSchema.parse(formData);
    const iconId = "iconId" in rest ? rest.iconId : undefined;

    if (typeof id !== "string" || id.length < 1 || id.length > 128) {
      return { status: "error", message: "Invalid item ID" };
    }

    const item = await getItemById(id);
    if (!item) {
      return { status: "error", message: "Item not found" };
    }
    if (item.submitter?._ref !== user.id) {
      return { status: "error", message: "You are not allowed to edit this item" };
    }

    // The record in Sanity is authoritative. Client-provided pricePlan and
    // planStatus fields must never reset payment or moderation state.
    const requiresFreePlanReview =
      item.pricePlan === PricePlans.FREE && item.paid !== true;
    const nextFreePlanStatus = requiresFreePlanReview
      ? item.freePlanStatus === FreePlanStatus.SUBMITTING
        ? FreePlanStatus.SUBMITTING
        : FreePlanStatus.PENDING
      : undefined;

    const slug = slugify(name);
    const data = {
      _id: id,
      _type: "item",
      name,
      slug: {
        _type: "slug",
        current: slug,
      },
      link,
      description,
      introduction,
      ...(requiresFreePlanReview && {
        publishDate: null,
        freePlanStatus: nextFreePlanStatus,
      }),
      tags: [...new Set(tags)].map((tag, index) => ({
        _type: "reference",
        _ref: tag,
        _key: index.toString(),
      })),
      categories: [...new Set(categories)].map((category, index) => ({
        _type: "reference",
        _ref: category,
        _key: index.toString(),
      })),
      image: {
        _type: "image",
        alt: `image of ${name}`,
        asset: {
          _type: "reference",
          _ref: imageId,
        },
      },
      ...(iconId
        ? {
            icon: {
              _type: "image",
              alt: `icon of ${name}`,
              asset: {
                _type: "reference",
                _ref: iconId,
              },
            },
          }
        : {}),
    };

    await sanityClient
      .patch(id)
      .ifRevisionId(item._rev)
      .set(data)
      .commit();

    // Only an item moved back to the review queue generates a review email.
    // Notification failure does not roll back the successfully saved edit.
    if (
      requiresFreePlanReview &&
      nextFreePlanStatus === FreePlanStatus.PENDING &&
      user.email
    ) {
      try {
        await sendNotifySubmissionEmail(
          user.name ?? user.email,
          user.email,
          name,
          getItemStatusLinkInWebsite(id),
          getItemLinkInStudio(id),
        );
      } catch (notificationError) {
        console.error("Edit saved but review notification failed:", notificationError);
      }
    }

    revalidatePath(`/edit/${id}`);
    revalidatePath(`/item/${slug}`);
    revalidatePath("/dashboard");

    return { status: "success", message: "Successfully updated item" };
  } catch (error) {
    console.error("Edit action failed:", error);
    return {
      status: "error",
      message: "Unable to update item; refresh and try again",
    };
  }
}
