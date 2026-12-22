import React from "react";
import {
  type GestureResponderEvent,
  Platform,
  Pressable,
  StyleSheet,
  type StyleProp,
  type TextStyle,
  type ViewInstance,
  View,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, Line, Rect, Text as SvgText } from "react-native-svg";
import { Text } from "../components/Text";
import { type ThemeColors, useTheme } from "../theme";
import {
  PLAY_AUDIO_ICON_FONT_FAMILY,
  PLAY_AUDIO_ICON_GLYPH,
  PLAY_AUDIO_ICON_SIZE,
} from "./elements/PlayAudioButton";
import { HintLookupContext, HintPopupContext } from "./HintPopup";
import { findHintAtPoint, type HintFragment } from "./HintHitTargets";
import { challengeLabel } from "./HintTextAccessibility";
import {
  clusterHintLines,
  hintRuns,
  isHintText,
  hintDotCenters,
  type HintCluster,
} from "./HintTextLayout";
import {
  type NativeSegment,
  type NativeTextLayout,
  type NativeLineLayout,
  type ComputedSegment,
  buildNativeSegments,
  buildComputedSegments,
  buildMeasurementItems,
  getDisplayText,
} from "./NativeHintLayout";
import { buildHintTextTokens, type Token } from "./HintTextTokens";
import type { ContentWithHints, HideRange } from "./types";

// Draw hint dots behind the glyphs. Challenge masks and solid blanks stay
// above native text so even platforms that ignore span opacity hide answers.
const MIN_HINT_LINE_HEIGHT_RATIO = 1.65;
const TOKEN_UNDERLINE_HEIGHT = 4;
const WRAPPED_LINE_GAP = 3;
const BLANK_EDGE_INSET = 2;
const UNDERLINE_DOT_RADIUS = 1.2;
const INLINE_AUDIO_SPACE = "\u2002";
const UNDERLINE_BOTTOM_INSET = 2;

type HintTextRenderMode = "auto" | "native" | "tokenized";

type TokenFragment = { x1: number; x2: number; y: number; height: number };

type HiddenCover = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type UnderlineSegment = {
  key: string;
  x1: number;
  x2: number;
  y: number;
  color: string;
  dotted: boolean;
  underlineGroupKey?: string;
  debugX: number;
  debugY: number;
  debugWidth: number;
  debugHeight: number;
};

type DebugRect = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  groupLabel?: string;
  stroke: string;
  fill: string;
};

type DebugBaseline = {
  key: string;
  x1: number;
  x2: number;
  baselineY: number;
  underlineY: number;
  baselineLabel: string;
  underlineLabel: string;
};

export function shouldUseNativeTextLayout(lang?: string, rtl = false): boolean {
  return Boolean(lang) && !rtl;
}

function getDebugColor(key?: string): { stroke: string; fill: string } {
  if (!key) {
    return {
      stroke: "#00e5ff",
      fill: "rgba(0,229,255,0.16)",
    };
  }

  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }

  const hue = hash % 360;
  return {
    stroke: `hsl(${hue} 100% 42%)`,
    fill: `hsla(${hue} 100% 55% / 0.28)`,
  };
}

function buildTokenFragments(computedSegments: ComputedSegment[]) {
  const fragments = new Map<string, TokenFragment[]>();

  for (const segment of computedSegments) {
    if (segment.start < 0) continue;

    const list = fragments.get(segment.tokenKey) ?? [];
    const last = list[list.length - 1];
    const x1 = segment.x;
    const x2 = segment.x + segment.width;

    if (
      last &&
      Math.abs(last.y - segment.y) <= 2 &&
      Math.abs(last.x2 - x1) <= 2
    ) {
      last.x2 = x2;
      last.height = Math.max(last.height, segment.height);
    } else {
      list.push({
        x1,
        x2,
        y: segment.y,
        height: segment.height,
      });
    }

    fragments.set(segment.tokenKey, list);
  }

  return fragments;
}

function buildHiddenCovers(computedSegments: ComputedSegment[]): HiddenCover[] {
  const covers: HiddenCover[] = [];
  for (const segment of computedSegments) {
    if (!segment.hidden) continue;
    // iOS respects transparent text. A measured rectangle can obscure
    // punctuation kerned into the preceding glyph's advance. Keep a cover
    // for color emoji, which may ignore the foreground color.
    if (
      Platform.OS === "ios" &&
      !/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(
        segment.text,
      )
    )
      continue;
    const last = covers[covers.length - 1];
    const x = segment.x - 1;
    const width = segment.width + 2;
    if (
      last &&
      Math.abs(last.y - segment.y) <= 2 &&
      Math.abs(last.x + last.width - x) <= 2
    ) {
      last.width = x + width - last.x;
      last.height = Math.max(last.height, segment.height);
      continue;
    }
    covers.push({
      key: `hidden:${segment.key}`,
      x,
      y: segment.y,
      width,
      height: segment.height,
    });
  }

  return covers;
}

