import { getItemEmailContextById } from "@/data/item";
import { getUserById } from "@/data/user";
import { currentUser } from "@/lib/auth";
import { sendApprovalEmail, sendRejectionEmail } from "@/lib/mail";
import { enforceRateLimit } from "@/lib/rate-limit";
import { PricePlans } from "@/lib/submission";
import { getDashboardLink, getItemLinkInWebsite } from "@/lib/utils";
import { UserRole } from "@/types/user-role";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  // Origin checks alone are forgeable outside browsers. Require an authenticated
  // administrator before using the privileged Resend account.
  const sessionUser = await currentUser();
  if (!sessionUser?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const databaseUser = await getUserById(sessionUser.id);
  if (databaseUser?.role !== UserRole.ADMIN) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const rateLimit = await enforceRateLimit({
      scope: "admin-email",
      identifier: sessionUser.id,
      limit: 40,
      windowMs: 60 * 60 * 1000,
      headers: request.headers,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { message: "Email action limit reached. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        },
      );
    }
  } catch {
    console.error("Admin email rate-limit service unavailable");
    return NextResponse.json(
      { message: "Email service is temporarily unavailable" },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON" }, { status: 400 });
  }

  const itemId =
    body && typeof body === "object" && "itemId" in body
      ? (body as { itemId?: unknown }).itemId
      : null;
  if (typeof itemId !== "string" || itemId.length < 1 || itemId.length > 128) {
    return NextResponse.json({ message: "Invalid item ID" }, { status: 400 });
  }

  try {
    const item = await getItemEmailContextById(itemId);
    if (!item || !item.submitter?.email) {
      return NextResponse.json(
        { message: "Item or submitter email not found" },
        { status: 404 },
      );
    }

    const recipientName = item.submitter.name ?? item.submitter.email;
    if (item.pricePlan !== PricePlans.FREE) {
      return NextResponse.json(
        { message: "No email sent for paid plans" },
        { status: 200 },
      );
    }

    if (item.freePlanStatus === "approved") {
      if (!item.slug?.current) {
        return NextResponse.json({ message: "Item has no public slug" }, { status: 409 });
      }
      await sendApprovalEmail(
        recipientName,
        item.submitter.email,
        getItemLinkInWebsite(item.slug.current),
      );
    } else if (item.freePlanStatus === "rejected") {
      await sendRejectionEmail(
        recipientName,
        item.submitter.email,
        getDashboardLink(),
      );
    } else {
      return NextResponse.json(
        { message: "Item is not approved or rejected" },
        { status: 409 },
      );
    }

    return NextResponse.json({ message: "Email sent successfully" }, { status: 200 });
  } catch (error) {
    console.error("Admin email action failed:", error);
    return NextResponse.json({ message: "Failed to send email" }, { status: 500 });
  }
}
