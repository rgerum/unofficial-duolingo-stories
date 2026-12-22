import type { TextStyle } from "react-native";
import type { Token } from "./HintTextTokens";
import { measurementParts, underlineGroupKey } from "./HintTextLayout";

export type NativeSegment = Token & {
  key: string;
  tokenKey: string;
  underlineGroupKey?: string;
  textStyle?: TextStyle;
};

type MeasurementItem = {
  key: string;
  text: string;
  textStyle?: TextStyle;
};

export type NativeTextLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type NativeLineLayout = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  ascender: number;
  descender: number;
  capHeight: number;
  xHeight: number;
};

export type ComputedSegment = {
  key: string;
  start: number;
  x: number;
  y: number;
  width: number;
  height: number;
  ascender: number;
  descender: number;
  text: string;
  hidden: boolean;
  revealed: boolean;
  hint?: Token["hint"];
  tokenKey: string;
  underlineGroupKey?: string;
};

export function getDisplayText(token: Token): string {
  return token.text.replace(/\s+/g, " ");
}

export function buildNativeSegments(tokens: Token[]): NativeSegment[] {
  const segments: NativeSegment[] = [];

  for (const token of tokens) {
    const displayText = getDisplayText(token);
    const parts = measurementParts(displayText);
    for (const part of parts) {
      segments.push({
        ...token,
        text: part,
        key: `${token.start}:${segments.length}`,
        tokenKey: `${token.start}:${token.text}`,
        underlineGroupKey: underlineGroupKey(token),
      });
    }
  }

  return segments;
}

function getMeasurementKey(segment: NativeSegment): string {
  return `${segment.text}:${JSON.stringify(segment.textStyle ?? {})}`;
}

export function buildMeasurementItems(
  measurementSegments: NativeSegment[],
): MeasurementItem[] {
  const itemByKey = new Map<string, MeasurementItem>();

  for (const segment of measurementSegments) {
    const key = getMeasurementKey(segment);
    if (itemByKey.has(key)) continue;
    itemByKey.set(key, {
      key,
      text: segment.text,
      textStyle: segment.textStyle,
    });
  }

  return Array.from(itemByKey.values());
}

export function buildComputedSegments({
  lineLayouts,
  measurementSegments,
  segmentWidths,
  textLayout,
}: {
  lineLayouts: NativeLineLayout[];
  measurementSegments: NativeSegment[];
  segmentWidths: Record<string, number>;
  textLayout: NativeTextLayout;
}): ComputedSegment[] {
  const rects: ComputedSegment[] = [];
  let segmentIndex = 0;

  for (const line of lineLayouts) {
    const first = rects.length;
    let cursor = line.x;
    let lineText = line.text;

    while (lineText.length > 0 && segmentIndex < measurementSegments.length) {
      const segment = measurementSegments[segmentIndex];
      // Revealing part of a token changes its start offset, but the same
      // measured glyph stays mounted and may never emit another layout.
      const width = segmentWidths[getMeasurementKey(segment)];
      if (width === undefined) break;
      if (!lineText.startsWith(segment.text)) break;

      rects.push({
        key: segment.key,
        start: segment.start,
        x: textLayout.x + cursor,
        y: textLayout.y + line.y,
        width,
        height: line.height,
        ascender: line.ascender,
        descender: line.descender,
        text: segment.text,
        hidden: segment.hidden,
        revealed: segment.revealed,
        hint: segment.hint,
        tokenKey: segment.tokenKey,
        underlineGroupKey: segment.underlineGroupKey,
      });

      cursor += width;
      lineText = lineText.slice(segment.text.length);
      segmentIndex += 1;
    }

    // Thai marks are shaped in context. Anchor a fully measured line to
    // its native width so per-cluster rounding doesn't shift later hints.
    // Platforms disagree on whether trailing spaces count toward width.
    const measured = cursor - line.x;
    if (
      !lineText &&
      measured > 0 &&
      line.width > 0 &&
      /[\u0e00-\u0e7f]/u.test(line.text) &&
      !/\s$/u.test(line.text)
    ) {
      const scale = line.width / measured;
      const origin = textLayout.x + line.x;
      for (let i = first; i < rects.length; i++) {
        const rect = rects[i];
        rect.x = origin + (rect.x - origin) * scale;
        rect.width *= scale;
      }
    }
  }

  return rects;
}
