import assert from "node:assert/strict";
import test from "node:test";
import { sourceFromSearch, searchWithSource } from "./course_source_url";

test("reads the source language from a query string", () => {
  assert.equal(sourceFromSearch("?source=en"), "en");
  assert.equal(sourceFromSearch("?utm=newsletter&source=zh-HK"), "zh-HK");
  assert.equal(sourceFromSearch("?source="), "");
  assert.equal(sourceFromSearch(""), null);
});

test("adds the source language without dropping other query parameters", () => {
  assert.equal(
    searchWithSource("?utm=newsletter", "en"),
    "?utm=newsletter&source=en",
  );
  assert.equal(searchWithSource("?source=en", "fr"), "?source=fr");
});

test('removes the source language for "all"', () => {
  assert.equal(searchWithSource("?source=en", "all"), "");
  assert.equal(
    searchWithSource("?utm=newsletter&source=en", "all"),
    "?utm=newsletter",
  );
  assert.equal(searchWithSource("", "all"), "");
});
