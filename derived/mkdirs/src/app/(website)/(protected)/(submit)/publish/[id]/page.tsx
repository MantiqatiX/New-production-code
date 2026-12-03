import SubmissionCardInPublishPage from "@/components/publish/submission-card-in-publish-page";
import ConfettiEffect from "@/components/shared/confetti-effect";
import { siteConfig } from "@/config/site";
import { currentUser } from "@/lib/auth";
import { constructMetadata } from "@/lib/metadata";
import { getPublishable } from "@/lib/submission";
import { sanityFetch } from "@/sanity/lib/fetch";
import { itemByIdQuery } from "@/sanity/lib/queries";
import type { ItemInfo } from "@/types";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata | undefined> {
  return constructMetadata({
    title: "Submit your product (3/3)",
    description: "Submit your product (3/3) Review and publish product",
    canonicalUrl: `${siteConfig.url}/publish/${params.id}`,
  });
}

export default async function PublishPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { [key: string]: string | string[] | undefined };
}) {
  const user = await currentUser();
  if (!user) {
    console.error("PublishPage, user not found");
    return redirect("/auth/login");
  }

  const { id } = params;
  const sessionId = typeof searchParams?.session_id === "string"
    ? searchParams.session_id
    : undefined;
  // console.log('PublishPage, itemId:', id);
  const item = await sanityFetch<ItemInfo>({
    query: itemByIdQuery,
    params: { id: id },
    disableCache: true,
  });

  if (!item) {
    console.error("PublishPage, item not found");
    return notFound();
  }
  // console.log("PublishPage, item:", item);

  // redirect to dashboard if the item is not submitted by the user
  if (item.submitter._id !== user.id) {
    console.error("PublishPage, user not match");
    return redirect("/dashboard");
  }

  // Never expose the publish step until the current server-side record
  // confirms approval for FREE or settled payment for PRO / SPONSOR.
  const publishable = getPublishable(item);
  if (!publishable) {
    return redirect("/dashboard");
  }
  const showConfetti = Boolean(sessionId) && publishable;

  return (
    <div>
      {/* show confetti if the payment is successful */}
      {showConfetti && <ConfettiEffect />}

      <SubmissionCardInPublishPage item={item} />
    </div>
  );
}
