import { SUBMISSIONS_PER_PAGE } from "@/lib/constants";
import type { SubmissionListQueryResult } from "@/sanity.types";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemSimpleFields } from "@/sanity/lib/queries";

/**
 * get submissions from sanity
 */
export async function getSubmissions({
  userId,
  currentPage,
}: {
  userId?: string;
  currentPage: number;
}) {
  // A missing identity must never widen a personal dashboard query to all users.
  if (!userId?.trim()) {
    return { submissions: [], totalCount: 0 };
  }

  const { countQuery, dataQuery, params } = buildQuery(userId, currentPage);
  const [totalCount, submissions] = await Promise.all([
    sanityFetch<number>({
      query: countQuery,
      params,
      disableCache: true,
    }),
    sanityFetch<SubmissionListQueryResult>({
      query: dataQuery,
      params,
      disableCache: true,
    }),
  ]);
  return { submissions, totalCount };
}

/**
 * Build count and data queries using bound values. Page offsets are computed
 * from validated integers and are never taken from raw GROQ/URL fragments.
 */
const buildQuery = (userId: string, currentPage = 1) => {
  const safePage = Number.isSafeInteger(currentPage)
    ? Math.min(Math.max(currentPage, 1), 10_000)
    : 1;
  const offsetStart = (safePage - 1) * SUBMISSIONS_PER_PAGE;
  const offsetEnd = offsetStart + SUBMISSIONS_PER_PAGE;

  const countQuery = `count(*[_type == "item" && defined(slug.current)
    && submitter._ref == $userId])`;
  const dataQuery = `*[_type == "item" && defined(slug.current)
    && submitter._ref == $userId]
    | order(_createdAt desc) [${offsetStart}...${offsetEnd}] {
      ${itemSimpleFields}
    }`;

  return {
    countQuery,
    dataQuery,
    params: { userId },
  };
};
