import React, { CSSProperties } from "react";
import { ContentWithHints } from "@/components/editor/story/syntax_parser_types";
import type { EditorStateType } from "@/app/editor/story/[story]/editor_state";
import { splitDisplayText } from "@/lib/text/tokenization";
import { cn } from "@/lib/utils";

const editorHintContainerStyle: CSSProperties = {
  maxWidth: "100%",
  borderInlineStart: "1px solid #bfbfbf",
  paddingInlineStart: "5px",
};
const editorHintTextStyle: CSSProperties = {
  maxWidth: "320px",
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  marginInlineStart: "-4px",
  paddingInlineStart: "6px",
  backgroundColor: "var(--editor-hints-background)",
  fontSize: "0.9em",
};
const tooltipContentStyle: CSSProperties = {
  width: "max-content",
  maxWidth: "min(320px, calc(100vw - 16px))",
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  bottom: "100%",
  left: "50%",
  zIndex: 10,
  marginBottom: "4px",
  transform: "translateX(-50%)",
  borderRadius: "14px",
  borderWidth: "2px",
  borderStyle: "solid",
  borderColor: "var(--tooltip-border)",
  backgroundColor: "var(--tooltip-backgroud)",
  padding: "7px 17px 6px",
  fontSize: "19px",
  color: "var(--tooltip-color)",
};
const tooltipContentWithPronunciationStyle: CSSProperties = {
  ...tooltipContentStyle,
  bottom: "calc(115% + 4px)",
  marginBottom: "8px",
};
const tooltipArrowStyle: CSSProperties = {
  position: "absolute",
  top: "100%",
  left: "50%",
  zIndex: 10,
  marginTop: "-6px",
  marginLeft: "-5px",
  width: "10px",
  height: "10px",
  transform: "rotate(-45deg)",
  borderWidth: "2px",
  borderStyle: "solid",
  borderColor:
    "transparent transparent var(--tooltip-border) var(--tooltip-border)",
  backgroundColor: "var(--tooltip-backgroud)",
};
const pronunciationStyle: CSSProperties = {
  bottom: "calc(100% - 6px)",
  left: "50%",
  transform: "translateX(-50%)",
  fontSize: "0.62em",
};

function Tooltip({
  className,
  children,
  interactive = false,
  ...delegated
}: {
  className?: string;
  children: React.ReactNode;
  interactive?: boolean;
} & React.HTMLAttributes<HTMLSpanElement>) {
  const ref = React.useRef<HTMLSpanElement>(null);

  function setUnderlineHighlighted(isHighlighted: boolean) {
    ref.current?.style.setProperty(
      "--story-hint-underline",
      isHighlighted
        ? "var(--underline-dashed-highlight)"
        : "var(--underline-dashed)",
    );
  }

  function positionTooltip() {
    if (!ref.current) return;
    const tooltipElement = ref.current.querySelector("[data-hint-tooltip]");
    if (!(tooltipElement instanceof HTMLElement)) return;

    tooltipElement.style.left = "50%";

    // Calculate the position of the tooltip
    const tooltipRect = tooltipElement.getBoundingClientRect();

    // Check if the tooltip would be cut off on the right
    if (tooltipRect.right > window.innerWidth) {
      tooltipElement.style.left = `calc(50% + ${
        window.innerWidth - tooltipRect.right
      }px)`;
    }
    // check if the tooltip would be cuf off on the left
    else if (tooltipRect.left < 0) {
      tooltipElement.style.left = `calc(50% + ${-tooltipRect.left}px)`;
    }
  }
  return (
    <span
      {...delegated}
      onBlur={() => setUnderlineHighlighted(false)}
      onFocus={() => {
        setUnderlineHighlighted(true);
        positionTooltip();
      }}
      onMouseEnter={() => {
        setUnderlineHighlighted(true);
        positionTooltip();
      }}
      onMouseLeave={() => setUnderlineHighlighted(false)}
      ref={ref}
      className={className}
      tabIndex={interactive ? 0 : undefined}
    >
      {children}
    </span>
  );
}