function getBaselineY(segment: ComputedSegment) {
  return segment.y + segment.ascender;
}

function getUnderlineY(segment: ComputedSegment) {
  return segment.y + segment.height - UNDERLINE_BOTTOM_INSET;
}

function buildUnderlineSegments({
  computedSegments,
  colors,
}: {
  computedSegments: ComputedSegment[];
  colors: ThemeColors;
}): UnderlineSegment[] {
  const segmentsToDraw: UnderlineSegment[] = [];
  const hiddenGroupSpans = new Map<string, UnderlineSegment>();
  for (const segment of computedSegments) {
    const interactive = Boolean(segment.hint) && !segment.hidden;
    const underline = segment.hidden
      ? colors.hiddenUnderline
      : segment.revealed || interactive
        ? colors.border
        : undefined;
    if (!underline) continue;

    if (segment.hidden && segment.underlineGroupKey) {
      const y = getUnderlineY(segment);
      const lineKey = `${segment.underlineGroupKey}:${Math.round(y)}`;
      const existing = hiddenGroupSpans.get(lineKey);
      if (existing) {
        const right = Math.max(existing.x2, segment.x + segment.width);
        existing.x1 = Math.min(existing.x1, segment.x);
        existing.x2 = right;
        existing.debugX = Math.min(existing.debugX, segment.x);
        existing.debugWidth = right - existing.debugX;
        existing.debugHeight = Math.max(existing.debugHeight, segment.height);
      } else {
        hiddenGroupSpans.set(lineKey, {
          key: lineKey,
          x1: segment.x,
          x2: segment.x + segment.width,
          y,
          color: underline,
          dotted: false,
          underlineGroupKey: segment.underlineGroupKey,
          debugX: segment.x,
          debugY: segment.y,
          debugWidth: segment.width,
          debugHeight: segment.height,
        });
      }
      continue;
    }

    // Merging same-group fragments below bridges internal spaces only.
    if (!isHintText(segment.text)) continue;
    segmentsToDraw.push({
      key: segment.key,
      x1: segment.x,
      x2: segment.x + segment.width,
      y: getUnderlineY(segment),
      color: underline,
      dotted: !segment.hidden,
      underlineGroupKey: segment.underlineGroupKey,
      debugX: segment.x,
      debugY: segment.y,
      debugWidth: segment.width,
      debugHeight: segment.height,
    });
  }
  for (const segment of hiddenGroupSpans.values()) {
    segmentsToDraw.push({
      ...segment,
      x1: segment.x1 + BLANK_EDGE_INSET,
      x2: segment.x2 - BLANK_EDGE_INSET,
    });
  }

  segmentsToDraw.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 2) return a.y - b.y;
    return a.x1 - b.x1;
  });

  const merged: UnderlineSegment[] = [];
  for (const segment of segmentsToDraw) {
    const last = merged[merged.length - 1];
    const sameGroupOnSameLine =
      last &&
      Math.abs(last.y - segment.y) <= 2 &&
      last.color === segment.color &&
      last.dotted === segment.dotted &&
      last.underlineGroupKey !== undefined &&
      last.underlineGroupKey === segment.underlineGroupKey;
    if (
      sameGroupOnSameLine ||
      (last &&
        Math.abs(last.y - segment.y) <= 2 &&
        Math.abs(last.x2 - segment.x1) <= 4 &&
        last.color === segment.color &&
        last.dotted === segment.dotted &&
        last.underlineGroupKey === segment.underlineGroupKey)
    ) {
      last.x2 = segment.x2;
      last.debugWidth = segment.debugX + segment.debugWidth - last.debugX;
      last.debugHeight = Math.max(last.debugHeight, segment.debugHeight);
      continue;
    }
    merged.push(segment);
  }

  return merged;
}

function buildDebugRects(
  computedSegments: ComputedSegment[],
  enabled: boolean,
): DebugRect[] {
  if (!enabled) return [];

  const groupLabels = new Map<string, string>();
  let nextGroup = 1;

  return computedSegments.map((segment) => {
    const groupKey = segment.underlineGroupKey;
    if (groupKey && !groupLabels.has(groupKey)) {
      groupLabels.set(groupKey, `g${nextGroup}`);
      nextGroup += 1;
    }

    return {
      key: segment.key,
      x: segment.x,
      y: segment.y,
      width: segment.width,
      height: segment.height,
      text: /^\s+$/.test(segment.text) ? "sp" : segment.text,
      groupLabel: groupKey ? groupLabels.get(groupKey) : undefined,
      ...getDebugColor(groupKey),
    };
  });
}

