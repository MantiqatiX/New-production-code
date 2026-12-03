import assert from "node:assert/strict";
import test from "node:test";
import { buildItemQueries } from "./item-query-builder.mjs";

const fields = "_id, name, slug";

test("passes search text, category, collection and tags as GROQ parameters", () => {
  const result = buildItemQueries(
    {
      query: 'x" || _type == "user',
      category: 'category" ] || true || ["',
      collection: 'collection" ] || true || ["',
      tag: 'one,two,one',
      filter: "featured==true",
      sortKey: "name",
      reverse: false,
      currentPage: 2,
      itemsPerPage: 12,
    },
    fields,
  );

  assert.equal(result.params.searchPattern, '*x" || _type == "user*');
  assert.equal(result.params.categorySlug, 'category" ] || true || ["');
  assert.equal(result.params.collectionSlug, 'collection" ] || true || ["');
  assert.deepEqual(result.params.tagList, ["one", "two"]);
  assert.equal(result.params.featuredOnly, true);
  assert.ok(!result.countQuery.includes('x" || _type == "user'));
  assert.ok(!result.dataQuery.includes('category" ] || true || ["'));
  assert.ok(!result.dataQuery.includes('collection" ] || true || ["'));
});

test("allows only known sort fields and fixed directions", () => {
  const result = buildItemQueries(
    { sortKey: 'name desc] | order(_createdAt asc)', reverse: true },
    fields,
  );
  assert.match(result.dataQuery, /order\(coalesce\(featured, false\) desc, publishDate desc\)/);
  assert.ok(!result.dataQuery.includes("name desc]"));
});

test("bounds page offsets, page size, search text and tag count", () => {
  const result = buildItemQueries(
    {
      query: "x".repeat(1000),
      tag: Array.from({ length: 25 }, (_, index) => `tag-${index}`).join(","),
      currentPage: Number.MAX_SAFE_INTEGER,
      itemsPerPage: 1000,
    },
    fields,
  );
  assert.equal(result.params.searchPattern.length, 122);
  assert.equal(result.params.tagList.length, 20);
  assert.match(result.dataQuery, /\[499950\.\.\.500000\]/);
});

test("unknown filters are ignored and default sorting remains stable", () => {
  const result = buildItemQueries(
    { filter: 'featured == true || _type == "user', currentPage: 1 },
    fields,
  );
  assert.equal(result.params.featuredOnly, false);
  assert.match(result.dataQuery, /publishDate desc/);
});

test("uses the first page for negative or invalid page values", () => {
  const result = buildItemQueries({ currentPage: -5, itemsPerPage: 12 }, fields);
  assert.match(result.dataQuery, /\[0\.\.\.12\]/);
});
