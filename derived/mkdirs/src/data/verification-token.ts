import { SHOW_QUERY_LOGS } from "@/lib/constants";
import type { VerificationToken } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";

export const getVerificationTokenByEmail = async (email: string) => {
  try {
    const verToken = await sanityFetch<VerificationToken>({
      query: '*[_type == "verificationToken" && identifier == $email][0]',
      params: { email },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getVerificationTokenByEmail, verToken:", verToken);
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
      query: '*[_type == "verificationToken" && token == $token][0]',
      params: { token },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getVerificationTokenByToken, verToken:", verToken);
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
      query: '*[_type == "verificationToken" && identifier == $identifier && token == $token][0]',
      params: { identifier, token },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log(
        "getVerificationTokenByIdentifierAndToken, verToken:",
        verToken,
      );
    }
    return verToken;
  } catch (error) {
    console.error("getVerificationTokenByIdentifierAndToken, error:", error);
    return null;
  }
};
