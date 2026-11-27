import React from "react";
import { produce } from "immer";
import { shuffle } from "@/lib/shuffle";
import { playSoundEffect } from "@/lib/sound-effects";
import { isTypingTarget } from "@/lib/is-typing-target";
import StoryQuestionPrompt from "../StoryQuestionPrompt";
import { wordButtonClassNames } from "../WordButton/WordButton";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { StoryElement } from "@/components/editor/story/syntax_parser_types";
import { cn } from "@/lib/utils";

type WordState = "idle" | "selected" | "right" | "wrong";

interface Word {
  value: string;
  state: WordState;
  index: number;
  /** Stable, so the focused word stays the same element. */
  id: string;
  /** Changes on each wrong pick, to restart the wrong animation. */
  key: string;
}

interface State {
  lists: Word[][];
  /** The words are shuffled after mounting, to keep server HTML stable. */
  shuffled?: boolean;
  /** Per list, the key of the word in the last matched pair. */
  lastMatched?: (string | null)[];
}

type SelectionOutcome = "noop" | "selected" | "right" | "wrong";

interface SelectionResult {
  nextState: State;
  outcome: SelectionOutcome;
}

type Action =
  | {
      type: "select";
      listIndex: number;
      wordIndex: number;
      key: string;
    }
  | {
      type: "shuffle";
    };

/*
The MATCH question.
It consists of two columns of buttons. The learner needs to find the right pars.

[MATCH]
> Tap the pairs
- estás <> you are
- mucho <> a lot
- es <> is
- las llaves <> the keys
- la <> the
 */

function applySelection(currentState: State, action: Action): SelectionResult {
  let outcome: SelectionOutcome = "noop";

  const nextState = produce(currentState, (draftState) => {
    switch (action.type) {
      case "select": {
        // the word in the other group
        const selectedWord = draftState.lists[[1, 0][action.listIndex]].find(
          (word) => word.state === "selected",
        );
        // the selected word in the current group
        const selectedWordSame = draftState.lists[action.listIndex].find(
          (word) => word.state === "selected",
        );
        // the newly selected word
        const newSelectedWord =
          draftState.lists[action.listIndex][action.wordIndex];

        // if the newly selected word is already done, skip
        if (newSelectedWord.state === "right") {
          return;
        }

        // if there is a word selected in the current group, we change the selection
        if (selectedWordSame) {
          // unselect the old word
          selectedWordSame.state = "idle";

          // if it's the same word, return
          if (selectedWordSame.index === newSelectedWord.index) {
            return;
          }
        }

        // if it's the only selected word, select it
        if (!selectedWord) {
          newSelectedWord.state = "selected";
          outcome = "selected";
        }
        // if the words match
        else if (selectedWord.index === newSelectedWord.index) {
          selectedWord.state = "right";
          newSelectedWord.state = "right";
          outcome = "right";
          draftState.lastMatched = [null, null];
          draftState.lastMatched[action.listIndex] = newSelectedWord.id;
          draftState.lastMatched[[1, 0][action.listIndex]] = selectedWord.id;
        }
        // if the words do not match
        else {
          selectedWord.state = "wrong";
          selectedWord.key = action.key;
          newSelectedWord.state = "wrong";
          newSelectedWord.key = action.key;
          outcome = "wrong";
        }

        break;
      }
    }
  });

  return { nextState, outcome };
}

function reducer(currentState: State, action: Action) {
  if (action.type === "shuffle") {
    return shuffle_lists(currentState);
  }
  return applySelection(currentState, action).nextState;
}

function shuffle_lists(state: State) {
  return {
    lists: state.lists.map((element) => shuffle(element)),
    shuffled: true,
  };
}

function getNumberIndex(key: string) {
  if (key === "0") return 9;
  const parsed = Number.parseInt(key, 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 9) return undefined;
  return parsed - 1;
}

