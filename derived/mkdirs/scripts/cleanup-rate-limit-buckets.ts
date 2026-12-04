import { createClient } from "next-sanity";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
const token = process.env.SANITY_API_TOKEN;
const apply = process.argv.includes("--apply");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const pageSize = limitArg ? Number(limitArg.slice("--limit=".length)) : 250;

if (!projectId || !dataset || !token) {
  throw new Error(
    "Set NEXT_PUBLIC_SANITY_PROJECT_ID, NEXT_PUBLIC_SANITY_DATASET and SANITY_API_TOKEN before running cleanup.",
  );
}
if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500) {
  throw new Error("Invalid --limit value; expected 1..500");
}

const client = createClient({
  projectId,
  dataset,
  apiVersion: "2024-08-01",
  token,
  useCdn: false,
});

const now = new Date().toISOString();
const totalExpired = await client.fetch<number>(
  '*[_type == "rateLimitBucket" && expiresAt < $now] | count()',
  { now },
);

if (!apply) {
  console.log(
    JSON.stringify({
      mode: "dry-run",
      expiredBuckets: totalExpired,
      message: "No data changed. Re-run with --apply to delete expired counters.",
    }),
  );
  process.exit(0);
}

let deleted = 0;
let lastId = "";
while (true) {
  const page = await client.fetch<Array<{ _id: string }>>(
    '*[_type == "rateLimitBucket" && expiresAt < $now && _id > $lastId] | order(_id asc) [0...$limit] { _id }',
    { now, lastId, limit: pageSize },
  );
  if (page.length === 0) break;

  for (const bucket of page) {
    await client.delete(bucket._id);
    deleted += 1;
  }
  lastId = page[page.length - 1]._id;
}

console.log(
  JSON.stringify({
    mode: "apply",
    expiredBucketsAtStart: totalExpired,
    deleted,
    remainingEstimate: Math.max(0, totalExpired - deleted),
  }),
);
