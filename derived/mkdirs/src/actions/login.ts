"use server";

import { signIn } from "@/auth";
import { getUserByEmail } from "@/data/user";
import { sendVerificationEmail } from "@/lib/mail";
import { LoginSchema } from "@/lib/schemas";
import { generateVerificationToken } from "@/lib/tokens";
import { normalizeAccountEmail } from "@/lib/identity-security";
import { enforceRateLimit } from "@/lib/rate-limit";
import { DEFAULT_LOGIN_REDIRECT } from "@/routes";
import { AuthError } from "next-auth";
import type * as z from "zod";
import { headers } from "next/headers";

export type ServerActionResponse = {
  status: "success" | "error";
  message?: string;
  redirectUrl?: string;
};

export async function login(
  values: z.infer<typeof LoginSchema>,
  callbackUrl?: string | null,
): Promise<ServerActionResponse> {
  const validatedFields = LoginSchema.safeParse(values);
  if (!validatedFields.success) {
    return { status: "error", message: "Invalid fields!" };
  }

  const { password } = validatedFields.data;
  let email: string;
  try {
    email = normalizeAccountEmail(validatedFields.data.email);
    const rateLimit = await enforceRateLimit({
      scope: "login",
      identifier: email,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      headers: headers(),
    });
    if (!rateLimit.allowed) {
      return {
        status: "error",
        message: "Unable to sign in. Check your credentials and email verification.",
      };
    }
  } catch (rateLimitError) {
    console.error("Login rate-limit service unavailable");
    return {
      status: "error",
      message: "Sign-in is temporarily unavailable",
    };
  }

  const existingUser = await getUserByEmail(email);
  if (!existingUser || !existingUser.email || !existingUser.password) {
    return { status: "error", message: "Unable to sign in. Check your credentials and email verification." };
  }

  if (!existingUser.emailVerified) {
    const verificationToken = await generateVerificationToken(
      existingUser.email,
    );
    await sendVerificationEmail(
      verificationToken.identifier,
      verificationToken.token,
    );
    return {
      status: "success",
      message: "Unable to sign in. Check your credentials and email verification.",
    };
  }

  try {
    console.log("login, start signIn");
    // https://youtu.be/1MTyCvS05V4?t=9828
    await signIn("credentials", {
      email,
      password,
      redirect: false,
      redirectTo: callbackUrl || DEFAULT_LOGIN_REDIRECT,
    });

    return {
      status: "success",
      message: "Login success",
      redirectUrl: callbackUrl || DEFAULT_LOGIN_REDIRECT,
    };
  } catch (error) {
    // console.error("login, error:", error);
    if (error instanceof AuthError) {
      switch (error.type) {
        case "CredentialsSignin":
          return { status: "error", message: "Unable to sign in. Check your credentials and email verification." };
        default:
          return { status: "error", message: "Something went wrong!" };
      }
    }
    return { status: "error", message: "Something went wrong!" };
  }
}
