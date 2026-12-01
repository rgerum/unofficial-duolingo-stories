import React from "react";

import { wordButtonClassNames } from "../WordButton/WordButton";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { useChoiceButtons } from "@/hooks/use-choice-buttons.hook";
import { StoryElement } from "@/components/editor/story/syntax_parser_types";
import { cn } from "@/lib/utils";

/*
The SELECT_PHRASE question.
The learner has to listen what is spoken and find the right answer. The answers are buttons and do not contain
translations as the focus (in contrast to CONTINUATION) is on listening and not on content.

[SELECT_PHRASE]
> Select the missing phrase
Speaker507: Hoy   tengo  [un~partido~importante].
~           today I~have  an~important~game
+ un partido importante
- un batido importante
- una parte imponente
 */

function StoryQuestionSelectPhrase({
  element,
  active,
  advance,
  compact = false,
  labelledBy,
  focusOnShow = false,
}: {
  element: StoryElement;
  active: boolean;
  advance: () => void;
  compact?: boolean;
  /** The id of the prompt that names the answers. */
  labelledBy?: string;
  /** Move focus to the first answer when the question shows. */
  focusOnShow?: boolean;
}) {
  if (element.type !== "SELECT_PHRASE")
    throw new Error("not the right element");
  // get button states and a click function
  let [buttonState, click] = useChoiceButtons(
    element.answers.length,
    element.correctAnswerIndex,
    advance,
    () => {},
    active,
  );
  const answersRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!focusOnShow) return;
    answersRef.current
      ?.querySelector<HTMLElement>(
        '[role="option"]:not([aria-disabled="true"])',
      )
      ?.focus({ preventScroll: true });
  }, [focusOnShow]);

  function getState(index: number) {
    const status = buttonState[index];
    if (status === "right") return "right-stay";
    return status;
  }
  const correct = String(element.correctAnswerIndex);

  return (
    <div ref={answersRef}>
      {/* The answers: arrow keys browse, Space, Enter, a click or the
          answer's number key chooses one. */}
      <Listbox
        activation="manual"
        {...(labelledBy
          ? { "aria-labelledby": labelledBy }
          : { "aria-label": "Answers" })}
        value={
          buttonState[element.correctAnswerIndex] === "right" ? correct : null
        }
        onValueChange={(value, details) => {
          if (value !== null) click(Number(value));
          // Only the right answer stays selected; a wrong one is marked instead.
          if (value !== correct) details.cancel();
        }}
        className="flex flex-col items-stretch outline-none"
      >
        {element.answers.map((answer, index) => {
          const state = getState(index);
          const text = (
            typeof answer != "string" ? answer.text : answer
          ).replace(/\{.*?}/g, "");
          const { outerClassName, innerSpanClassName } = wordButtonClassNames({
            status: state,
            compact,
            className: cn(
              "mb-[10px] ml-0 block w-full cursor-pointer select-none text-center outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)] data-disabled:cursor-default",
              compact && "mb-1",
            ),
            innerClassName: cn(
              "px-6 pt-[14px] pb-[11px] max-[480px]:px-[15px] max-[480px]:py-2",
              compact && "px-2.5 py-1 max-[480px]:px-2.5 max-[480px]:py-1",
            ),
          });
          return (
            <ListboxItem
              key={index}
              value={String(index)}
              label={text}
              disabled={state === "false" || state === "done"}
              aria-keyshortcuts={String(index + 1)}
              data-cy="select-button"
              data-status={state}
              className={outerClassName}
            >
              <span className={innerSpanClassName}>{text}</span>
            </ListboxItem>
          );
        })}
      </Listbox>
    </div>
  );
}

export default StoryQuestionSelectPhrase;
