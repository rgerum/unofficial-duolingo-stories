import { describe, expect, test } from "vitest";
import { buildHintTextTokens } from "./HintTextTokens";

const content = {
  text: "alpha beta gamma",
  hintMap: [],
};

describe("buildHintTextTokens", () => {
  test.each([
    [0, "", "私は車の鍵が必要です"],
    [2, "私は", "車の鍵が必要です"],
    [6, "私は車の鍵が", "必要です"],
    [10, "私は車の鍵が必要です", ""],
  ] as const)(
    "reveals each Japanese arrange phrase without spaces (offset %i)",
    (unhide, revealed, hidden) => {
      const tokens = buildHintTextTokens({
        content: { text: "私は車の鍵が必要です。", hintMap: [] },
        hideRangesForChallenge: [{ start: 0, end: 10 }],
        showHints: true,
        unhide,
      });

      const text = (state: "revealed" | "hidden") =>
        tokens
          .filter((token) => token[state])
          .map((token) => token.text)
          .join("");
      expect(text("revealed")).toBe(revealed);
      expect(text("hidden")).toBe(hidden);
      expect(tokens.at(-1)).toMatchObject({
        text: "。",
        hidden: false,
        revealed: false,
      });
    },
  );

  test("does not dim text when no line audio is currently playing", () => {
    const tokens = buildHintTextTokens({
      content,
      audioRange: undefined,
      showHints: true,
    });

    expect(tokens.map((token) => token.dimmed)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  test("dims text only while an audio range is active", () => {
    const tokens = buildHintTextTokens({
      content,
      audioRange: 7,
      showHints: true,
    });

    expect(tokens.map((token) => [token.text, token.dimmed])).toEqual([
      ["alpha", false],
      [" ", false],
      ["beta", false],
      [" ", true],
      ["gamma", true],
    ]);
  });
});
