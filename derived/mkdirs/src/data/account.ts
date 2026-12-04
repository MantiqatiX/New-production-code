import { SHOW_QUERY_LOGS } from "@/lib/constants";
import type { Account } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";

export const getAccountByUserId = async (userId: string) => {
  try {
    if (!userId) return null;
    const account = await sanityFetch<Account>({
      query: '*[_type == "account" && userId == $userId][0]',
      params: { userId },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getAccountByUserId, found:", Boolean(account));
    }
    return account;
  } catch (error) {
    console.error("getAccountByUserId, error:", error);
    return null;
  }
};

export const getAccountByProviderAccountId = async (
  providerAccountId: string,
  provider: string,
) => {
  try {
    if (!providerAccountId || !provider) return null;
    const account = await sanityFetch<Account>({
      query: '*[_type == "account" && providerAccountId == $providerAccountId && provider == $provider][0]',
      params: { providerAccountId, provider },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getAccountByProviderAccountId, found:", Boolean(account));
    }
    return account;
  } catch (error) {
    console.error("getAccountByProviderAccountId, error:", error);
    return null;
  }
};
