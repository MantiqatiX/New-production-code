import { SHOW_QUERY_LOGS } from "@/lib/constants";
import type { Order } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";

export const getOrderByUserIdAndItemId = async (
  userId: string,
  itemId: string,
) => {
  if (!userId || !itemId) return null;

  try {
    const order = await sanityFetch<Order>({
      query: '*[_type == "order" && user._ref == $userId && item._ref == $itemId][0]',
      params: { userId, itemId },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getOrderByUserIdAndItemId, found:", Boolean(order));
    }
    return order;
  } catch (error) {
    console.error("getOrderByUserIdAndItemId, error:", error);
    return null;
  }
};
