"use server";

import { getUserByEmail } from "@/data/user";
import { sendPasswordResetEmail } from "@/lib/mail";
import { ResetSchema } from "@/lib/schemas";
import { generatePasswordResetToken } from "@/lib/tokens";
import { normalizeAccountEmail } from "@/lib/identity-security";
import { enforceRateLimit } from "@/lib/rate-limit";
import type * as z from "zod";
import { headers } from "next/headers";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

const GENERIC_RESPONSE = {
  status: "success" as const,
  message: "If an account matches that email, password-reset instructions will be sent",
};

export async function reset(
  values: z.infer<typeof ResetSchema>,
): Promise<ServerActionResponse> {
  const validatedFields = ResetSchema.safeParse(values);
  if (!validatedFields.success) {
    return { status: "error", message: "Enter a valid email address" };
  }

  try {
    const email = normalizeAccountEmail(validatedFields.data.email);
    const rateLimit = await enforceRateLimit({
      scope: "password-reset",
      identifier: email,
      limit: 3,
      windowMs: 60 * 60 * 1000,
      headers: headers(),
    });
    if (!rateLimit.allowed) {
      return GENERIC_RESPONSE;
    }

    const existingUser = await getUserByEmail(email);

    // Keep the response identical for existing and non-existing accounts to
    // prevent account enumeration through the password-reset endpoint.
    if (!existingUser) {
      return GENERIC_RESPONSE;
    }

    const passwordResetToken = await generatePasswordResetToken(existingUser.email ?? email);
    await sendPasswordResetEmail(
      existingUser.name ?? existingUser.email ?? "User",
      passwordResetToken.identifier,
      passwordResetToken.token,
    );
  } catch (error) {
    // Avoid disclosing whether an address exists if token/email delivery fails.
    console.error("Password reset request failed:", error);
  }

  return GENERIC_RESPONSE;
}
