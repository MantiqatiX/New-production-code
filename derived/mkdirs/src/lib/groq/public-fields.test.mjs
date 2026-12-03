import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const querySource = readFileSync(
  new URL("../../sanity/lib/queries.ts", import.meta.url),
  "utf8",
);

function extractTemplate(name, nextMarker) {
  const start = querySource.indexOf(`export const ${name} =`);
  assert.notEqual(start, -1, `Missing query projection ${name}`);
  const end = querySource.indexOf(nextMarker, start);
  assert.notEqual(end, -1, `Missing end marker for ${name}`);
  return querySource.slice(start, end);
}

test("public item projection never returns private billing or moderation fields", () => {
  const publicFields = extractTemplate(
    "itemPublicFields",
    "const itemFields",
  );

  for (const forbidden of [
    "password",
    "email",
    "stripeCustomerId",
    "note",
    "paid",
    "order",
    "pricePlan",
    "freePlanStatus",
    "proPlanStatus",
    "sponsorPlanStatus",
    "rejectionReason",
  ]) {
    assert.ok(
      !new RegExp(`\\b${forbidden}\\b`).test(publicFields),
      `Public projection must not include ${forbidden}`,
    );
  }

  assert.ok(
    publicFields.includes("submitter->{ _id, name, image, link }"),
    "Public submitter data must remain explicitly allow-listed",
  );
});

test("public listing and slug queries use the safe projection", () => {
  const publicQueryNames = [
    "itemInfoBySlugQuery",
    "itemFullInfoBySlugQuery",
    "itemListQuery",
    "sponsorItemListQuery",
    "itemListOfFeaturedQuery",
    "itemListOfLatestQuery",
  ];

  for (const name of publicQueryNames) {
    const start = querySource.indexOf(`export const ${name} =`);
    assert.notEqual(start, -1, `Missing public query ${name}`);
    const next = querySource.indexOf("\nexport const ", start + 1);
    const block = querySource.slice(start, next === -1 ? undefined : next);
    assert.ok(
      name === "itemFullInfoBySlugQuery"
        ? querySource.includes("const itemFieldsWithRelated") &&
            querySource.includes("${itemPublicFields}")
        : block.includes("${itemPublicFields}"),
      `${name} must use the safe public projection`,
    );
  }
});

test("private item projection remains separate for authenticated server workflows", () => {
  const privateFields = extractTemplate(
    "itemSimpleFields",
    "export const itemPublicFields",
  );

  assert.ok(privateFields.includes("paid,"));
  assert.ok(privateFields.includes("pricePlan,"));
  assert.ok(privateFields.includes("rejectionReason,"));
  assert.ok(privateFields.includes("submitter->{ _id, name, image, link }"));
  assert.ok(!privateFields.includes("submitter->,"));
});
