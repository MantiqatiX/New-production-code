"use server";

import { getUserById } from "@/data/user";
import { currentUser } from "@/lib/auth";
import { UserPasswordSchema } from "@/lib/schemas";
import { sanityClient } from "@/sanity/lib/client";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function updateUserPassword(
  values: unknown,
): Promise<ServerActionResponse> {
  try {
    const user = await currentUser();
    if (!user?.id) {
      return { status: "error", message: "Unauthorized" };
    }

    const parsed = UserPasswordSchema.safeParse(values);
    if (!parsed.success) {
      return { status: "error", message: "Invalid password details" };
    }

    const dbUser = await getUserById(user.id);
    if (!dbUser) {
      return { status: "error", message: "User not found" };
    }
    if (!dbUser.password || user.isOAuth) {
      return {
        status: "error",
        message: "This account must use the password reset flow",
      };
    }

    const passwordsMatch = await bcrypt.compare(
      parsed.data.password,
      dbUser.password,
    );
    if (!passwordsMatch) {
      return { status: "error", message: "Incorrect current password" };
    }

    const hashedPassword = await bcrypt.hash(parsed.data.newPassword, 12);
    await sanityClient
      .patch(dbUser._id)
      .ifRevisionId(dbUser._rev)
      .set({ password: hashedPassword })
      .commit();

    revalidatePath("/settings");
    return { status: "success", message: "User password updated" };
  } catch (error) {
    console.error("Password update failed:", error);
    return {
      status: "error",
      message: "Failed to update password; refresh and try again",
    };
  }
}
