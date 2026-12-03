import { currentUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sanityClient } from "@/sanity/lib/client";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

function hasValidImageSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (type === "image/webp") {
    return (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  }
  if (type === "image/avif") {
    if (bytes.length < 12) return false;
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    return (
      String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" &&
      (brand === "avif" || brand === "avis")
    );
  }
  return false;
}

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rateLimit = await enforceRateLimit({
      scope: "image-upload",
      identifier: user.id,
      limit: 20,
      windowMs: 60 * 60 * 1000,
      headers: request.headers,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Upload limit reached. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        },
      );
    }
  } catch {
    console.error("Image upload rate-limit service unavailable");
    return NextResponse.json(
      { error: "Image upload is temporarily unavailable" },
      { status: 503 },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_IMAGE_BYTES + 256 * 1024) {
    return NextResponse.json({ error: "Upload request is too large" }, { status: 413 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "An image file is required" }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image must be between 1 byte and 5 MB" },
        { status: 413 },
      );
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, WebP and AVIF images are supported" },
        { status: 415 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidImageSignature(file.type, bytes)) {
      return NextResponse.json({ error: "Image content does not match its media type" }, { status: 415 });
    }

    const asset = await sanityClient.assets.upload("image", file, {
      filename: file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload",
      contentType: file.type,
    });
    return NextResponse.json({ asset }, { status: 201 });
  } catch (error) {
    console.error("Image upload failed:", error);
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
  }
}
