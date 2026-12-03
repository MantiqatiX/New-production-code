import { ITEMS_PER_PAGE, SHOW_QUERY_LOGS } from "@/lib/constants";
import type { Item, ItemListQueryResult } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemSimpleFields } from "@/sanity/lib/queries";
import type { ItemInfo } from "@/types";

const SAFE_SORT_FIELDS = new Set(["publishDate", "name"] as const);
const SAFE_FILTERS: Record<string, string> = {
  "featured==true": "featured == true",
};

/**
 * get item by id
 */
export async function getItemById(id: string) {
  if (!id) return null;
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
  if (!id) return null;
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
  const { countQuery, dataQuery, params } = buildQuery(
    collection,
    category,
    tag,
    sortKey,
    reverse,
    query,
    filter,
    currentPage,
    itemsPerPage,
  );

  const [totalCount, items] = await Promise.all([
    sanityFetch<number>({ query: countQuery, params }),
    sanityFetch<ItemListQueryResult>({ query: dataQuery, params }),
  ]);
  return { items, totalCount };
}

/**
 * Build parameterized catalog queries. Only fixed filter/sort fragments are
 * interpolated; all URL, search and slug values are passed as GROQ parameters.
 */
const buildQuery = (
  collection?: string,
  category?: string,
  tag?: string,
  sortKey?: string,
  reverse?: boolean,
  query?: string,
  filter?: string,
  currentPage = 1,
  itemsPerPage = ITEMS_PER_PAGE,
) => {
  const safeSortKey = SAFE_SORT_FIELDS.has(sortKey as "publishDate" | "name")
    ? sortKey!
    : "publishDate";
  const orderDirection = reverse ? "desc" : "asc";
  const sortOrder = `| order(coalesce(featured, false) desc, ${safeSortKey} ${orderDirection})`;

  const safeQuery = typeof query === "string" ? query.trim().slice(0, 120) : "";
  const safeCollection = typeof collection === "string" ? collection.trim().slice(0, 120) : "";
  const safeCategory = typeof category === "string" ? category.trim().slice(0, 120) : "";
  const safeTags = typeof tag === "string"
    ? [...new Set(tag.split(",").map((value) => value.trim()).filter(Boolean))].slice(0, 20)
    : [];

  const filterCondition = filter ? SAFE_FILTERS[filter] : undefined;
  const conditions = [
    '_type == "item"',
    "defined(slug.current)",
    "defined(publishDate)",
    "forceHidden != true",
    "sponsor != true",
  ];
  const params: Record<string, string | string[]> = {};

  if (safeQuery) {
    conditions.push("(name match $queryPattern || description match $queryPattern || introduction match $queryPattern)");
    params.queryPattern = `*${safeQuery}*`;
  }
  if (filterCondition) {
    conditions.push(filterCondition);
  }
  if (safeCollection) {
    conditions.push('references(*[_type == "collection" && slug.current == $collectionSlug]._id)');
    params.collectionSlug = safeCollection;
  }
  if (safeCategory) {
    conditions.push('references(*[_type == "category" && slug.current == $categorySlug]._id)');
    params.categorySlug = safeCategory;
  }
  if (safeTags.length > 0) {
    conditions.push("count((tags[]->slug.current)[@ in $tagSlugs]) == count($tagSlugs)");
    params.tagSlugs = safeTags;
  }

  const whereClause = conditions.join(" && ");
  const safePage = Number.isSafeInteger(currentPage)
    ? Math.min(Math.max(currentPage, 1), 10_000)
    : 1;
  const safePageSize = Number.isSafeInteger(itemsPerPage)
    ? Math.min(Math.max(itemsPerPage, 1), ITEMS_PER_PAGE)
    : ITEMS_PER_PAGE;
  const offsetStart = (safePage - 1) * safePageSize;
  const offsetEnd = offsetStart + safePageSize;

  const countQuery = `count(*[${whereClause}])`;
  const dataQuery = `*[${whereClause}] ${sortOrder} [${offsetStart}...${offsetEnd}] {
    ${itemSimpleFields}
  }`;

  return { countQuery, dataQuery, params };
};
