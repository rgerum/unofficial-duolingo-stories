import type { Token } from "./HintTextTokens";

export function underlineGroupKey(token: Token) {
  if (token.hidden) return token.hiddenGroupKey;
  return (
    token.hintGroupKey ??
    (token.revealed ? `revealed:${token.start}` : undefined)
  );
}

// Match web's .story-hint-underline inset and background-repeat: round.
// Each tile has one centered dot, so both ends get the same clearance.
export function hintDotCenters(width: number, fontSize: number) {
  if (width <= 0) return [];
  const inset = Math.min(fontSize * 0.23, width * 0.18);
  const available = width - 2 * inset;
  const count = Math.max(1, Math.round(available / 7));
  const step = available / count;
  return Array.from(
    { length: count },
    (_, index) => inset + (index + 0.5) * step,
  );
}

let graphemeSegmenter: Intl.Segmenter | undefined;

function getGraphemeSegmenter(): Intl.Segmenter | undefined {
  if (graphemeSegmenter) return graphemeSegmenter;
  if (typeof Intl === "undefined" || !("Segmenter" in Intl)) return undefined;
  graphemeSegmenter = new Intl.Segmenter(undefined, {
    granularity: "grapheme",
  });
  return graphemeSegmenter;
}

function isCombiningCodePoint(codePoint: number): boolean {
  return (
    codePoint === 0x0e31 ||
    (codePoint >= 0x0e33 && codePoint <= 0x0e3a) ||
    (codePoint >= 0x0e47 && codePoint <= 0x0e4e) ||
    (codePoint >= 0x0300 && codePoint <= 0x036f) ||
    (codePoint >= 0x1ab0 && codePoint <= 0x1aff) ||
    (codePoint >= 0x1dc0 && codePoint <= 0x1dff) ||
    (codePoint >= 0x20d0 && codePoint <= 0x20ff) ||
    (codePoint >= 0xfe20 && codePoint <= 0xfe2f) ||
    (codePoint >= 0x3099 && codePoint <= 0x309a) ||
    (codePoint >= 0x0c00 && codePoint <= 0x0c04) ||
    (codePoint >= 0x0c3c && codePoint <= 0x0c56) ||
    (codePoint >= 0x0c62 && codePoint <= 0x0c63)
  );
}

function isVariationSelector(codePoint: number): boolean {
  return (
    (codePoint >= 0xfe00 && codePoint <= 0xfe0f) ||
    (codePoint >= 0xe0100 && codePoint <= 0xe01ef)
  );
}

function isEmojiModifier(codePoint: number): boolean {
  return codePoint >= 0x1f3fb && codePoint <= 0x1f3ff;
}

function isRegionalIndicator(codePoint: number): boolean {
  return codePoint >= 0x1f1e6 && codePoint <= 0x1f1ff;
}

function splitIntoGraphemesFallback(text: string): string[] {
  const codePoints = Array.from(text);
  const graphemes: string[] = [];
  let joinNext = false;
  let regionalIndicatorRun = 0;

  for (const char of codePoints) {
    const codePoint = char.codePointAt(0) ?? 0;
    const lastIndex = graphemes.length - 1;
    const last = lastIndex >= 0 ? graphemes[lastIndex] : undefined;
    const appendToLast =
      last !== undefined &&
      (joinNext ||
        codePoint === 0x200d ||
        isCombiningCodePoint(codePoint) ||
        isVariationSelector(codePoint) ||
        isEmojiModifier(codePoint) ||
        (isRegionalIndicator(codePoint) && regionalIndicatorRun % 2 === 1));

    if (appendToLast) {
      graphemes[lastIndex] = `${last}${char}`;
    } else {
      graphemes.push(char);
    }

    joinNext = codePoint === 0x200d;
    regionalIndicatorRun = isRegionalIndicator(codePoint)
      ? regionalIndicatorRun + 1
      : 0;
  }

  return graphemes;
}

function splitIntoGraphemes(text: string): string[] {
  if (!text) return [];
  if (/^\s+$/.test(text)) return [text];

  const segmenter = getGraphemeSegmenter();
  if (segmenter) {
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }

  return splitIntoGraphemesFallback(text);
}

// A native line can end inside a no-space run. Measure each cluster so the
// overlay can follow those breaks without separating Thai marks from their base.
export function measurementParts(text: string): string[] {
  return /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/u.test(
    text,
  )
    ? splitIntoGraphemes(text)
    : [text];
}

// A wrap unit can include several hints plus punctuation. Draw each hint
// separately and split at the reveal boundary without adding a wrap point.
export function hintRuns(tokens: Token[]): Token[][] {
  const runs: Token[][] = [];
  for (const token of tokens) {
    const run = runs.at(-1);
    if (
      run &&
      token.hintGroupKey &&
      token.hintGroupKey === run[0].hintGroupKey &&
      token.hidden === run[0].hidden
    ) {
      run.push(token);
    } else runs.push([token]);
  }
  // Spaces at a reveal boundary keep their width but carry no decoration.
  return runs.flatMap((run) => {
    if (run.length === 1) return [run];
    let start = 0;
    let end = run.length;
    while (start < end && !run[start].text.trim()) start++;
    while (end > start && !run[end - 1].text.trim()) end--;
    if (start === 0 && end === run.length) return [run];
    return [
      ...run.slice(0, start).map((t) => [t]),
      ...(start < end ? [run.slice(start, end)] : []),
      ...run.slice(end).map((t) => [t]),
    ];
  });
}

export function isHintText(text: string) {
  return !/^[\s\p{P}\u200b-\u200d\ufeff]+$/u.test(text);
}

export type HintCluster = {
  tokens: Token[];
  marginWidth: number;
  hiddenSpaceWidth: number;
};

export function clusterHintLines(
  tokens: Token[],
  collapsedSpaceWidth: number,
): HintCluster[][] {
  // Wrapping happens between flex children. Adjacent word/punctuation tokens
  // are glued into one atom — the browser never breaks between "det" and "?"
  // and neither should we. Whitespace stays on the previous
  // cluster, so a standalone space cannot wrap to the start of the next line.
  const lines: HintCluster[][] = [[]];
  let line = lines[0];
  let afterWhitespace = false;
  const appendTrailingSpace = (token: Token) => {
    const last = line.at(-1);
    if (!last) return;

    if (token.hidden) last.hiddenSpaceWidth += collapsedSpaceWidth;
    else last.marginWidth += collapsedSpaceWidth;
    afterWhitespace = true;
  };

  for (const token of tokens) {
    if (token.text.includes("\n")) {
      line = [];
      lines.push(line);
      afterWhitespace = false;
      continue;
    }
    if (/^\s+$/.test(token.text) && !token.hintGroupKey) {
      appendTrailingSpace(token);
      continue;
    }
    const last = line.at(-1);
    if (last && !afterWhitespace) {
      last.tokens.push(token);
    } else line.push({ tokens: [token], marginWidth: 0, hiddenSpaceWidth: 0 });
    afterWhitespace = false;
  }

  return lines;
}