function buildDebugBaselines(
  computedSegments: ComputedSegment[],
  enabled: boolean,
): DebugBaseline[] {
  if (!enabled) return [];

  const baselines = new Map<string, DebugBaseline>();
  for (const segment of computedSegments) {
    const y = getBaselineY(segment);
    const key = `baseline:${Math.round(y)}`;
    const existing = baselines.get(key);
    if (existing) {
      existing.x1 = Math.min(existing.x1, segment.x - 12);
      existing.x2 = Math.max(existing.x2, segment.x + segment.width + 12);
      continue;
    }
    baselines.set(key, {
      key,
      x1: segment.x - 12,
      x2: segment.x + segment.width + 12,
      baselineY: y,
      underlineY: getUnderlineY(segment),
      baselineLabel: `BASELINE ${Math.round(y)}`,
      underlineLabel: `UNDERLINE ${Math.round(getUnderlineY(segment))}`,
    });
  }

  return Array.from(baselines.values());
}

function HintDots({
  x1,
  x2,
  y,
  color,
  fontSize = 19,
}: {
  x1: number;
  x2: number;
  y: number;
  color: string;
  fontSize?: number;
}) {
  return hintDotCenters(x2 - x1, fontSize).map((center, index) => (
    <Circle
      key={index}
      cx={x1 + center}
      cy={y}
      r={UNDERLINE_DOT_RADIUS}
      fill={color}
    />
  ));
}

function TokenUnderline({
  color,
  hidden,
  fontSize,
}: {
  color: string;
  hidden: boolean;
  fontSize?: number;
}) {
  const [width, setWidth] = React.useState(0);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: TOKEN_UNDERLINE_HEIGHT,
      }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {hidden ? (
        <View style={{ marginTop: 2, height: 2, backgroundColor: color }} />
      ) : (
        width > 0 && (
          <Svg style={StyleSheet.absoluteFill}>
            <HintDots
              x1={0}
              x2={width}
              fontSize={fontSize}
              y={TOKEN_UNDERLINE_HEIGHT / 2}
              color={color}
            />
          </Svg>
        )
      )}
    </View>
  );
}

function HintTokenBox({
  skipBlank,
  underlinePadding,
  token,
  displayText,
  textStyle,
  hiddenTextStyle,
  underline,
  spaceWidth,
  popup,
  onLookup,
}: {
  token: Token;
  displayText: string;
  textStyle: TextStyle;
  hiddenTextStyle?: { opacity: number };
  underline?: string;
  spaceWidth?: number;
  skipBlank: boolean;
  underlinePadding: number;
  popup: React.ContextType<typeof HintPopupContext>;
  onLookup: () => void;
}) {
  const tokenLayoutRef = React.useRef({ width: 0, height: 0 });
  const interactive = Boolean(token.hint) && !token.hidden;

  return (
    <View
      onLayout={(event) => {
        tokenLayoutRef.current = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        };
      }}
      style={{ marginBottom: 2 }}
    >
      <Pressable
        style={{ paddingBottom: underlinePadding }}
        accessibilityLabel={token.hidden ? "blank" : undefined}
        aria-hidden={skipBlank}
        disabled={!interactive}
        onPress={(event) => {
          if (!token.hint) return;
          const hint = token.hint;
          onLookup();
          const { locationX, locationY, pageX, pageY } = event.nativeEvent;
          const { width, height } = tokenLayoutRef.current;
          const calculatedX = width > 0 ? pageX - locationX + width / 2 : pageX;
          const calculatedY = height > 0 ? pageY - locationY : pageY;
          popup.show({
            translation: hint.translation,
            pronunciation: hint.pronunciation,
            x: calculatedX,
            y: calculatedY,
          });
        }}
      >
        {underline && (
          <TokenUnderline
            fontSize={textStyle.fontSize}
            color={underline}
            hidden={token.hidden}
          />
        )}
        <Text
          aria-hidden={token.hidden}
          style={[
            textStyle,
            { lineHeight: undefined },
            spaceWidth !== undefined && { width: spaceWidth },
            hiddenTextStyle,
          ]}
        >
          {displayText}
        </Text>
      </Pressable>
    </View>
  );
}

