import assert from "node:assert/strict";
import { test } from "node:test";
import { steps } from "./story";

test("replay targets preserve the dialogue and cover each clip without gaps", () => {
  for (const step of steps) {
    if (!("speaker" in step)) continue;
    let cursor = step.start;
    for (const phrase of step.phrases) {
      assert.equal(phrase.start, cursor);
      assert.ok(phrase.end > cursor);
      assert.ok(phrase.text.trim());
      cursor = phrase.end;
    }
    assert.equal(cursor, step.end);
    assert.equal(step.phrases.map((p) => p.text).join(" "), step.line);
  }
});

test("the question about the keys has a separate replay target for keys", () => {
  const line = steps.find(
    (step) => "line" in step && step.line.includes("Where are my keys?"),
  );
  assert.ok(line && "phrases" in line);
  assert.ok(
    line.phrases.some((p) => p.text === "keys?" && p.start > line.start),
  );
});

test("sample gloss intervals cover each signed line independently of English", () => {
  for (const step of steps) {
    if (!("speaker" in step)) continue;
    let cursor = step.start;
    for (const gloss of step.glosses) {
      assert.equal(gloss.start, cursor);
      assert.ok(gloss.end > cursor);
      assert.match(gloss.text, /^[A-Z-]+$/);
      cursor = gloss.end;
    }
    assert.equal(cursor, step.end);
  }
});
