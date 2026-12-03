"use server";

import { getItemById } from "@/data/item";
import { currentUser } from "@/lib/auth";
import { sanityClient } from "@/sanity/lib/client";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function unpublish(itemId: string): Promise<ServerActionResponse> {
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
      return { status: "error", message: "You are not allowed to unpublish this item" };
    }
    if (!item.publishDate) {
      return { status: "success", message: "Item is already unpublished" };
    }

    await sanityClient
      .patch(itemId)
      .ifRevisionId(item._rev)
      .set({ publishDate: null })
      .commit();

    return { status: "success", message: "Item unpublished" };
  } catch (error) {
    console.error("Unpublish action failed:", error);
    return { status: "error", message: "Unable to unpublish item; refresh and try again" };
  }
}
