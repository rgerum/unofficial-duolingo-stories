import assert from "node:assert/strict";
import test from "node:test";
import { sourceFromSearch, searchWithSource } from "./course_source_url";

test("reads and writes ?source= without touching other parameters", () => {
  assert.equal(sourceFromSearch("?utm=newsletter&source=zh-HK"), "zh-HK");
  assert.equal(
    searchWithSource("?utm=newsletter", "en"),
    "?utm=newsletter&source=en",
  );
  assert.equal(
    searchWithSource("?utm=newsletter&source=en", "all"),
    "?utm=newsletter",
  );
});
