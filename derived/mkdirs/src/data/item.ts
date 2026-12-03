import { ITEMS_PER_PAGE, SHOW_QUERY_LOGS } from "@/lib/constants";
import type { Item, ItemListQueryResult } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemSimpleFields } from "@/sanity/lib/queries";
import type { ItemInfo } from "@/types";
import { buildItemQueries } from "@/lib/groq/item-query-builder.mjs";

/**
 * get item by id
 */
export async function getItemById(id: string) {
  try {
    const item = await sanityFetch<Item>({
      query: '*[_type == "item" && _id == $id][0]',
      params: { id },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getItemById, item:", item);
    }
    return item;
  } catch (error) {
    console.error("getItemById, error:", error);
    return null;
  }
}

/**
 * get item info by id, with submitter info & images, etc.
 */
export async function getItemInfoById(id: string) {
  try {
    const item = await sanityFetch<ItemInfo>({
      query: `*[_type == "item" && _id == $id][0] {
        ${itemSimpleFields}
      }`,
      params: { id },
      disableCache: true,
    });
    if (SHOW_QUERY_LOGS) {
      console.log("getItemInfoById, item:", item);
    }
    return item;
  } catch (error) {
    console.error("getItemInfoById, error:", error);
    return null;
  }
}

/**
 * get items from sanity
 */
export async function getItems({
  collection,
  category,
  tag,
  sortKey,
  reverse,
  query,
  filter,
  currentPage,
  hasSponsorItem,
}: {
  collection?: string;
  category?: string;
  tag?: string;
  sortKey?: string;
  reverse?: boolean;
  query?: string;
  filter?: string;
  currentPage: number;
  hasSponsorItem?: boolean;
}) {
  const itemsPerPage = hasSponsorItem ? ITEMS_PER_PAGE - 1 : ITEMS_PER_PAGE;
  const { countQuery, dataQuery, params } = buildItemQueries(
    {
      collection,
      category,
      tag,
      sortKey,
      reverse,
      query,
      filter,
      currentPage,
      itemsPerPage,
    },
    itemSimpleFields,
  );

  const [totalCount, items] = await Promise.all([
    sanityFetch<number>({ query: countQuery, params }),
    sanityFetch<ItemListQueryResult>({ query: dataQuery, params }),
  ]);

  if (SHOW_QUERY_LOGS) {
    console.log("getItems, totalCount:", totalCount);
    console.log("getItems, params:", params);
  }

  return { items, totalCount };
}
