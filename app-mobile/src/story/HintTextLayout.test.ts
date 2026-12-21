import { describe, expect, test, vi } from "vitest";
import { clusterHintLines, measurementParts } from "./HintTextLayout";
import { buildHintTextTokens } from "./HintTextTokens";

describe("tokenized line layout", () => {
  test.each(["ربما هي في", "މި އަދި އެ", "uno   dos tres"])(
    "keeps hidden spaces attached to wrappable words in %s",
    (text) => {
      const tokens = buildHintTextTokens({
        content: { text: text + " ok!", hintMap: [] },
        showHints: true,
        hideRangesForChallenge: [{ start: 0, end: text.length }],
      });
      const [line] = clusterHintLines(tokens, 7);
      expect(line.map((c) => [c.hiddenSpaceWidth, c.marginWidth])).toEqual([
        [7, 0],
        [7, 0],
        [0, 7],
        [0, 0],
      ]);
      expect(line.at(-1)?.tokens.map((t) => t.text)).toEqual(["ok", "!"]);
    },
  );

  test("revealing a word clears its bridge and preserves explicit breaks", () => {
    const tokens = buildHintTextTokens({
      content: { text: "one two\nthree", hintMap: [] },
      showHints: true,
      hideRangesForChallenge: [{ start: 0, end: 13 }],
      unhide: 4,
    });
    const lines = clusterHintLines(tokens, 6);
    expect(lines.map((line) => line.length)).toEqual([2, 1]);
    expect(lines[0][0]).toMatchObject({ hiddenSpaceWidth: 0, marginWidth: 6 });
  });
});

describe("native measurement", () => {
  test("matches Thai line breaks without separating stacked marks", () => {
    expect(measurementParts("ที่นี่น้ำ")).toEqual(["ที่", "นี่", "น้ำ"]);
  });
  test("keeps Thai marks together on devices without Intl.Segmenter", async () => {
    vi.resetModules();
    const layout = await import("./HintTextLayout");
    vi.stubGlobal("Intl", {});
    try {
      expect(layout.measurementParts("ที่นี่น้ำ")).toEqual(["ที่", "นี่", "น้ำ"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  test("keeps CJK clusters intact and measures Latin words as units", () => {
    expect(measurementParts("か\u3099車")).toEqual(["か\u3099", "車"]);
    expect(measurementParts("hello")).toEqual(["hello"]);
  });
});
