import React, { CSSProperties } from "react";
import { ContentWithHints } from "@/components/editor/story/syntax_parser_types";
import type { EditorStateType } from "@/app/editor/story/[story]/editor_state";
import { splitDisplayText } from "@/lib/text/tokenization";
import { cn } from "@/lib/utils";

const underlineBaseStyle: CSSProperties = {
  backgroundPosition: "0 100%",
  backgroundRepeat: "repeat-x",
  backgroundSize: "5px 2px",
  lineHeight: "2em",
  paddingBottom: "5px",
};
const revealedUnderlineStyle: CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, var(--underline-dashed) 60%, rgba(255, 255, 255, 0) 0%)",
};
const hiddenUnderlineStyle: CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, var(--underline-solid) 60%, var(--underline-solid) 60%)",
};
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
  let hideRangesForChallengeEntry = hideRangesForChallenge
    ? hideRangesForChallenge[0]
    : hideRangesForChallenge;

  if (hideRangesForChallengeEntry) {
    if (unhide === -1) hideRangesForChallengeEntry = undefined;
    else if (unhide && unhide > hideRangesForChallengeEntry.start)
      hideRangesForChallengeEntry = {
        start: unhide,
        end: Math.max(hideRangesForChallengeEntry.end, unhide),
      };
  }
  const editor = editorState;

  const showTrans = showTranslationsInline ?? false;

  function getOverlap(
    start1: number,
    end1: number,
    start2: number,
    end2: number,
  ) {
    if (start2 === end2) return false;
    if (start2 === undefined || end2 === undefined) return false;
    if (start1 <= start2 && start2 < end1) return true;
    return start2 <= start1 && start1 < end2;
  }

  // The hidden phrase stays in the page, invisible, so the blank keeps its
  // width. Screen readers would still read it out, so it's hidden from them
  // and they hear one "…" for the gap instead.
  let gapPlaceholderAdded = false;

  function addWord2(start: number, end: number) {
    const was_hidden_for_challenge = hideRangesForChallenge?.some((range) =>
      getOverlap(start, end, range.start, range.end),
    );
    let is_hidden: boolean | undefined | "editor" =
      hideRangesForChallengeEntry !== undefined &&
      getOverlap(
        start,
        end,
        hideRangesForChallengeEntry.start,
        hideRangesForChallengeEntry.end,
      )
        ? true
        : undefined;
    if (is_hidden && editor) is_hidden = "editor";
    const style: CSSProperties = {};
    //TODO
    //if(is_hidden && window.view)
    //    style.color = "#afafaf";
    if (audioRange && audioRange < start) style.opacity = 0.5;
    if (was_hidden_for_challenge && !is_hidden) {
      Object.assign(style, revealedUnderlineStyle);
    }
    if (is_hidden) {
      Object.assign(style, hiddenUnderlineStyle);
    }

    const returns = [
      <span
        className={cn(
          "select-text",
          is_hidden === true && "select-none text-[var(--body-background)]",
          is_hidden === "editor" && "opacity-70",
        )}
        key={start + " " + end}
        style={
          was_hidden_for_challenge || is_hidden
            ? { ...underlineBaseStyle, ...style }
            : style
        }
        data-hidden={is_hidden}
        data-revealed={
          was_hidden_for_challenge && !is_hidden ? true : undefined
        }
        aria-hidden={is_hidden === true ? true : undefined}
      >
        {visibleContent.text.substring(start, end)}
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
    if (visibleContent.text.substring(start, end).indexOf("\n") !== -1)
      returns.push(<br key={start + " " + end + " br"} />);
    // add the span and optionally add a line break
    return returns;
  }

  function addSplitWord(start: number, end: number) {
    let parts = splitDisplayText(visibleContent.text.substring(start, end));
    if (parts[0] === "") parts.splice(0, 1);
    if (parts[parts.length - 1] === "") parts.pop();

    if (parts.length === 1) {
      return addWord2(start, end);
      //addWord(dom, start, end);
      //return dom;
    }
    let elements = [];
    for (let p of parts) {
      for (let w of addWord2(start, start + p.length)) elements.push(w);
      start += p.length;
    }
    // <span className="word">{content.text.substring(text_pos, hint.rangeFrom)}</span>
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
    let is_hidden =
      hideRangesForChallengeEntry !== undefined &&
      getOverlap(
        hint.rangeFrom,
        hint.rangeTo,
        hideRangesForChallengeEntry.start,
        hideRangesForChallengeEntry.end,
      )
        ? true
        : undefined;
    if (editor) is_hidden = false;
    const hint_translation = visibleContent.hints?.[hint.hintIndex];
    const hint_pronunciation =
      visibleContent.hints_pronunciation?.[hint.hintIndex];
    const has_any_hint = Boolean(hint_translation || hint_pronunciation);
    const has_translation_hint = Boolean(hint_translation);
    const isInteractive =
      focusableHints && !is_hidden && !showTrans && has_translation_hint;
    const was_hidden_for_challenge = hideRangesForChallenge?.some((range) =>
      getOverlap(hint.rangeFrom, hint.rangeTo + 1, range.start, range.end),
    );
    const hintUnderline =
      !showTrans &&
      has_translation_hint &&
      !is_hidden &&
      !was_hidden_for_challenge
        ? "hint"
        : undefined;

    const word_content = hint_pronunciation ? (
      <span className="group/pronunciation relative inline-block">
        {addSplitWord(hint.rangeFrom, hint.rangeTo + 1)}
        <span
          className={cn(
            "pointer-events-none invisible absolute whitespace-nowrap leading-none opacity-0 transition-opacity duration-200",
            !is_hidden &&
              "group-hover/tooltip:visible group-hover/tooltip:opacity-95",
            !is_hidden &&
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
      addSplitWord(hint.rangeFrom, hint.rangeTo + 1)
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
              hintUnderline && "story-hint-underline",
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
        ) : has_translation_hint ? (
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