function StoryQuestionMatch({
  /*progress,*/ element,
  active,
  setDone,
  compact = false,
  focusOnShow = false,
}: {
  element: StoryElement;
  active: boolean;
  setDone: () => void;
  compact?: boolean;
  /** Move focus to the first word when the question shows. */
  focusOnShow?: boolean;
}) {
  if (element.type !== "MATCH") throw new Error("not the right element");
  const animationKeyRef = React.useRef(0);
  const [state, dispatch]: [State, React.Dispatch<Action>] = React.useReducer(
    reducer,
    {
      lists: [
        element.fallbackHints.map((e, i) => ({
          value: e.phrase,
          state: "idle" as const,
          index: i,
          id: `left-${i}`,
          key: `left-${i}`,
        })),
        element.fallbackHints.map((e, i) => ({
          value: e.translation,
          state: "idle" as const,
          index: i,
          id: `right-${i}`,
          key: `right-${i}`,
        })),
      ],
    },
  );

  React.useEffect(() => {
    dispatch({ type: "shuffle" });
  }, []);

  const selectWord = React.useCallback(
    (listIndex: number, wordIndex: number) => {
      const action = {
        type: "select",
        listIndex,
        wordIndex,
        key: `interaction-${animationKeyRef.current++}`,
      } as const;
      const { outcome } = applySelection(state, action);

      if (outcome === "wrong") {
        playSoundEffect("wrong");
      }

      dispatch(action);
    },
    [state],
  );

  React.useEffect(() => {
    const all_right = state.lists[0].every((word) => word.state === "right");
    if (all_right) setDone();
  }, [state, setDone]);
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || !active || isTypingTarget(event.target)) return;

      const wordIndex = getNumberIndex(event.key);
      if (wordIndex === undefined) return;

      const selectedLeft = state.lists[0].some(
        (word) => word.state === "selected",
      );
      const selectedRight = state.lists[1].some(
        (word) => word.state === "selected",
      );
      const listIndex = selectedLeft && !selectedRight ? 1 : 0;
      const word = state.lists[listIndex][wordIndex];

      if (!word || word.state === "right") return;

      event.preventDefault();
      selectWord(listIndex, wordIndex);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, selectWord, state]);

  const promptId = React.useId();
  const columnsRef = React.useRef<HTMLDivElement>(null);
  // Wait for the shuffle, so the word that's first on screen gets focus.
  React.useEffect(() => {
    if (!focusOnShow || !state.shuffled) return;
    columnsRef.current
      ?.querySelector<HTMLElement>(
        '[role="option"]:not([aria-disabled="true"])',
      )
      ?.focus({ preventScroll: true });
  }, [focusOnShow, state.shuffled]);
  // Screen readers and agents need the two columns to have different names.
  // Which side holds which language depends on the story, so just number them.
  const columnNames = ["1", "2"];

  // Left and Right move to the other column, to the word in the same row or
  // the nearest one still open, since the columns sit side by side.
  function moveToOtherColumn(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const columns = [
      ...(columnsRef.current?.querySelectorAll<HTMLElement>(
        '[role="listbox"]',
      ) ?? []),
    ];
    const from = columns.findIndex((column) =>
      column.contains(event.target as Node),
    );
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const step = (event.key === "ArrowRight") !== rtl ? 1 : -1;
    const to = columns[from + step];
    if (from === -1 || !to) return;
    const fromOptions = [
      ...columns[from].querySelectorAll<HTMLElement>('[role="option"]'),
    ];
    const row = fromOptions.findIndex((option) =>
      option.contains(event.target as Node),
    );
    const options = [...to.querySelectorAll<HTMLElement>('[role="option"]')];
    const open = (index: number) =>
      options[index] && options[index].getAttribute("aria-disabled") !== "true";
    let target: HTMLElement | undefined;
    for (let distance = 0; distance < options.length && !target; distance++) {
      if (open(row - distance)) target = options[row - distance];
      else if (open(row + distance)) target = options[row + distance];
    }
    if (!target) return;
    event.preventDefault();
    target.focus();
  }

  return (
    <div>
      <div id={promptId}>
        <StoryQuestionPrompt
          question={element.prompt}
          lang={element.lang_question}
        />
      </div>
      {/* Each column is a list: arrow keys browse, Space, Enter, a click or
          the number key picks a word; picking one in each column checks
          the pair. */}
      <div
        ref={columnsRef}
        className={cn(
          "flex gap-5",
          compact && "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2",
        )}
      >
        {state.lists.map((list, listIndex) => (
          <React.Fragment key={listIndex}>
            <span id={`${promptId}-${listIndex}`} className="sr-only">
              {columnNames[listIndex]}
            </span>
            <Listbox
              activation="manual"
              deselectable
              onKeyDown={moveToOtherColumn}
              aria-labelledby={`${promptId} ${promptId}-${listIndex}`}
              // The picked word, or else the one this list last matched, so
              // a finished pair reads as taken instead of as nothing picked.
              value={
                list.find((word) => word.state === "selected")?.id ??
                state.lastMatched?.[listIndex] ??
                null
              }
              onValueChange={(value, details) => {
                // The selection follows the match state, which may unselect
                // or mark the pair, so the list doesn't keep its own. null
                // means the selected word was picked again, to unselect it.
                details.cancel();
                const wordIndex = list.findIndex((word) =>
                  value === null
                    ? word.state === "selected"
                    : word.id === value,
                );
                if (wordIndex !== -1) selectWord(listIndex, wordIndex);
              }}
              className={cn(
                "flex flex-col gap-[10px] outline-none",
                compact && "min-w-0 gap-1",
              )}
            >
              {list.map((word, wordIndex) => {
                const { outerClassName, innerSpanClassName } =
                  wordButtonClassNames({
                    status: word.state,
                    compact,
                    className: cn(
                      "m-0 block w-full text-center",
                      compact && "min-w-0",
                    ),
                    innerClassName: cn(
                      "w-full px-[15px] py-2",
                      compact && "min-w-0 px-2.5 py-1 [overflow-wrap:anywhere]",
                    ),
                  });
                return (
                  <ListboxItem
                    key={word.id}
                    value={word.id}
                    label={word.value}
                    disabled={word.state === "right"}
                    aria-keyshortcuts={
                      wordIndex < 10 ? String((wordIndex + 1) % 10) : undefined
                    }
                    data-status={word.state}
                    className={cn(
                      "block w-full cursor-pointer rounded-[14px] outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)] data-disabled:cursor-default",
                      compact && "min-w-0",
                    )}
                  >
                    {/* Keyed by the animation key: a new one restarts the
                        wrong animation without replacing the focused item. */}
                    <span key={word.key} className={outerClassName}>
                      <span className={innerSpanClassName}>{word.value}</span>
                    </span>
                  </ListboxItem>
                );
              })}
            </Listbox>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export default StoryQuestionMatch;
