import { SHOW_QUERY_LOGS } from "@/lib/constants";
import { hashOneTimeToken } from "@/lib/token-security";
import type { PasswordResetToken } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";

export const getPasswordResetTokenByEmail = async (email: string) => {
  try {
    const passResetToken = await sanityFetch<PasswordResetToken>({
      query: '*[_type == "passwordResetToken" && identifier == $email][0]',
      params: { email },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log(
        "getPasswordResetTokenByEmail, passResetToken:",
        passResetToken,
      );
    }
    return passResetToken;
  } catch (error) {
    console.error("getPasswordResetTokenByEmail, error:", error);
    return null;
  }
};

export const getPasswordResetTokenByToken = async (token: string) => {
  try {
    const passResetToken = await sanityFetch<PasswordResetToken>({
      query: '*[_type == "passwordResetToken" && tokenHash == $tokenHash && !defined(consumedAt) && expires > $now][0]',
      params: {
        tokenHash: hashOneTimeToken(token),
        now: new Date().toISOString(),
      },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log(
        "getPasswordResetTokenByToken, passResetToken:",
        passResetToken,
      );
    }
    return passResetToken;
  } catch (error) {
    console.error("getPasswordResetTokenByToken, error:", error);
    return null;
  }
};
