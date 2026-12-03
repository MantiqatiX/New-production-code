const MAX_SEARCH_LENGTH = 120;
const MAX_SLUG_LENGTH = 120;
const MAX_TAGS = 20;
const MAX_PAGE = 10_000;
const ALLOWED_SORT_FIELDS = new Set(["name", "publishDate"]);

/**
 * Builds the public item list queries without embedding request values in GROQ.
 * Only allowlisted identifiers and bounded integers are interpolated into the
 * query text; all user-controlled data is passed through GROQ parameters.
 *
 * @param {{
 *   collection?: string;
 *   category?: string;
 *   tag?: string;
 *   sortKey?: string;
 *   reverse?: boolean;
 *   query?: string;
 *   filter?: string;
 *   currentPage?: number;
 *   itemsPerPage?: number;
 * }} input
 * @param {string} itemFields
 */
export function buildItemQueries(input, itemFields) {
  const searchText = typeof input.query === "string"
    ? input.query.trim().slice(0, MAX_SEARCH_LENGTH)
    : "";
  const searchPattern = searchText ? `*${searchText}*` : null;

  const normalizeSlug = (value) => {
    if (typeof value !== "string") return null;
    const normalized = value.trim().slice(0, MAX_SLUG_LENGTH);
    return normalized.length > 0 ? normalized : null;
  };

  const collectionSlug = normalizeSlug(input.collection);
  const categorySlug = normalizeSlug(input.category);
  const tagList = typeof input.tag === "string"
    ? [...new Set(input.tag.split(",").map((tag) => tag.trim()).filter(Boolean))]
        .slice(0, MAX_TAGS)
    : [];

  const sortField = ALLOWED_SORT_FIELDS.has(input.sortKey)
    ? input.sortKey
    : "publishDate";
  const sortDirection = input.reverse === false ? "asc" : "desc";

  const requestedPage = Number.isSafeInteger(input.currentPage)
    ? input.currentPage
    : 1;
  const currentPage = Math.min(Math.max(requestedPage, 1), MAX_PAGE);
  const requestedPageSize = Number.isSafeInteger(input.itemsPerPage)
    ? input.itemsPerPage
    : 12;
  const pageSize = Math.min(Math.max(requestedPageSize, 1), 50);
  const offsetStart = (currentPage - 1) * pageSize;
  const offsetEnd = offsetStart + pageSize;

  const params = {
    searchPattern,
    collectionSlug,
    categorySlug,
    tagList,
    featuredOnly: input.filter === "featured==true",
  };

  const baseQuery = `*[_type == "item"
    && defined(slug.current)
    && defined(publishDate)
    && forceHidden != true
    && sponsor != true
    && (!defined($searchPattern)
      || name match $searchPattern
      || description match $searchPattern
      || introduction match $searchPattern)
    && (!defined($collectionSlug)
      || references(*[_type == "collection" && slug.current == $collectionSlug]._id))
    && (!defined($categorySlug)
      || references(*[_type == "category" && slug.current == $categorySlug]._id))
    && (count($tagList) == 0
      || count((tags[]->slug.current)[@ in $tagList]) == count($tagList))
    && ($featuredOnly != true || featured == true)
  ]`;

  const countQuery = `count(${baseQuery})`;
  const dataQuery = `${baseQuery}
    | order(coalesce(featured, false) desc, ${sortField} ${sortDirection})
    [${offsetStart}...${offsetEnd}] {
      ${itemFields}
    }`;

  return { countQuery, dataQuery, params };
}
