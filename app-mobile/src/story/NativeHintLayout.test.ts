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

test.each([
  [58, 80, false, 9],
  [58, 80, true, 9],
  [54, 54, true, 10],
  [54, 54, false, 7],
  [48, 48, true, 9],
] as const)(
  "keeps the audio prefix fixed for Thai width %i in a %i container (clips spaces: %s)",
  (width, containerWidth, clipsTrailingSpaces, advance) => {
    const text = "A กข ";
    const measurementSegments = buildNativeSegments(
      buildHintTextTokens({ content: { text, hintMap: [] }, showHints: true }),
    );
    measurementSegments[0].start = -2;
    measurementSegments[1].start = -1;
    const segmentWidths = Object.fromEntries(
      buildMeasurementItems(measurementSegments).map((item) => [
        item.key,
        item.text === "A" ? 20 : 10,
      ]),
    );
    const rects = buildComputedSegments({
      clipsTrailingSpaces,
      lineLayouts: [
        {
          text,
          x: 0,
          y: 0,
          width,
          height: 32,
          ascender: 22,
          descender: 4,
          capHeight: 16,
          xHeight: 12,
        },
      ],
      measurementSegments,
      segmentWidths,
      textLayout: { x: 15, y: 0, width: containerWidth, height: 32 },
    });
    expect(rects.map((r) => [r.x, r.width])).toEqual([
      [15, 20],
      [35, 10],
      [45, advance],
      [45 + advance, advance],
      [45 + 2 * advance, 10],
    ]);
  },
);
