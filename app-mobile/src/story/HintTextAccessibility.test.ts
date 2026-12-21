import { expect, test } from "vitest";
import { challengeLabel } from "./HintTextAccessibility";
import { buildHintTextTokens } from "./HintTextTokens";

test.each([
  [0, "I blank today"],
  [6, "I eat blank today"],
  [-1, undefined],
] as const)(
  "masks the remaining answer at reveal position %i",
  (unhide, expected) => {
    const tokens = buildHintTextTokens({
      content: { text: "I eat rice today", hintMap: [] },
      hideRangesForChallenge: [{ start: 2, end: 10 }],
      unhide,
      showHints: true,
    });
    expect(challengeLabel(tokens)).toBe(expected);
  },
);

test("a fully hidden line gets a nonempty label so readers cannot fall back to its text", () => {
  const tokens = buildHintTextTokens({
    content: { text: "おはよう", hintMap: [] },
    hideRangesForChallenge: [{ start: 0, end: 4 }],
    showHints: true,
  });
  expect(challengeLabel(tokens)).toBe("blank");
});
