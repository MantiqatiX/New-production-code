"use server";

import { getUserByEmail } from "@/data/user";
import { getVerificationTokenByToken } from "@/data/verification-token";
import { sanityClient } from "@/sanity/lib/client";
import { hashOneTimeToken } from "@/lib/token-security";
import { enforceRateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

type OneTimeVerificationToken = {
  _id: string;
  _rev: string;
  identifier: string;
  expires: string;
  consumedAt?: string | null;
};

export async function newVerification(
  token: string,
): Promise<ServerActionResponse> {
  if (typeof token !== "string" || token.length < 1 || token.length > 256) {
    return { status: "error", message: "Invalid or expired verification link" };
  }

  try {
    const rateLimit = await enforceRateLimit({
      scope: "email-verification-token",
      identifier: hashOneTimeToken(token),
      limit: 5,
      windowMs: 15 * 60 * 1000,
      headers: headers(),
    });
    if (!rateLimit.allowed) {
      return { status: "error", message: "Invalid or expired verification link" };
    }
  } catch {
    console.error("Verification rate-limit service unavailable");
    return { status: "error", message: "Verification is temporarily unavailable" };
  }

  try {
    const tokenResult = await getVerificationTokenByToken(token);
    if (!tokenResult) {
      return { status: "error", message: "Invalid or expired verification link" };
    }

    const verificationToken = tokenResult as OneTimeVerificationToken;
    if (
      verificationToken.consumedAt ||
      new Date(verificationToken.expires).getTime() <= Date.now()
    ) {
      return { status: "error", message: "Invalid or expired verification link" };
    }

    const user = await getUserByEmail(verificationToken.identifier);
    if (!user) {
      return { status: "error", message: "Invalid or expired verification link" };
    }

    const consumedAt = new Date().toISOString();
    await sanityClient
      .transaction()
      .patch(verificationToken._id, (patch) =>
        patch.ifRevisionId(verificationToken._rev).set({ consumedAt }),
      )
      .patch(user._id, (patch) =>
        patch.ifRevisionId(user._rev).set({
          emailVerified: consumedAt,
          email: verificationToken.identifier,
        }),
      )
      .commit();

    return { status: "success", message: "Email verified" };
  } catch (error) {
    console.error("Email verification transaction failed:", error);
    return {
      status: "error",
      message: "The verification link may already have been used; request a new one",
    };
  }
}