function StoryLineHints({
  content,
  showHints = true,
  showTranslationsInline,
  audioRange,
  hideRangesForChallenge,
  unhide,
  editorState,
  focusableHints = true,
}: {
  content: ContentWithHints;
  showHints?: boolean;
  showTranslationsInline?: boolean;
  audioRange?: number;
  hideRangesForChallenge?: { start: number; end: number }[];
  unhide?: number;
  editorState?: EditorStateType;
  /** False inside a focusable control, like an answer option, where a hint's
   * own tab stop would take Enter and Space away from the control. */
  focusableHints?: boolean;
}) {
  if (!content) return <>Empty</>;
  const visibleContent = showHints
    ? content
    : {
        ...content,
        hintMap: [],
        hints: undefined,
        hints_pronunciation: undefined,
      };
  const answer = hideRangesForChallenge?.[0];
  const hiddenRange =
    answer && unhide !== -1
      ? {
          start: Math.max(answer.start, unhide ?? answer.start),
          end: answer.end,
        }
      : undefined;
  const editor = editorState;

  const showTrans = showTranslationsInline ?? false;

  // Word separators alone cannot delimit answers in scripts such as Thai.
  // All offsets here are exclusive at the end, including progressive reveals.
  const boundaries = new Set<number>();
  for (const { start, end } of hideRangesForChallenge ?? []) {
    boundaries.add(start);
    boundaries.add(end);
  }
  if (hiddenRange && hiddenRange.start < hiddenRange.end)
    boundaries.add(hiddenRange.start);
  const cuts = [...boundaries].sort((a, b) => a - b);

  function overlaps(
    start: number,
    end: number,
    range: { start: number; end: number } | undefined,
  ) {
    return (
      !!range &&
      range.start < range.end &&
      start < range.end &&
      range.start < end
    );
  }

  function wasHidden(start: number, end: number) {
    return hideRangesForChallenge?.some((range) => overlaps(start, end, range));
  }

  // The hidden phrase stays in the page, invisible, so the blank keeps its
  // width. Screen readers would still read it out, so it's hidden from them
  // and they hear one "…" for the gap instead.
  let gapPlaceholderAdded = false;

  function renderPiece(start: number, end: number, groupHint: boolean) {
    const was_hidden_for_challenge = wasHidden(start, end);
    const is_hidden = overlaps(start, end, hiddenRange)
      ? editor
        ? "editor"
        : true
      : undefined;
    const text = visibleContent.text.substring(start, end);
    const style: CSSProperties = {};
    if (audioRange && audioRange < start) style.opacity = 0.5;

    const returns = [
      <span
        className={cn(
          "select-text",
          is_hidden
            ? "story-challenge-blank"
            : !groupHint &&
                was_hidden_for_challenge &&
                /[^\s\p{P}\u200b-\u200d\ufeff]/u.test(text) &&
                "story-hint-underline",
          is_hidden === true && "select-none text-transparent",
          is_hidden === "editor" && "opacity-70",
        )}
        key={start + " " + end}
        style={style}
        data-hidden={is_hidden}
        data-revealed={
          was_hidden_for_challenge && !is_hidden ? true : undefined
        }
        aria-hidden={is_hidden === true ? true : undefined}
      >
        {text}
      </span>,
    ];
    if (is_hidden === true && !gapPlaceholderAdded) {
      gapPlaceholderAdded = true;
      returns.unshift(
        <span key={`${start} gap`} className="sr-only">
          …
        </span>,
      );
    }
    if (text.includes("\n"))
      returns.push(<br key={start + " " + end + " br"} />);
    // add the span and optionally add a line break
    return returns;
  }

  function addSplitWord(start: number, end: number, groupHint = false) {
    const elements = [];
    let cursor = start;
    for (const part of splitDisplayText(
      visibleContent.text.substring(start, end),
    )) {
      if (!part) continue;
      const next = cursor + part.length;
      for (const cut of cuts) {
        if (cut <= cursor || cut >= next) continue;
        elements.push(...renderPiece(cursor, cut, groupHint));
        cursor = cut;
      }
      elements.push(...renderPiece(cursor, next, groupHint));
      cursor = next;
    }
    return elements;
  }

  let elements = [];
  let text_pos = 0;
  // iterate over all hints
  for (let hint of visibleContent.hintMap) {
    // add the text since the last hint
    if (hint.rangeFrom > text_pos)
      elements.push(addSplitWord(text_pos, hint.rangeFrom));
    //addSplitWord(dom.append("span").attr("class", "word"), text_pos, hint.rangeFrom);

    // add the text with the hint
    const hintEnd = hint.rangeTo + 1;
    const masked = overlaps(hint.rangeFrom, hintEnd, hiddenRange);
    const is_hidden = !editor && masked;
    const hint_translation = visibleContent.hints?.[hint.hintIndex];
    const hint_pronunciation =
      visibleContent.hints_pronunciation?.[hint.hintIndex];
    const has_any_hint = Boolean(hint_translation || hint_pronunciation);
    const has_translation_hint = Boolean(hint_translation);
    const isInteractive =
      focusableHints && !is_hidden && !showTrans && has_translation_hint;
    const was_hidden_for_challenge = wasHidden(hint.rangeFrom, hintEnd);
    const groupHint = !showTrans && has_translation_hint && !masked;
    const pieces = addSplitWord(hint.rangeFrom, hintEnd, groupHint);
    const words = groupHint ? (
      <span className="story-hint-underline">{pieces}</span>
    ) : (
      pieces
    );
    const word_content =
      hint_pronunciation && !is_hidden ? (
        <span className="group/pronunciation relative inline-block">
          {words}
          <span
            className={cn(
              "pointer-events-none invisible absolute whitespace-nowrap leading-none opacity-0 transition-opacity duration-200",
              "group-hover/tooltip:visible group-hover/tooltip:opacity-95",
              "group-focus-within/tooltip:visible group-focus-within/tooltip:opacity-95",
              showTrans &&
                "group-hover/editorhint:visible group-hover/editorhint:opacity-95",
              showTrans &&
                "group-focus-within/editorhint:visible group-focus-within/editorhint:opacity-95",
              "group-hover/pronunciation:visible group-hover/pronunciation:opacity-95",
              "group-focus-within/pronunciation:visible group-focus-within/pronunciation:opacity-95",
            )}
            style={pronunciationStyle}
          >
            {hint_pronunciation}
          </span>
        </span>
      ) : (
        words
      );
    const hintContainerClassName = is_hidden
      ? ""
      : showTrans
        ? has_any_hint
          ? "group/editorhint my-0.5 inline-flex grow flex-col whitespace-nowrap"
          : ""
        : has_translation_hint
          ? cn(
              "group/tooltip relative inline-block align-baseline",
              "focus:outline-none focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2",
            )
          : "";
    const hintTextClassName = showTrans
      ? cn("italic opacity-50", visibleContent.lang_hints)
      : cn(
          "pointer-events-none invisible absolute block text-center font-normal not-italic opacity-0 transition-opacity duration-300 group-hover/tooltip:visible group-hover/tooltip:opacity-100 group-focus-within/tooltip:visible group-focus-within/tooltip:opacity-100",
          visibleContent.lang_hints,
        );
    const hintContainerStyle =
      showTrans && has_any_hint ? editorHintContainerStyle : undefined;
    const tooltipStyle =
      hint_translation && hint_pronunciation
        ? tooltipContentWithPronunciationStyle
        : tooltipContentStyle;

    elements.push(
      <Tooltip
        key={`${hint.rangeFrom} ${hint.rangeTo + 1}`}
        className={cn("select-text", hintContainerClassName)}
        interactive={isInteractive}
        style={hintContainerStyle}
        data-revealed={
          was_hidden_for_challenge && !is_hidden ? true : undefined
        }
      >
        {showTrans && has_any_hint ? (
          <span className="whitespace-nowrap">{word_content}</span>
        ) : (
          word_content
        )}
        {showTrans ? (
          has_any_hint ? (
            <span className={hintTextClassName} style={editorHintTextStyle}>
              {hint_translation ? <span>{hint_translation}</span> : null}
              {hint_pronunciation ? (
                <span className="mt-0.5 block opacity-90">
                  {hint_pronunciation}
                </span>
              ) : null}
            </span>
          ) : null
        ) : has_translation_hint && !is_hidden ? (
          <span
            className={hintTextClassName}
            data-hint-tooltip
            style={tooltipStyle}
          >
            <span>{hint_translation}</span>
            <span aria-hidden={true} style={tooltipArrowStyle} />
          </span>
        ) : null}
      </Tooltip>,
    );
    //addSplitWord(dom.append("span").attr("class", "word tooltip"), hint.rangeFrom, hint.rangeTo+1)
    //    .append("span").attr("class", "tooltiptext").text(content.hints[hint.hintIndex]);
    // advance the position
    text_pos = hint.rangeTo + 1;
  }
  // add the text after the last hint
  if (text_pos < visibleContent.text.length)
    elements.push(addSplitWord(text_pos, visibleContent.text.length));
  //            addSplitWord(dom.append("span").attr("class", "word"), text_pos, content.text.length);

  return elements;
}
export default StoryLineHints;
