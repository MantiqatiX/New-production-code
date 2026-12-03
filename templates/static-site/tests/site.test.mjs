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
