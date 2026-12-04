"use server";

import { unstable_update } from "@/auth";
import { getUserById } from "@/data/user";
import { currentUser } from "@/lib/auth";
import { SettingsSchema } from "@/lib/schemas";
import { sanityClient } from "@/sanity/lib/client";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import type * as z from "zod";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function settings(
  values: z.infer<typeof SettingsSchema>,
): Promise<ServerActionResponse> {
  try {
    const user = await currentUser();
    if (!user?.id) {
      return { status: "error", message: "Unauthorized" };
    }

    const parsed = SettingsSchema.safeParse(values);
    if (!parsed.success) {
      return { status: "error", message: "Invalid account information" };
    }

    const dbUser = await getUserById(user.id);
    if (!dbUser) {
      return { status: "error", message: "User not found" };
    }

    const input = parsed.data;
    const update: {
      name: string;
      link?: string;
      password?: string;
    } = {
      name: input.name,
    };

    if (input.link !== undefined) {
      update.link = input.link;
    }

    // Never spread untrusted form values into the Sanity user document.
    // The password field in this form is the current password, not the value
    // that should be persisted.
    const passwordChangeRequested =
      Boolean(input.password) || Boolean(input.newPassword);

    if (passwordChangeRequested) {
      if (user.isOAuth || !dbUser.password) {
        return {
          status: "error",
          message: "Password changes are unavailable for this account; use password reset",
        };
      }
      if (!input.password || !input.newPassword) {
        return { status: "error", message: "Both current and new passwords are required" };
      }

      const currentPasswordMatches = await bcrypt.compare(
        input.password,
        dbUser.password,
      );
      if (!currentPasswordMatches) {
        return { status: "error", message: "Incorrect current password" };
      }

      update.password = await bcrypt.hash(input.newPassword, 12);
    }

    const updatedUser = await sanityClient
      .patch(dbUser._id)
      .ifRevisionId(dbUser._rev)
      .set(update)
      .commit();

    unstable_update({
      user: {
        name: updatedUser.name,
        link: updatedUser.link,
      },
    });

    revalidatePath("/settings");
    return { status: "success", message: "Account information updated" };
  } catch (error) {
    console.error("Account settings update failed:", error);
    return {
      status: "error",
      message: "Failed to update account information; refresh and try again",
    };
  }
}
