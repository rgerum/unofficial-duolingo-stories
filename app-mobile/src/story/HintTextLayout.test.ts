import { describe, expect, test, vi } from "vitest";
import {
  clusterHintLines,
  hintRuns,
  isHintText,
  measurementParts,
  hintDotCenters,
  underlineGroupKey,
} from "./HintTextLayout";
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

describe("translation hint gaps", () => {
  test("uses symmetric web insets even for a single CJK character", () => {
    expect(hintDotCenters(19, 19)).toEqual([
      expect.closeTo(6.46),
      expect.closeTo(12.54),
    ]);
    const dots = hintDotCenters(57, 19);
    expect(dots).toHaveLength(7);
    expect(dots[0]).toBeCloseTo(7.82);
    expect(dots.at(-1)).toBeCloseTo(57 - 7.82);
    expect(hintDotCenters(6, 19)).toEqual([3]);
  });

  test("preserves one group per translation after reveal and one continuous blank before", () => {
    const groups = (unhide: number) =>
      buildHintTextTokens({
        content: {
          text: "New York市",
          hintMap: [
            { rangeFrom: 0, rangeTo: 7, hintIndex: 0 },
            { rangeFrom: 8, rangeTo: 8, hintIndex: 1 },
          ],
          hints: ["Nueva York", "city"],
        },
        hideRangesForChallenge: [{ start: 0, end: 9 }],
        showHints: true,
        unhide,
      }).map(underlineGroupKey);
    const revealed = groups(-1);
    expect(revealed).toEqual([
      revealed[0],
      revealed[0],
      revealed[0],
      revealed[3],
    ]);
    expect(revealed[0]).not.toBe(revealed[3]);
    expect(new Set(groups(0)).size).toBe(1);
  });
});

test("a partial RTL hint cannot expose its translation and separates the remaining blank", () => {
  const tokens = (unhide: number) =>
    buildHintTextTokens({
      content: {
        text: "ربما هي في.",
        hintMap: [{ rangeFrom: 0, rangeTo: 9, hintIndex: 0 }],
        hints: ["maybe she is in"],
        hints_pronunciation: ["reading"],
      },
      hideRangesForChallenge: [{ start: 0, end: 10 }],
      unhide,
      showHints: true,
    });
  const partial = tokens(5);
  expect(partial.every((token) => !token.hint)).toBe(true);
  const runs = (parts: typeof partial) =>
    hintRuns(clusterHintLines(parts, 7)[0][0].tokens).map((run) => [
      run.map((t) => t.text).join(""),
      run[0].hidden,
    ]);
  expect(runs(partial)).toEqual([
    ["ربما", false],
    [" ", false],
    ["هي في", true],
    [".", false],
  ]);
  expect(runs(tokens(4))).toEqual([
    ["ربما", false],
    [" ", true],
    ["هي في", true],
    [".", false],
  ]);
  expect(runs(tokens(-1))).toEqual([
    ["ربما هي في", false],
    [".", false],
  ]);
  expect(tokens(-1)[0].hint?.pronunciation).toBe("reading");
});

test("spaces and punctuation do not create isolated hint dots", () => {
  for (const text of [" ", ".", "؟", "。", "\u200b"])
    expect(isHintText(text)).toBe(false);
  expect(isHintText("中")).toBe(true);
});