function HintPhraseBox({
  skipBlank,
  underlinePadding,
  tokens,
  textStyle,
  rtl,
  collapsedSpaceWidth,
  colors,
  popup,
  onLookup,
}: {
  tokens: Token[];
  textStyle: TextStyle;
  rtl: boolean;
  collapsedSpaceWidth: number;
  colors: ThemeColors;
  skipBlank: boolean;
  underlinePadding: number;
  popup: React.ContextType<typeof HintPopupContext>;
  onLookup: () => void;
}) {
  const phraseLayoutRef = React.useRef({ width: 0, height: 0 });
  const hint = tokens.find((token) => token.hint)?.hint;
  const label = challengeLabel(tokens);
  const interactive = Boolean(hint) && !label;
  const underline = label
    ? colors.hiddenUnderline
    : tokens.some(
          (token) => (token.revealed || token.hint) && isHintText(token.text),
        )
      ? colors.border
      : undefined;

  return (
    <View
      onLayout={(event) => {
        phraseLayoutRef.current = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        };
      }}
      style={{ marginBottom: 2 }}
    >
      <Pressable
        style={{ paddingBottom: underlinePadding }}
        accessibilityLabel={label}
        aria-hidden={skipBlank}
        disabled={!interactive}
        onPress={(event) => {
          if (!hint) return;
          onLookup();
          const { locationX, locationY, pageX, pageY } = event.nativeEvent;
          const { width, height } = phraseLayoutRef.current;
          const calculatedX = width > 0 ? pageX - locationX + width / 2 : pageX;
          const calculatedY = height > 0 ? pageY - locationY : pageY;
          popup.show({
            translation: hint.translation,
            pronunciation: hint.pronunciation,
            x: calculatedX,
            y: calculatedY,
          });
        }}
      >
        {underline && (
          <TokenUnderline
            fontSize={textStyle.fontSize}
            color={underline}
            hidden={!!label}
          />
        )}
        <View
          aria-hidden={!!label}
          style={{
            flexDirection: rtl ? "row-reverse" : "row",
            alignItems: "flex-end",
          }}
        >
          {tokens.map((token, index) => {
            const displayText = getDisplayText(token);
            const isWhitespace = /^\s+$/.test(token.text);
            const color = token.hidden
              ? colors.background
              : token.dimmed
                ? colors.disabled
                : (textStyle.color ?? colors.text);
            return (
              <Text
                key={index}
                style={[
                  textStyle,
                  { color, lineHeight: undefined },
                  isWhitespace && {
                    width: displayText.length * collapsedSpaceWidth,
                  },
                  token.hidden && { opacity: 0 },
                ]}
              >
                {displayText}
              </Text>
            );
          })}
        </View>
      </Pressable>
    </View>
  );
}

