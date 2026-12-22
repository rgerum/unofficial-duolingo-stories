import { expect, test } from "vitest";
import {
  buildComputedSegments,
  buildMeasurementItems,
  buildNativeSegments,
} from "./NativeHintLayout";
import { buildHintTextTokens } from "./HintTextTokens";

test.each([
  ["私は車の鍵が必要です", "私は", "今日"],
  ["ในกระเป๋าเสื้อโค้ต", "ในกระเป๋า", "เก่า"],
])(
  "keeps the remaining blank and following hint using only pre-reveal widths for %s",
  (answer, prefix, suffix) => {
    const text = answer + suffix;
    const segments = (unhide: number) =>
      buildNativeSegments(
        buildHintTextTokens({
          content: {
            text,
            hintMap: [
              {
                rangeFrom: answer.length,
                rangeTo: text.length - 1,
                hintIndex: 0,
              },
            ],
            hints: ["next"],
          },
          showHints: true,
          hideRangesForChallenge: [{ start: 0, end: answer.length }],
          unhide,
        }),
      );
    const initial = segments(0);
    const segmentWidths = Object.fromEntries(
      buildMeasurementItems(initial).map((item) => [item.key, 10]),
    );
    const width = initial.length * 10 - (text.includes("เก่า") ? 2 : 0);
    const layout = (unhide: number) =>
      buildComputedSegments({
        lineLayouts: [
          {
            text,
            x: 5,
            y: 0,
            width,
            height: 32,
            ascender: 22,
            descender: 4,
            capHeight: 16,
            xHeight: 12,
          },
        ],
        measurementSegments: segments(unhide),
        segmentWidths,
        textLayout: { x: 10, y: 0, width, height: 32 },
      });
    for (const unhide of [prefix.length, -1, 0]) {
      const rects = layout(unhide);
      expect(rects.map((r) => r.text).join("")).toBe(text);
      expect(
        rects
          .filter((r) => r.hidden)
          .map((r) => r.text)
          .join(""),
      ).toBe(unhide === -1 ? "" : answer.slice(unhide));
      const last = rects[rects.length - 1];
      expect(last.hint?.translation).toBe("next");
      expect(last.x + last.width).toBeCloseTo(15 + width);
    }
  },
);
