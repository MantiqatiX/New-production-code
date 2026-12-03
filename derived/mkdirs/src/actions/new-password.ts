"use server";

import { getPasswordResetTokenByToken } from "@/data/password-reset-token";
import { getUserByEmail } from "@/data/user";
import { NewPasswordSchema } from "@/lib/schemas";
import { sanityClient } from "@/sanity/lib/client";
import { hashOneTimeToken } from "@/lib/token-security";
import { enforceRateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import type * as z from "zod";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

type OneTimePasswordResetToken = {
  _id: string;
  _rev: string;
  identifier: string;
  expires: string;
  consumedAt?: string | null;
};

export async function newPassword(
  values: z.infer<typeof NewPasswordSchema>,
  token?: string | null,
): Promise<ServerActionResponse> {
  if (!token || token.length > 256) {
    return { status: "error", message: "Invalid or expired reset link" };
  }

  const validatedFields = NewPasswordSchema.safeParse(values);
  if (!validatedFields.success) {
    return { status: "error", message: "Invalid password details" };
  }

  try {
    const rateLimit = await enforceRateLimit({
      scope: "password-reset-token",
      identifier: hashOneTimeToken(token),
      limit: 5,
      windowMs: 15 * 60 * 1000,
      headers: headers(),
    });
    if (!rateLimit.allowed) {
      return { status: "error", message: "Invalid or expired reset link" };
    }
  } catch {
    console.error("Password reset token rate-limit service unavailable");
    return { status: "error", message: "Password reset is temporarily unavailable" };
  }

  try {
    const tokenResult = await getPasswordResetTokenByToken(token);
    if (!tokenResult) {
      return { status: "error", message: "Invalid or expired reset link" };
    }

    const resetToken = tokenResult as OneTimePasswordResetToken;
    if (resetToken.consumedAt || new Date(resetToken.expires).getTime() <= Date.now()) {
      return { status: "error", message: "Invalid or expired reset link" };
    }

    const user = await getUserByEmail(resetToken.identifier);
    if (!user) {
      return { status: "error", message: "Invalid or expired reset link" };
    }

    const hashedPassword = await bcrypt.hash(validatedFields.data.password, 12);
    const consumedAt = new Date().toISOString();

    // Consume the token and update the user in one revision-guarded transaction.
    // Concurrent submissions using the same token cannot both succeed.
    await sanityClient
      .transaction()
      .patch(resetToken._id, (patch) =>
        patch.ifRevisionId(resetToken._rev).set({ consumedAt }),
      )
      .patch(user._id, (patch) =>
        patch.ifRevisionId(user._rev).set({ password: hashedPassword }),
      )
      .commit();

    return { status: "success", message: "Password updated" };
  } catch (error) {
    console.error("Password reset transaction failed:", error);
    return {
      status: "error",
      message: "The reset link may already have been used; request a new one",
    };
  }
}