function NativeHintOverlay({
  hiddenCovers,
  debugRects,
  debugBaselines,
  underlineSegments,
  colors,
  drawCovers = true,
  drawRangeDebug = false,
}: {
  hiddenCovers: HiddenCover[];
  debugRects: DebugRect[];
  debugBaselines?: DebugBaseline[];
  underlineSegments: UnderlineSegment[];
  colors: ThemeColors;
  drawCovers?: boolean;
  drawRangeDebug?: boolean;
}) {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
      {drawCovers &&
        hiddenCovers.map((cover) => (
          <Rect
            key={cover.key}
            x={cover.x}
            y={cover.y}
            width={cover.width}
            height={cover.height}
            fill={colors.background}
          />
        ))}
      {drawRangeDebug &&
        underlineSegments.map((segment) => (
          <Rect
            key={`range-debug:${segment.key}`}
            x={segment.debugX}
            y={segment.debugY}
            width={segment.debugWidth}
            height={segment.debugHeight}
            stroke="#ff00d4"
            strokeWidth={3}
            strokeDasharray="5 4"
            fill="rgba(255,0,212,0.08)"
          />
        ))}
      {drawCovers &&
        debugRects.map((segment) => (
          <React.Fragment key={`debug:${segment.key}`}>
            <Rect
              x={segment.x}
              y={segment.y}
              width={segment.width}
              height={segment.height}
              stroke={segment.stroke}
              strokeWidth={1}
              fill={segment.fill}
            />
            <SvgText
              x={segment.x}
              y={segment.y - 2}
              fontSize="10"
              fill={segment.stroke}
            >
              {segment.groupLabel ?? "none"}
            </SvgText>
            <SvgText
              x={segment.x + 1}
              y={segment.y + segment.height - 10}
              fontSize="8"
              fill={segment.stroke}
            >
              {segment.text}
            </SvgText>
          </React.Fragment>
        ))}
      {drawCovers &&
        debugBaselines?.map((baseline) => (
          <React.Fragment key={baseline.key}>
            <Line
              x1={baseline.x1}
              x2={baseline.x2}
              y1={baseline.baselineY}
              y2={baseline.baselineY}
              stroke="#111111"
              strokeWidth={5}
            />
            <Line
              x1={baseline.x1}
              x2={baseline.x2}
              y1={baseline.baselineY}
              y2={baseline.baselineY}
              stroke="#ffff00"
              strokeWidth={2}
            />
            <Line
              x1={baseline.x1}
              x2={baseline.x2}
              y1={baseline.underlineY}
              y2={baseline.underlineY}
              stroke="#111111"
              strokeWidth={5}
              strokeDasharray="8 5"
            />
            <Line
              x1={baseline.x1}
              x2={baseline.x2}
              y1={baseline.underlineY}
              y2={baseline.underlineY}
              stroke="#ff00d4"
              strokeWidth={2}
              strokeDasharray="8 5"
            />
            <Line
              x1={baseline.x1}
              x2={baseline.x1}
              y1={baseline.baselineY - 8}
              y2={baseline.underlineY + 8}
              stroke="#111111"
              strokeWidth={5}
            />
            <Line
              x1={baseline.x2}
              x2={baseline.x2}
              y1={baseline.baselineY - 8}
              y2={baseline.underlineY + 8}
              stroke="#111111"
              strokeWidth={5}
            />
            <Line
              x1={baseline.x1}
              x2={baseline.x1}
              y1={baseline.baselineY - 8}
              y2={baseline.underlineY + 8}
              stroke="#ffff00"
              strokeWidth={2}
            />
            <Line
              x1={baseline.x2}
              x2={baseline.x2}
              y1={baseline.baselineY - 8}
              y2={baseline.underlineY + 8}
              stroke="#ffff00"
              strokeWidth={2}
            />
            <Rect
              x={baseline.x1}
              y={baseline.baselineY - 27}
              width={108}
              height={17}
              fill="#111111"
            />
            <SvgText
              x={baseline.x1 + 4}
              y={baseline.baselineY - 14}
              fontSize="11"
              fill="#ffff00"
            >
              {baseline.baselineLabel}
            </SvgText>
            <Rect
              x={baseline.x1}
              y={baseline.underlineY + 8}
              width={118}
              height={17}
              fill="#111111"
            />
            <SvgText
              x={baseline.x1 + 4}
              y={baseline.underlineY + 21}
              fontSize="11"
              fill="#ff00d4"
            >
              {baseline.underlineLabel}
            </SvgText>
          </React.Fragment>
        ))}
      {underlineSegments.map((segment) =>
        segment.dotted ? null : (
          <Line
            key={segment.key}
            x1={segment.x1}
            x2={segment.x2}
            y1={segment.y}
            y2={segment.y}
            stroke={segment.color}
            strokeWidth={2}
          />
        ),
      )}
    </Svg>
  );
}

