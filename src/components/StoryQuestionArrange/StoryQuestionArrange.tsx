import React from "react";
import { wordButtonClassNames } from "../WordButton/WordButton";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { StoryElement } from "@/components/editor/story/syntax_parser_types";
import { playSoundEffect } from "@/lib/sound-effects";

/*
The ARRANGE question
It consists of buttons that the learner needs to click in the right order.

[ARRANGE]
> Tap what you hear
Speaker560: ¡[(Necesito) (las~llaves) (de) (mi) (carro)!]
~              I~need     the~keys     of   my   car
 */

function StoryQuestionArrange({
  element,
  active,
  advance,
  compact = false,
  labelledBy,
  focusOnShow = false,
}: {
  element: StoryElement;
  active: boolean;
  advance: (i: number, done: boolean) => void;
  compact?: boolean;
  /** The id of the prompt that names the words. */
  labelledBy?: string;
  /** Move focus to the first word when the question shows. */
  focusOnShow?: boolean;
}) {
  if (element.type !== "ARRANGE") throw new Error("not the right element");
  const characterPositions = element.characterPositions;
  if (characterPositions == undefined) throw new Error("not the right element");

  let [buttonState, click] = useArrangeButtons(
    element.phraseOrder,
    () => {},
    () => {},
    (i) => {
      advance(characterPositions[i], i === element.phraseOrder.length - 1);
    },
    active,
  );
  const wordsRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!focusOnShow) return;
    wordsRef.current
      ?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')
      ?.focus({ preventScroll: true });
  }, [focusOnShow]);

  return (
    // The words share one tab stop: arrow keys move between them, Space,
    // Enter, a click or the number key taps one. Used words stay focusable
    // but disabled, so focus isn't lost when one is used.
    <Toolbar
      ref={wordsRef}
      {...(labelledBy
        ? { "aria-labelledby": labelledBy }
        : { "aria-label": "Words" })}
      className="text-center outline-none"
    >
      {element.selectablePhrases.map((phrase, index) => {
        const status = ["undefined", "off", "wrong"][buttonState[index]];
        const { outerClassName, innerSpanClassName } = wordButtonClassNames({
          status,
          compact,
          className:
            "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)]",
        });
        return (
          <ToolbarButton
            key={index}
            data-cy="arrange-button"
            data-index={element.phraseOrder[index]}
            data-status={status}
            disabled={status === "off"}
            aria-keyshortcuts={String(index + 1)}
            onClick={() => click(index)}
            className={outerClassName}
          >
            <span className={innerSpanClassName}>{phrase}</span>
          </ToolbarButton>
        );
      })}
    </Toolbar>
  );
}

function useArrangeButtons(
  order: number[],
  callRight: () => void,
  callWrong: () => void,
  callAdvance: (i: number) => void,
  active: boolean,
) {
  let [buttonState, setButtonState] = React.useState([
    ...new Array(order.length),
  ]);
  let [position, setPosition] = React.useState(0);

  let click = React.useCallback(
    (index: number) => {
      if (buttonState[index] === 1) return;

      if (position === order[index]) {
        if (position === order.length - 1) callRight();
        callAdvance(position);
        setButtonState((buttonState) =>
          buttonState.map((v, i) => (i === index ? 1 : v)),
        );
        setPosition(position + 1);
      } else {
        setTimeout(() => {
          setButtonState((buttonState) =>
            buttonState.map((v, i) => (i === index && v === 2 ? 0 : v)),
          );
        }, 820);
        setButtonState((buttonState) =>
          buttonState.map((v, i) => (i === index ? 2 : v)),
        );
        playSoundEffect("wrong");
        callWrong();
      }
    },
    [buttonState, position, order, callRight, callWrong, callAdvance],
  );

  let key_event_handler = React.useCallback(
    (e: KeyboardEvent) => {
      let value = parseInt(e.key) - 1;
      if (value < order.length) click(value);
    },
    [click, order.length],
  );
  React.useEffect(() => {
    if (active) {
      window.addEventListener("keypress", key_event_handler);
      return () => window.removeEventListener("keypress", key_event_handler);
    }
  }, [key_event_handler, active]);

  return [buttonState, click] as const;
}

export default StoryQuestionArrange;
