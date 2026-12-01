import React from "react";

//import useChoiceButtons from "./questions_useChoiceButtons";
//import { EditorHook } from "../editor_hooks";
import StoryLineHints from "../StoryLineHints";
//import { EditorContext, StoryContext } from "../story";
import StoryQuestionPrompt from "../StoryQuestionPrompt";
import CheckButton from "../CheckButton";
import { useChoiceButtons } from "@/hooks/use-choice-buttons.hook";
import { StoryElementMultipleChoice } from "@/components/editor/story/syntax_parser_types";
import type { ChoiceButtonState } from "@/lib/story/choice_button_state";
import { cn } from "@/lib/utils";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";

export type SingleAnswerControl = {
  state: ChoiceButtonState;
  select: () => void;
};

/*
The MULTIPLE_CHOICE question.
The learner has to find the right answer from different answers which have a checkbox.

[MULTIPLE_CHOICE]
> Priti was so tired that…
- …she fell asleep in the kitchen.
+ …she put salt in her coffee.
- …she put her keys in her coffee.

The CONTINUATION question
It also uses the multiple choice component. The learner has to find out how to continue the sentence. Similar to the
SELECT_PHRASE question, but here the learner does not hear the hidden part of the sentence.
 */

function StoryQuestionMultipleChoice({
  element,
  active,
  advance,
  showTranslationsInline,
  compact = false,
  singleAnswerControl,
  focusOnShow = false,
  labelledBy,
}: {
  element: StoryElementMultipleChoice;
  active: boolean;
  advance: () => void;
  showTranslationsInline?: boolean;
  compact?: boolean;
  singleAnswerControl?: SingleAnswerControl;
  /** Move focus to the first answer when the question shows, so arrow keys
   * work right away instead of after tabbing past every hint in the story. */
  focusOnShow?: boolean;
  /** Id of a prompt shown outside this component that names the answers. */
  labelledBy?: string;
}) {
  //const [done, setDone] = React.useState(false);

  // get button states and a click function
  const [buttonState, click] = useChoiceButtons(
    element.answers.length,
    element.correctAnswerIndex,
    () => {
      advance();
      //setDone(true);
    },
    () => {},
    active,
  );

  const promptId = React.useId();
  const answersRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!focusOnShow) return;
    answersRef.current
      ?.querySelector<HTMLElement>(
        '[role="option"]:not([aria-disabled="true"])',
      )
      ?.focus({ preventScroll: true });
  }, [focusOnShow]);
  const stateOf = (index: number) =>
    singleAnswerControl?.state ?? buttonState[index];
  const choose = (index: number) =>
    singleAnswerControl ? singleAnswerControl.select() : click(index);

  return (
    <div className={element.lang} ref={answersRef}>
      {/* Display the question if a question is there */}
      {element.question && (
        <div id={promptId}>
          <StoryQuestionPrompt
            question={element.question}
            showTranslationsInline={showTranslationsInline}
          />
        </div>
      )}
      {/* The answers: arrow keys browse, Space, Enter, a click or the
          answer's number key chooses one. */}
      <Listbox
        activation="manual"
        {...(element.question
          ? { "aria-labelledby": promptId }
          : labelledBy
            ? { "aria-labelledby": labelledBy }
            : { "aria-label": "Answers" })}
        value={
          stateOf(element.correctAnswerIndex) === "right"
            ? String(element.correctAnswerIndex)
            : null
        }
        onValueChange={(value, details) => {
          if (value !== null) choose(Number(value));
          // Only the right answer stays selected; a wrong one is marked instead.
          if (value !== String(element.correctAnswerIndex)) details.cancel();
        }}
        className="my-4 p-0 text-[var(--text-color)] outline-none"
      >
        {element.answers.map((answer, index) => {
          const state = stateOf(index);
          return (
            <ListboxItem
              key={index}
              value={String(index)}
              label={typeof answer === "string" ? answer : answer.text}
              disabled={state === "false" || state === "done"}
              aria-keyshortcuts={String(index + 1)}
              className={cn(
                "flex cursor-pointer items-center rounded-[12px] outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)] data-disabled:cursor-default",
                compact ? "my-1.5 gap-2" : "my-5 gap-[18px]",
                (state === "false" || state === "done") &&
                  "text-[var(--color_disabled_color)]",
              )}
            >
              <CheckButton type={state} compact={compact} />
              <div>
                {typeof answer == "string" ? (
                  answer
                ) : (
                  <StoryLineHints
                    content={answer}
                    showTranslationsInline={showTranslationsInline}
                    focusableHints={false}
                  />
                )}
              </div>
            </ListboxItem>
          );
        })}
      </Listbox>
    </div>
  );
}

export default StoryQuestionMultipleChoice;
