import React, { Fragment } from "react";
import StoryQuestionPrompt from "../StoryQuestionPrompt";
import { wordButtonClassNames } from "../WordButton/WordButton";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { cn } from "@/lib/utils";
import { useChoiceButtons } from "@/hooks/use-choice-buttons.hook";
import { StoryElement } from "@/components/editor/story/syntax_parser_types";

/*
The POINT_TO_PHRASE question
The sentence is first presented to the learner like a normal line, then the learner is asked which word
of the line has a meaning asked for by the question. The right answer is marked with the + sign.

[POINT_TO_PHRASE]
> Choose the option that means "tired."
Speaker560: (Perdón), mi amor, (estoy) (+cansada). ¡(Trabajo) mucho!
~            sorry    my love   I~am     tired       I~work   a~lot

 */

function StoryQuestionPointToPhrase({
  element,
  active,
  advance,
  compact = false,
  focusOnShow = false,
}: {
  element: StoryElement;
  active: boolean;
  advance: () => void;
  compact?: boolean;
  /** Move focus to the first word when the question shows. */
  focusOnShow?: boolean;
}) {
  if (element.type !== "POINT_TO_PHRASE")
    throw new Error("not the right element");

  // find which parts of the text should be converted to buttons
  let button_indices: { [key: string]: number } = {};
  for (let [index, part] of Object.entries(element.transcriptParts))
    if (part.selectable)
      button_indices[index] = Object.keys(button_indices).length;

  // get button states and a click function
  let [buttonState, click] = useChoiceButtons(
    element.transcriptParts.length,
    element.correctAnswerIndex,
    advance,
    () => {},
    active,
  );
  const promptId = React.useId();
  const lineRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!focusOnShow) return;
    lineRef.current
      ?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')
      ?.focus({ preventScroll: true });
  }, [focusOnShow]);

  return (
    <div>
      {/* display the question */}
      <div id={promptId}>
        <StoryQuestionPrompt
          question={element.question}
          lang={element.lang_question}
        />
      </div>
      {/* The line, with its choosable words in one tab stop: arrow keys move
          between them, Space, Enter, a click or the number key chooses. */}
      <Toolbar
        ref={lineRef}
        aria-labelledby={promptId}
        className={cn(element.lang, "outline-none")}
      >
        {element.transcriptParts.map((part, index) => {
          if (!part.selectable)
            return (
              <Fragment key={index}>
                <span>{part.text}</span>
                {part.text.indexOf("\n") !== -1 ? <br /> : null}
              </Fragment>
            );
          const buttonIndex = button_indices[index];
          const state = buttonState[buttonIndex];
          const { outerClassName, innerSpanClassName } = wordButtonClassNames({
            status: state,
            compact,
            className:
              "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)]",
          });
          return (
            <Fragment key={index}>
              <ToolbarButton
                data-cy="point-button"
                data-status={state}
                disabled={state === "false" || state === "done"}
                aria-keyshortcuts={String(buttonIndex + 1)}
                onClick={() => click(buttonIndex)}
                className={outerClassName}
              >
                <span className={innerSpanClassName}>
                  {part.text.replace(/\{.*?}/g, "")}
                </span>
              </ToolbarButton>
              {part.text.indexOf("\n") !== -1 ? <br /> : null}
            </Fragment>
          );
        })}
      </Toolbar>
    </div>
  );
}

export default StoryQuestionPointToPhrase;
