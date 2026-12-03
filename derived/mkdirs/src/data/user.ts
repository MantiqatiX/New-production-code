import { SHOW_QUERY_LOGS } from "@/lib/constants";
import { normalizeAccountEmail } from "@/lib/identity-security";
import type { User, UserWithAccountsQueryResult } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";
import { userWithAccountsQuery } from "@/sanity/lib/queries";

export const getUserByEmail = async (email: string) => {
  try {
    const user = await sanityFetch<User>({
      query: '*[_type == "user" && lower(email) == $email][0]',
      params: { email: normalizeAccountEmail(email) },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getUserByEmail, found:", Boolean(user));
    }
    return user;
  } catch (error) {
    console.error("getUserByEmail, error:", error);
    return null;
  }
};

export const getUserById = async (userId: string) => {
  try {
    if (!userId) return null;
    const user = await sanityFetch<User>({
      query: '*[_type == "user" && _id == $userId][0]',
      params: { userId },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getUserById, found:", Boolean(user));
    }
    return user;
  } catch (error) {
    console.error("getUserById, error:", error);
    return null;
  }
};

export const getUserByIdWithAccounts = async (userId: string) => {
  try {
    const user = await sanityFetch<UserWithAccountsQueryResult>({
      query: userWithAccountsQuery,
      params: { id: userId },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getUserByIdWithAccounts, found:", Boolean(user));
    }
    return user;
  } catch (error) {
    console.error("getUserByIdWithAccounts, error:", error);
    return null;
  }
};
