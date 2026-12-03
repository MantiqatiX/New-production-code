import { createClient } from "next-sanity";
import { createHash } from "node:crypto";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
const token = process.env.SANITY_API_TOKEN;
const apply = process.argv.includes("--apply");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : 10_000;

if (!projectId || !dataset || !token) {
  throw new Error(
    "Set NEXT_PUBLIC_SANITY_PROJECT_ID, NEXT_PUBLIC_SANITY_DATASET and SANITY_API_TOKEN before running this migration.",
  );
}
if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100_000) {
  throw new Error("Invalid --limit value; expected 1..100000");
}

const client = createClient({
  projectId,
  dataset,
  apiVersion: "2024-08-01",
  token,
  useCdn: false,
});

type LegacyTokenDocument = {
  _id: string;
  _rev: string;
  _type: "verificationToken" | "passwordResetToken";
  token?: string;
  tokenHash?: string;
};

const totalLegacy = await client.fetch<number>(
  'count(*[_type in ["verificationToken", "passwordResetToken"] && defined(token)])',
);
const documents = await client.fetch<LegacyTokenDocument[]>(
  '*[_type in ["verificationToken", "passwordResetToken"] && defined(token)] | order(_createdAt asc) [0...$limit] { _id, _rev, _type, token, tokenHash }',
  { limit },
);

let migrated = 0;
let wouldMigrate = 0;
let alreadyHasHash = 0;

for (const document of documents) {
  const tokenHash =
    document.tokenHash ??
    (document.token
      ? createHash("sha256").update(document.token, "utf8").digest("hex")
      : undefined);

  if (!tokenHash) {
    console.warn("Skipped token document with no hashable value:", document._id);
    continue;
  }

  if (document.tokenHash) {
    alreadyHasHash += 1;
  }

  if (!apply) {
    // Never print or export the old token or the new hash.
    wouldMigrate += 1;
    console.log(
      `DRY RUN: would remove legacy plaintext token from ${document._type} ${document._id}`,
    );
    continue;
  }

  await client
    .patch(document._id)
    .ifRevisionId(document._rev)
    .set({ tokenHash })
    .unset(["token"])
    .commit();

  migrated += 1;
}

console.log(
  JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    scanned: documents.length,
    migrated,
    wouldMigrate,
    alreadyHasHash,
    remainingEstimate: Math.max(0, totalLegacy - migrated),
    truncatedByLimit: totalLegacy > documents.length,
  }),
);

if (!apply) {
  console.log("No data changed. Re-run with --apply to migrate and delete legacy plaintext token fields.");
}