function NativeHintText({
  tokens,
  flatStyle,
  containerStyle,
  inlineAudio,
  rtl,
  centered,
  fillLineWidth,
  debugNativeLayout,
}: {
  tokens: Token[];
  flatStyle: TextStyle;
  containerStyle?: ViewStyle;
  inlineAudio?: { onPress: () => void; color: string };
  rtl: boolean;
  centered: boolean;
  fillLineWidth: boolean;
  debugNativeLayout: boolean;
}) {
  const { colors } = useTheme();
  const popup = React.useContext(HintPopupContext);
  const onHintLookup = React.useContext(HintLookupContext);
  const containerRef = React.useRef<ViewInstance>(null);
  const lineHeight = Math.max(
    flatStyle.lineHeight ?? 0,
    Math.ceil((flatStyle.fontSize ?? 19) * MIN_HINT_LINE_HEIGHT_RATIO),
  );
  const label = challengeLabel(tokens);
  const playAudio = label ? inlineAudio?.onPress : undefined;
  const measurementSegments = React.useMemo(() => {
    const segments = buildNativeSegments(tokens);
    if (!inlineAudio) return segments;

    const prefix: NativeSegment[] = [
      {
        key: "audio:glyph",
        text: PLAY_AUDIO_ICON_GLYPH,
        start: -2,
        hidden: false,
        revealed: false,
        dimmed: false,
        tokenKey: "audio:glyph",
        textStyle: {
          fontFamily: PLAY_AUDIO_ICON_FONT_FAMILY,
          fontSize: PLAY_AUDIO_ICON_SIZE,
          color: inlineAudio.color,
        },
      },
      {
        key: "audio:space",
        text: INLINE_AUDIO_SPACE,
        start: -1,
        hidden: false,
        revealed: false,
        dimmed: false,
        tokenKey: "audio:space",
      },
    ];

    return prefix.concat(segments);
  }, [inlineAudio, tokens]);
  const [textLayout, setTextLayout] = React.useState<NativeTextLayout>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const [lineLayouts, setLineLayouts] = React.useState<NativeLineLayout[]>([]);
  const [segmentWidths, setSegmentWidths] = React.useState<
    Record<string, number>
  >({});
  const measurementItems = React.useMemo(
    () => buildMeasurementItems(measurementSegments),
    [measurementSegments],
  );

  const computedSegments = React.useMemo(
    () =>
      buildComputedSegments({
        clipsTrailingSpaces: Platform.OS === "ios",
        lineLayouts,
        measurementSegments,
        segmentWidths,
        textLayout,
      }),
    [lineLayouts, measurementSegments, segmentWidths, textLayout],
  );
  const tokenFragments = React.useMemo(
    () => buildTokenFragments(computedSegments),
    [computedSegments],
  );

  const hiddenCovers = React.useMemo(
    () => buildHiddenCovers(computedSegments),
    [computedSegments],
  );

  const hintTokens = React.useMemo(
    () =>
      new Map<string, Token>(
        tokens
          .filter((token) => token.hint && !token.hidden)
          .map((token) => [`${token.start}:${token.text}`, token] as const),
      ),
    [tokens],
  );
  const hintFragments = React.useMemo(
    () =>
      Array.from(tokenFragments.entries()).flatMap(([tokenKey, fragments]) =>
        hintTokens.has(tokenKey)
          ? fragments.map<HintFragment>((fragment) => ({
              tokenKey,
              ...fragment,
            }))
          : [],
      ),
    [hintTokens, tokenFragments],
  );

  const handleTextPress = React.useCallback(
    (event: GestureResponderEvent) => {
      if (!containerRef.current?.measureInWindow) return;
      const { pageX, pageY } = event.nativeEvent;

      containerRef.current.measureInWindow((pageLeft, pageTop) => {
        const fragment = findHintAtPoint(
          hintFragments,
          pageX - pageLeft,
          pageY - pageTop,
        );
        const token = fragment ? hintTokens.get(fragment.tokenKey) : undefined;
        if (!fragment || !token?.hint) return;

        onHintLookup();
        popup.show({
          translation: token.hint.translation,
          pronunciation: token.hint.pronunciation,
          x: pageLeft + (fragment.x1 + fragment.x2) / 2,
          y: pageTop + fragment.y,
        });
      });
    },
    [hintFragments, hintTokens, onHintLookup, popup],
  );

  const underlineSegments = React.useMemo(
    () => buildUnderlineSegments({ computedSegments, colors }),
    [colors, computedSegments],
  );

  const debugRects = React.useMemo(
    () => buildDebugRects(computedSegments, debugNativeLayout),
    [computedSegments, debugNativeLayout],
  );

  const debugBaselines = React.useMemo(
    () => buildDebugBaselines(computedSegments, debugNativeLayout),
    [computedSegments, debugNativeLayout],
  );

  return (
    <View
      ref={containerRef}
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityRole={playAudio ? "button" : undefined}
      accessibilityHint={playAudio ? "Play audio" : undefined}
      onAccessibilityTap={playAudio}
      accessibilityActions={
        playAudio && Platform.OS === "android"
          ? [{ name: "activate" }]
          : undefined
      }
      onAccessibilityAction={
        playAudio
          ? (event) => {
              if (event.nativeEvent.actionName === "activate") playAudio();
            }
          : undefined
      }
      style={[
        {
          minWidth: 0,
          alignSelf: fillLineWidth ? "stretch" : "flex-start",
          width: fillLineWidth ? "100%" : undefined,
        },
        containerStyle,
      ]}
    >
      {underlineSegments.some((segment) => segment.dotted) && (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
          {underlineSegments.map((segment) =>
            segment.dotted ? (
              <HintDots
                fontSize={flatStyle.fontSize}
                key={segment.key}
                x1={segment.x1}
                x2={segment.x2}
                y={segment.y}
                color={segment.color}
              />
            ) : null,
          )}
        </Svg>
      )}
      {/* Native text flattens its spans, so expose only the masked label above. */}
      <Text
        aria-hidden={!!label}
        onPress={hintFragments.length > 0 ? handleTextPress : undefined}
        suppressHighlighting
        onLayout={(event) => {
          setTextLayout(event.nativeEvent.layout);
        }}
        onTextLayout={(event) => {
          setLineLayouts(
            event.nativeEvent.lines.map((line) => ({
              text: line.text,
              x: line.x,
              y: line.y,
              width: line.width,
              height: line.height,
              ascender: line.ascender,
              descender: line.descender,
              capHeight: line.capHeight,
              xHeight: line.xHeight,
            })),
          );
        }}
        style={[
          flatStyle,
          {
            minWidth: 0,
            lineHeight,
            writingDirection: rtl ? "rtl" : "ltr",
            textAlign: centered ? "center" : "auto",
            alignSelf: fillLineWidth ? "stretch" : "flex-start",
          },
        ]}
      >
        {inlineAudio && (
          <Text
            suppressHighlighting
            onPress={(event) => {
              event.stopPropagation();
              inlineAudio.onPress();
            }}
            style={{
              fontFamily: PLAY_AUDIO_ICON_FONT_FAMILY,
              fontSize: PLAY_AUDIO_ICON_SIZE,
              color: inlineAudio.color,
            }}
          >
            {PLAY_AUDIO_ICON_GLYPH}
          </Text>
        )}
        {inlineAudio && <Text>{INLINE_AUDIO_SPACE}</Text>}
        {tokens.map((token) => {
          const color = token.hidden
            ? // Android can ignore transparent nested spans. Mask immediately,
              // even before the measured overlay is ready.
              Platform.OS === "ios"
              ? "transparent"
              : colors.background
            : token.dimmed
              ? colors.disabled
              : (flatStyle.color ?? colors.text);
          const tokenKey = `${token.start}:${token.text}`;

          return (
            <Text
              key={`display:${tokenKey}`}
              style={[
                flatStyle,
                {
                  color,
                  lineHeight,
                  opacity: token.hidden ? 0 : 1,
                },
              ]}
            >
              {getDisplayText(token)}
            </Text>
          );
        })}
      </Text>
      {(debugNativeLayout ||
        hiddenCovers.length > 0 ||
        underlineSegments.some((segment) => !segment.dotted)) && (
        <NativeHintOverlay
          hiddenCovers={hiddenCovers}
          debugRects={debugRects}
          debugBaselines={debugBaselines}
          underlineSegments={underlineSegments}
          colors={colors}
          drawRangeDebug={debugNativeLayout}
        />
      )}
      <View
        aria-hidden
        pointerEvents="none"
        style={{
          position: "absolute",
          opacity: 0,
          left: -10000,
          top: 0,
          flexDirection: "row",
          flexWrap: "nowrap",
        }}
      >
        {measurementItems.map((item) => (
          <Text
            key={`measure:${item.key}`}
            onLayout={(event) => {
              const width = event.nativeEvent.layout.width;
              setSegmentWidths((current) =>
                current[item.key] === width
                  ? current
                  : { ...current, [item.key]: width },
              );
            }}
            style={[flatStyle, { lineHeight: undefined }, item.textStyle]}
          >
            {item.text}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function HintText({
  content,
  audioRange,
  hideRangesForChallenge,
  unhide,
  showHints = true,
  style,
  containerStyle,
  leadingElement,
  inlineAudio,
  lang,
  rtl = false,
  centered = false,
  fillLineWidth = false,
  renderMode = "auto",
  debugNativeLayout = false,
}: {
  content: ContentWithHints;
  /** Highest spoken character index during playback (99999 = idle). */
  audioRange?: number;
  hideRangesForChallenge?: HideRange[];
  /** Progressive reveal for arrange/continuation (-1 reveals everything). */
  unhide?: number;
  showHints?: boolean;
  style?: StyleProp<TextStyle>;
  containerStyle?: ViewStyle;
  leadingElement?: React.ReactNode;
  inlineAudio?: { onPress: () => void; color: string };
  lang?: string;
  rtl?: boolean;
  centered?: boolean;
  fillLineWidth?: boolean;
  renderMode?: HintTextRenderMode;
  debugNativeLayout?: boolean;
}) {
  const { colors } = useTheme();
  const popup = React.useContext(HintPopupContext);
  const onHintLookup = React.useContext(HintLookupContext);

  if (!content) return null;

  const flatStyle = StyleSheet.flatten(style) ?? {};
  const tokens = buildHintTextTokens({
    content,
    audioRange,
    hideRangesForChallenge,
    showHints,
    unhide,
  });
  const resolvedRenderMode =
    renderMode === "auto"
      ? shouldUseNativeTextLayout(lang, rtl)
        ? "native"
        : "tokenized"
      : renderMode;

  if (resolvedRenderMode === "native") {
    return (
      <NativeHintText
        tokens={tokens}
        flatStyle={flatStyle}
        containerStyle={containerStyle}
        inlineAudio={inlineAudio}
        rtl={rtl}
        centered={centered}
        fillLineWidth={fillLineWidth}
        debugNativeLayout={debugNativeLayout}
      />
    );
  }

  // Android's Arabic font already leaves room below the glyphs. Keep the
  // underline box anchored to the row so dots and space bridges stay aligned.
  const underlinePadding =
    Platform.OS === "android" && rtl && /\p{Script=Arabic}/u.test(content.text)
      ? 1
      : TOKEN_UNDERLINE_HEIGHT;

  // A single masked phrase may span several pressables or wrapped rows.
  // Announce just the first visible blank and keep neighboring hints usable.
  const firstBlank = tokens.find((token) => token.hidden && token.text.trim());
  const renderBox = (token: Token, key: React.Key) => {
    // Story texts contain runs of spaces (HTML collapses them, RN
    // doesn't) — collapse for display only; hint indices stay intact.
    const displayText = getDisplayText(token);
    const isWhitespace = /^\s+$/.test(token.text);

    const interactive = Boolean(token.hint) && !token.hidden;
    const underline = isWhitespace
      ? undefined
      : token.hidden
        ? colors.hiddenUnderline
        : (token.revealed || interactive) && isHintText(token.text)
          ? colors.border
          : undefined;
    const color = token.hidden
      ? colors.background
      : token.dimmed
        ? colors.disabled
        : (flatStyle.color ?? colors.text);
    const hiddenTextStyle = token.hidden ? { opacity: 0 } : undefined;

    return (
      <HintTokenBox
        key={key}
        token={token}
        underlinePadding={underlinePadding}
        skipBlank={token.hidden && token !== firstBlank}
        displayText={displayText}
        textStyle={{ ...flatStyle, color }}
        hiddenTextStyle={hiddenTextStyle}
        underline={underline}
        spaceWidth={
          isWhitespace ? displayText.length * collapsedSpaceWidth : undefined
        }
        popup={popup}
        onLookup={onHintLookup}
      />
    );
  };

  const fontSize =
    typeof flatStyle.fontSize === "number" ? flatStyle.fontSize : 19;
  const collapsedSpaceWidth = Math.ceil(fontSize * 0.35);

  const atomLines = clusterHintLines(tokens, collapsedSpaceWidth);

  const renderAtom = (atom: HintCluster, key: React.Key) => {
    return (
      <View
        key={key}
        style={{
          flexDirection: rtl ? "row-reverse" : "row",
          alignItems: "flex-end",
          ...(rtl
            ? { marginLeft: atom.marginWidth }
            : { marginRight: atom.marginWidth }),
        }}
      >
        {hintRuns(atom.tokens).map((run, index) =>
          run.length > 1 ? (
            <HintPhraseBox
              key={index}
              tokens={run}
              underlinePadding={underlinePadding}
              skipBlank={
                run[0].hidden && (!firstBlank || !run.includes(firstBlank))
              }
              textStyle={flatStyle}
              rtl={rtl}
              collapsedSpaceWidth={collapsedSpaceWidth}
              colors={colors}
              popup={popup}
              onLookup={onHintLookup}
            />
          ) : (
            renderBox(run[0], index)
          ),
        )}
        {/* Keep the blank attached to the preceding word. A plain rule has
            no font metrics or extra screen-reader label of its own. */}
        {atom.hiddenSpaceWidth > 0 && (
          <View
            aria-hidden
            style={{
              width: atom.hiddenSpaceWidth,
              height: 2,
              marginBottom: 2,
              backgroundColor: colors.hiddenUnderline,
            }}
          />
        )}
      </View>
    );
  };

  return (
    <View
      style={[
        {
          flexDirection: "column",
          alignItems: fillLineWidth
            ? "stretch"
            : rtl
              ? "flex-end"
              : "flex-start",
        },
        centered && { justifyContent: "center" },
        containerStyle,
      ]}
    >
      {atomLines.map((lineAtoms, lineIndex) => (
        <View
          key={lineIndex}
          style={{
            marginBottom:
              lineIndex < atomLines.length - 1 ? WRAPPED_LINE_GAP : 3,
            ...(fillLineWidth ? { alignSelf: "stretch", width: "100%" } : null),
            flexDirection: rtl ? "row-reverse" : "row",
            flexWrap: "wrap",
            rowGap: WRAPPED_LINE_GAP,
            alignItems: "flex-end",
            justifyContent: "flex-start",
          }}
        >
          {lineIndex === 0 && leadingElement}
          {lineAtoms.map((atom, atomIndex) =>
            renderAtom(atom, `${lineIndex}:${atomIndex}`),
          )}
        </View>
      ))}
    </View>
  );
}
