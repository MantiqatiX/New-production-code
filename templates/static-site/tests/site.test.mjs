import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(here, "../site");
const html = readFileSync(resolve(siteDir, "index.html"), "utf8");
const css = readFileSync(resolve(siteDir, "styles.css"), "utf8");
const js = readFileSync(resolve(siteDir, "app.js"), "utf8");

test("static page declares language, viewport, title and description", () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<html\s+lang=["'][a-z-]+["']/i);
  assert.match(html, /name=["']viewport["']/i);
  assert.match(html, /<title>\s*[^<]+\s*<\/title>/i);
  assert.match(html, /name=["']description["']/i);
});

test("page has a single main landmark and a working skip link", () => {
  assert.equal((html.match(/<main\b/gi) ?? []).length, 1);
  assert.match(html, /<main\b[^>]*id=["']main["']/i);
  assert.match(html, /class=["']skip-link["'][^>]*href=["']#main["']/i);
  assert.match(html, /<nav\b[^>]*aria-label=/i);
});

test("local stylesheet and script references exist", () => {
  const localRefs = [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)]
    .map((match) => match[1])
    .filter((value) => !/^(?:#|\/\/|https?:|mailto:|tel:|data:|javascript:)/i.test(value));

  for (const value of localRefs) {
    const path = value.split(/[?#]/, 1)[0];
    if (!path || path.startsWith("/")) continue;
    assert.ok(
      existsSync(resolve(siteDir, path)),
      `Missing local asset referenced by index.html: ${value}`,
    );
  }
});

test("CSS includes visible keyboard focus and a responsive breakpoint", () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media\s*\(max-width:/);
});

test("footer year update uses textContent rather than HTML injection", () => {
  assert.match(js, /querySelector\(["']#current-year["']\)/);
  assert.match(js, /yearElement\.textContent\s*=/);
  assert.doesNotMatch(js, /yearElement\.innerHTML\s*=/);
});

test("heading hierarchy has one level-one heading and no skipped levels", () => {
  const levels = [...html.matchAll(/<h([1-6])\\b/gi)].map((match) => Number(match[1]));
  assert.equal(levels.filter((level) => level === 1).length, 1);
  assert.ok(levels.length > 0, "Page should contain headings");

  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(
      levels[index] <= levels[index - 1] + 1,
      `Heading level jumps from h${levels[index - 1]} to h${levels[index]}`,
    );
  }
});

test("every link has a destination and a non-empty accessible name", () => {
  const anchors = [...html.matchAll(/<a\\b([^>]*)>([\\s\\S]*?)<\\/a>/gi)];
  assert.ok(anchors.length > 0, "Page should expose at least one link");

  for (const [, attributes, innerHtml] of anchors) {
    assert.match(attributes, /\\bhref=[\\"'][^\\"']+[\\"']/i);
    const hasLabel = /\\baria-label=[\\"'][^\\"']+[\\"']/i.test(attributes);
    const visibleText = innerHtml.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/gi, " ").trim();
    assert.ok(hasLabel || visibleText.length > 0, "Link must have visible text or aria-label");
  }
});

test("ARIA labelledby references point to existing element IDs", () => {
  const ids = new Set(
    [...html.matchAll(/\\bid=[\\"']([^\\"']+)[\\"']/gi)].map((match) => match[1]),
  );
  const references = [...html.matchAll(/\\baria-labelledby=[\\"']([^\\"']+)[\\"']/gi)];

  for (const [, value] of references) {
    for (const id of value.trim().split(/\\s+/)) {
      assert.ok(ids.has(id), `aria-labelledby references missing ID: ${id}`);
    }
  }
});

test("images provide alternative text", () => {
  const images = [...html.matchAll(/<img\\b([^>]*)>/gi)];
  for (const [, attributes] of images) {
    assert.match(attributes, /\\balt=[\\"'][^\\"']*[\\"']/i);
  }
});
