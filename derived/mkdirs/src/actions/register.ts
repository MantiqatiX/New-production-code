"use server";

import { getUserByEmail } from "@/data/user";
import { sendVerificationEmail } from "@/lib/mail";
import { RegisterSchema } from "@/lib/schemas";
import { normalizeAccountEmail, userDocumentIdForEmail } from "@/lib/identity-security";
import { generateVerificationToken } from "@/lib/tokens";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sanityClient } from "@/sanity/lib/client";
import { UserRole } from "@/types/user-role";
import bcrypt from "bcryptjs";
import type * as z from "zod";
import { headers } from "next/headers";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
};

export async function register(
  values: z.infer<typeof RegisterSchema>,
): Promise<ServerActionResponse> {
  const validatedFields = RegisterSchema.safeParse(values);

  if (!validatedFields.success) {
    return { status: "error", message: "Invalid Fields!" };
  }

  let email: string;
  try {
    email = normalizeAccountEmail(validatedFields.data.email);
  } catch {
    return { status: "error", message: "Invalid fields" };
  }

  const { password, name } = validatedFields.data;

  try {
    const rateLimit = await enforceRateLimit({
      scope: "register",
      identifier: email,
      limit: 5,
      windowMs: 60 * 60 * 1000,
      headers: headers(),
    });
    if (!rateLimit.allowed) {
      return {
        status: "success",
        message: "If verification is required, instructions will be sent to that address",
      };
    }
  } catch (rateLimitError) {
    console.error("Registration rate-limit service unavailable");
    return { status: "error", message: "Registration is temporarily unavailable" };
  }

  try {
    const existingUser = await getUserByEmail(email);
    if (existingUser) {
      // Keep the same response for existing and new email addresses. Only
      // resend verification for an existing, still-unverified registration.
      if (!existingUser.emailVerified) {
        const verificationToken = await generateVerificationToken(email);
        try {
          await sendVerificationEmail(email, verificationToken.token);
        } catch (mailError) {
          console.error("Verification email delivery failed:", mailError);
        }
      }
      return {
        status: "success",
        message: "If verification is required, instructions will be sent to that address",
      };
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const createdUser = await sanityClient.createIfNotExists({
      _type: "user",
      _id: userDocumentIdForEmail(email),
      name,
      email,
      role: UserRole.USER,
      password: hashedPassword,
    });

    if (!createdUser || createdUser.email !== email) {
      throw new Error("Could not safely create the account");
    }

    const verificationToken = await generateVerificationToken(email);
    await sendVerificationEmail(email, verificationToken.token);

    return {
      status: "success",
      message: "If verification is required, instructions will be sent to that address",
    };
  } catch (error) {
    // Do not reveal whether an account already exists or whether mail delivery
    // failed, and do not expose Sanity/Resend error details to the caller.
    console.error("Registration flow failed:", error);
    return {
      status: "success",
      message: "If verification is required, instructions will be sent to that address",
    };
  }
}
