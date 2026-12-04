import { SHOW_QUERY_LOGS } from "@/lib/constants";
import { hashOneTimeToken } from "@/lib/token-security";
import { normalizeAccountEmail } from "@/lib/identity-security";
import type { VerificationToken } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";

export const getVerificationTokenByEmail = async (email: string) => {
  try {
    const verToken = await sanityFetch<VerificationToken>({
      query: '*[_type == "verificationToken" && lower(identifier) == $email][0]',
      params: { email: normalizeAccountEmail(email) },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getVerificationTokenByEmail, found:", Boolean(verToken));
    }
    return verToken;
  } catch (error) {
    console.error("getVerificationTokenByEmail, error:", error);
    return null;
  }
};

export const getVerificationTokenByToken = async (token: string) => {
  try {
    const verToken = await sanityFetch<VerificationToken>({
      query: '*[_type == "verificationToken" && tokenHash == $tokenHash && !defined(consumedAt) && expires > $now][0]',
      params: {
        tokenHash: hashOneTimeToken(token),
        now: new Date().toISOString(),
      },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getVerificationTokenByToken, found:", Boolean(verToken));
    }
    return verToken;
  } catch (error) {
    console.error("getVerificationTokenByToken, error:", error);
    return null;
  }
};

export const getVerificationTokenByIdentifierAndToken = async (
  identifier: string,
  token: string,
) => {
  try {
    const verToken = await sanityFetch<VerificationToken>({
      query: '*[_type == "verificationToken" && identifier == $identifier && tokenHash == $tokenHash && !defined(consumedAt) && expires > $now][0]',
      params: {
        identifier,
        tokenHash: hashOneTimeToken(token),
        now: new Date().toISOString(),
      },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getVerificationTokenByIdentifierAndToken, found:", Boolean(verToken));
    }
    return verToken;
  } catch (error) {
    console.error("getVerificationTokenByIdentifierAndToken, error:", error);
    return null;
  }
};
