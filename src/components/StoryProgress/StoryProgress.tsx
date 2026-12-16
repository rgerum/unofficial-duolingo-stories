import React from "react";
import { AnimatePresence } from "framer-motion";
import StoryChallengeMultipleChoice from "../StoryChallengeMultipleChoice";
import StoryChallengeContinuation from "../StoryChallengeContinuation";
import StoryChallengeMatch from "../StoryChallengeMatch";
import StoryChallengeArrange from "../StoryChallengeArrange";
import StoryChallengePointToPhrase from "../StoryChallengePointToPhrase";
import StoryChallengeSelectPhrases from "../StoryChallengeSelectPhrases";
import FadeGlideIn from "../FadeGlideIn";
import StoryTextLine from "../StoryTextLine";
import StoryHeader from "../StoryHeader";
import StoryHeaderProgress from "../StoryHeaderProgress";
import StoryFooter from "../StoryFooter";
import StoryFeedback from "../StoryFeedback/StoryFeedback";
import StoryFinishedScreen from "../StoryFinishedScreen";
import StoryTitlePage from "../StoryTitlePage";
import { playSoundEffect } from "@/lib/sound-effects";
import { getFeedbackLineIndex } from "@/components/StoryFeedback/feedbackContext";
import { getParts } from "@/components/StoryProgress/parts";
import {
  StoryElement,
  StoryElementHeader,
  StoryElementLine,
} from "@/components/editor/story/syntax_parser_types";
import { StoryData } from "@/app/(stories)/story/[story_id]/getStory";
import type { StoryCrossLinksData } from "@/app/(stories)/story/[story_id]/getStoryCrossLinks";
import { isTypingTarget } from "@/lib/is-typing-target";
import { cn } from "@/lib/utils";

function getComponent(parts: StoryElement[]) {
  const last_part = parts[parts.length - 1];
  if (parts[0].type === "HEADER") return Header;
  if (parts[0].trackingProperties?.challenge_type === "arrange")
    return StoryChallengeArrange;
  if (last_part.type === "POINT_TO_PHRASE") return StoryChallengePointToPhrase;
  if (
    last_part.type === "MULTIPLE_CHOICE" &&
    last_part.trackingProperties.challenge_type === "multiple-choice"
  )
    return StoryChallengeMultipleChoice;
  if (parts[0].trackingProperties?.challenge_type === "continuation")
    return StoryChallengeContinuation;
  if (parts[0].trackingProperties?.challenge_type === "select-phrases")
    return StoryChallengeSelectPhrases;
  if (parts[0].trackingProperties?.challenge_type === "match")
    return StoryChallengeMatch;

  return Line;
}

function Header({
  parts,
  active,
  hidden,
  setButtonStatus,
  settings,
}: {
  parts: StoryElement[];
  active: boolean;
  hidden: boolean;
  setButtonStatus: (status: string) => void;
  settings: StorySettings;
}) {
  React.useEffect(() => {
    if (active) setButtonStatus("continue");
  }, [active, setButtonStatus]);

  return (
    <FadeGlideIn
      hidden={hidden}
      disableScroll={settings.show_all}
      keepInDom={true}
    >
      <StoryHeader
        active={active}
        element={parts[0] as StoryElementHeader}
        settings={settings}
      />
    </FadeGlideIn>
  );
}

function Line({
  parts,
  active,
  hidden,
  setButtonStatus,
  settings,
}: {
  parts: StoryElement[];
  active: boolean;
  hidden: boolean;
  setButtonStatus: (status: string) => void;
  settings: StorySettings;
}) {
  React.useEffect(() => {
    if (active) setButtonStatus("continue");
  }, [active, setButtonStatus]);
  const element = parts[0];
  if (element.type === "LINE") {
    return (
      <FadeGlideIn
        hidden={hidden}
        disableScroll={settings.show_all}
        keepInDom={true}
      >
        <StoryTextLine active={active} element={element} settings={settings} />
      </FadeGlideIn>
    );
  }
  // Not a renderable line (e.g. a malformed block): show nothing rather than
  // leaking placeholder text that stays visible even while the part is hidden.
  return null;
}

function getCharacter(parts: StoryElement[]) {
  for (let element of parts) {
    if (element.type === "LINE" && element.line.type == "CHARACTER") {
      const value = element.line.characterName || element.line.characterId;
      if (value) return value;
    }
  }
}

function shouldSkipStoryPart(
  parts: StoryElement[],
  hideQuestions: boolean,
): boolean {
  return (
    hideQuestions &&
    parts[0].type === "MATCH" &&
    parts[0].trackingProperties?.challenge_type === "match"
  );
}

function getNextVisibleStoryProgress(
  partsList: StoryElement[][],
  currentStoryProgress: number,
  hideQuestions: boolean,
): number {
  let nextStoryProgress = currentStoryProgress + 1;
  while (
    nextStoryProgress < partsList.length &&
    shouldSkipStoryPart(partsList[nextStoryProgress], hideQuestions)
  ) {
    nextStoryProgress += 1;
  }
  return nextStoryProgress;
}

function getVisibleStoryLength(
  partsList: StoryElement[][],
  hideQuestions: boolean,
): number {
  let visibleLength = 0;
  for (const parts of partsList) {
    if (!shouldSkipStoryPart(parts, hideQuestions)) {
      visibleLength += 1;
    }
  }
  return visibleLength;
}

function getVisibleStoryProgress(
  partsList: StoryElement[][],
  storyProgress: number,
  hideQuestions: boolean,
): number {
  if (storyProgress >= partsList.length) {
    return getVisibleStoryLength(partsList, hideQuestions);
  }

  let visibleProgress = 0;
  for (let index = 0; index <= storyProgress; index += 1) {
    if (!shouldSkipStoryPart(partsList[index], hideQuestions)) {
      visibleProgress += 1;
    }
  }

  return Math.max(visibleProgress - 1, 0);
}

export type StorySettings = {
  renderCharacterContent?: (
    element: StoryElementLine,
    text: React.ReactNode,
  ) => React.ReactNode;
  hide_questions: boolean;
  show_all: boolean;
  show_names: boolean;
  rtl: boolean;
  highlight_name: string[];
  hideNonHighlighted: boolean;
  setHighlightName: (name: string[]) => void;
  setHideNonHighlighted: React.Dispatch<React.SetStateAction<boolean>>;
  show_hints: boolean;
  setShowHints: React.Dispatch<React.SetStateAction<boolean>>;
  show_audio: boolean;
  setShowAudio: React.Dispatch<React.SetStateAction<boolean>>;
  id: number;
  show_title_page: boolean;
};

function getInitialStoryProgress({
  partsList,
  initialFocusLine,
  showTitlePage,
  hideQuestions,
}: {
  partsList?: StoryElement[][];
  initialFocusLine?: number;
  showTitlePage: boolean;
  hideQuestions: boolean;
}) {
  if (!partsList || partsList.length === 0) {
    return showTitlePage ? -1 : 0;
  }
  const fallbackProgress = showTitlePage ? -1 : 0;
  if (!initialFocusLine || initialFocusLine <= 0) {
    if (fallbackProgress < 0) return fallbackProgress;
    return getNextVisibleStoryProgress(
      partsList,
      fallbackProgress - 1,
      hideQuestions,
    );
  }

  const focusedIndex = partsList.findIndex((parts) =>
    parts.some(
      (element) => element.editor?.block_start_no === initialFocusLine,
    ),
  );
  const initialProgress = focusedIndex >= 0 ? focusedIndex : fallbackProgress;

  if (initialProgress < 0) return initialProgress;
  return getNextVisibleStoryProgress(
    partsList,
    initialProgress - 1,
    hideQuestions,
  );
}

function getInitialPartProgress({
  partsList,
  initialFocusLine,
  storyProgress,
}: {
  partsList?: StoryElement[][];
  initialFocusLine?: number;
  storyProgress: number;
}) {
  if (
    !partsList ||
    storyProgress < 0 ||
    !initialFocusLine ||
    initialFocusLine <= 0
  ) {
    return 0;
  }

  const currentParts = partsList[storyProgress];
  if (!currentParts || currentParts.length < 2) return 0;
  const lastPart = currentParts[currentParts.length - 1];
  if (
    lastPart.type !== "MULTIPLE_CHOICE" &&
    lastPart.type !== "POINT_TO_PHRASE"
  )
    return 0;

  return lastPart.editor?.block_start_no === initialFocusLine ? 1 : 0;
}

function getVisibleEditorLine({
  currentPart,
  partProgress,
}: {
  currentPart?: StoryElement[];
  partProgress: number;
}) {
  if (!currentPart || currentPart.length === 0) return undefined;

  const lastElement = currentPart[currentPart.length - 1];
  if (
    (lastElement.type === "MULTIPLE_CHOICE" ||
      lastElement.type === "POINT_TO_PHRASE") &&
    currentPart.length > 1 &&
    partProgress > 0
  ) {
    return lastElement.editor?.block_start_no;
  }

  return currentPart
    .map((element) => element.editor?.block_start_no)
    .find((lineNumber): lineNumber is number => typeof lineNumber === "number");
}

function getAnswerText(answer: string | { text?: string }) {
  return typeof answer === "string" ? answer : (answer.text ?? "");
}

function getFeedbackTextForElement(element: StoryElement) {
  if (element.type === "HEADER") {
    return element.learningLanguageTitleContent.text;
  }

  if (element.type === "LINE") {
    const speaker =
      element.line.type === "CHARACTER"
        ? (element.line.characterName ?? `${element.line.characterId}`)
        : "";
    const text = element.line.content.text;
    return speaker ? `${speaker}: ${text}` : text;
  }

  if (element.type === "MULTIPLE_CHOICE") {
    return [
      element.question?.text,
      ...element.answers.map(getAnswerText),
    ].filter(Boolean);
  }

  if (element.type === "CHALLENGE_PROMPT") {
    return element.prompt.text;
  }

  if (element.type === "SELECT_PHRASE") {
    return element.answers.map(getAnswerText).filter(Boolean);
  }

  if (element.type === "ARRANGE") {
    return element.selectablePhrases;
  }

  if (element.type === "POINT_TO_PHRASE") {
    return [
      element.question.text,
      element.transcriptParts.map((part) => part.text).join(""),
    ].filter(Boolean);
  }

  if (element.type === "MATCH") {
    return [
      element.prompt,
      ...element.fallbackHints.map(
        (hint) => `${hint.phrase} = ${hint.translation}`,
      ),
    ].filter(Boolean);
  }

  if (element.type === "ERROR") {
    return element.text;
  }

  return "";
}

function getFeedbackLineText(currentPart?: StoryElement[]) {
  if (!currentPart) return "";

  return currentPart
    .flatMap((element) => getFeedbackTextForElement(element))
    .filter(Boolean)
    .join("\n");
}

function getFeedbackLineElement({
  currentPart,
  currentEditorLine,
}: {
  currentPart?: StoryElement[];
  currentEditorLine?: number;
}) {
  if (!currentPart) return undefined;

  const lineElements = currentPart.filter(
    (element): element is StoryElementLine => element.type === "LINE",
  );
  if (currentEditorLine !== undefined) {
    return lineElements.find(
      (element) => element.editor?.block_start_no === currentEditorLine,
    );
  }

  return lineElements[0];
}

function getCurrentVisiblePart({
  partsList,
  storyProgress,
  hideQuestions,
}: {
  partsList?: StoryElement[][];
  storyProgress: number;
  hideQuestions: boolean;
}) {
  if (!partsList || partsList.length === 0 || storyProgress < 0) {
    return undefined;
  }

  const maxIndex = Math.min(storyProgress, partsList.length - 1);
  for (let index = maxIndex; index >= 0; index -= 1) {
    if (!shouldSkipStoryPart(partsList[index], hideQuestions)) {
      return partsList[index];
    }
  }

  return undefined;
}

function StoryProgress({
  preview = false,
  onExit,
  renderContent,
  story,
  parts_list: providedPartsList,
  crossLinks,
  editHrefBase,
  initialFocusLine,
  settings,
  onEnd,
  onBackToOverview,
  finishedLabel,
  nextStoryPreview,
  showFinishedPrimaryAction,
}: {
  preview?: boolean;
  onExit?: () => void;
  renderContent?: (
    content: React.ReactNode,
    partIndex: number,
    status: string,
  ) => React.ReactNode;
  story?: StoryData;
  parts_list?: StoryElement[][];
  crossLinks?: StoryCrossLinksData | null;
  editHrefBase?: string;
  initialFocusLine?: number;
  settings: StorySettings;
  onEnd: () => void;
  onBackToOverview?: () => void | Promise<void>;
  finishedLabel?: string;
  nextStoryPreview?: {
    id: number;
    title: string;
    active: string;
    gilded: string;
  } | null;
  showFinishedPrimaryAction?: boolean;
}) {
  const parts_list = React.useMemo(() => {
    if (providedPartsList) return providedPartsList;
    if (story) return getParts(story.elements);
    return undefined;
  }, [providedPartsList, story]);
  const initialStoryProgress = getInitialStoryProgress({
    partsList: parts_list,
    initialFocusLine,
    showTitlePage: settings.show_title_page,
    hideQuestions: settings.hide_questions,
  });
  const initialPartProgress = getInitialPartProgress({
    partsList: parts_list,
    initialFocusLine,
    storyProgress: initialStoryProgress,
  });
  const [partProgress, setPartProgress] = React.useState(initialPartProgress);
  const [storyProgress, setStoryProgress] =
    React.useState(initialStoryProgress);
  const [buttonStatus, setButtonStatus] = React.useState(() => {
    if (initialStoryProgress === -1) return "continue";
    if (parts_list && initialStoryProgress >= parts_list.length)
      return "finished";
    return "wait";
  });
  const previousButtonStatus = React.useRef(buttonStatus);

  React.useEffect(() => {
    if (previousButtonStatus.current !== buttonStatus) {
      if (buttonStatus === "right") playSoundEffect("right");
      if (buttonStatus === "finished") playSoundEffect("done");
    }
    previousButtonStatus.current = buttonStatus;
  }, [buttonStatus]);

  const queueAutoplayForNextLine = React.useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem("story_autoplay_ts", String(Date.now()));
    } catch {
      /* Storage may be unavailable in an embedded reader. */
    }
  }, []);

  const shouldQueueAutoplay =
    buttonStatus === "continue" ||
    buttonStatus === "right" ||
    buttonStatus === "finished";

  React.useEffect(() => {
    if (
      !parts_list ||
      storyProgress < 0 ||
      storyProgress >= parts_list.length ||
      !shouldSkipStoryPart(parts_list[storyProgress], settings.hide_questions)
    ) {
      return;
    }

    const nextStoryProgress = getNextVisibleStoryProgress(
      parts_list,
      storyProgress,
      settings.hide_questions,
    );
    setPartProgress(0);
    setStoryProgress(nextStoryProgress);
    setButtonStatus(
      nextStoryProgress >= parts_list.length ? "finished" : "wait",
    );
  }, [parts_list, settings.hide_questions, storyProgress]);

  const next = React.useCallback(async () => {
    if (!parts_list) return;
    if (buttonStatus === "finished") {
      setButtonStatus("...");
      await onEnd();
      return;
    }
    if (buttonStatus === "wait") return;
    if (buttonStatus === "idle") {
      setButtonStatus("wait");
      return setPartProgress(partProgress + 1);
    }
    if (buttonStatus === "continue" || buttonStatus === "right") {
      const nextStoryProgress = getNextVisibleStoryProgress(
        parts_list,
        storyProgress,
        settings.hide_questions,
      );
      setPartProgress(0);
      setStoryProgress(nextStoryProgress);
      if (nextStoryProgress >= parts_list.length) setButtonStatus("finished");
      else setButtonStatus("wait");
    }
  }, [
    buttonStatus,
    onEnd,
    partProgress,
    parts_list,
    settings.hide_questions,
    storyProgress,
  ]);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key !== " " ||
        event.repeat ||
        // A control already used this Space, like a focused answer choosing
        // itself. Continuing too would skip the answer's feedback.
        event.defaultPrevented ||
        isTypingTarget(event.target, { includeButtons: true })
      ) {
        return;
      }

      event.preventDefault();
      if (shouldQueueAutoplay) {
        queueAutoplayForNextLine();
      }
      void next();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [next, queueAutoplayForNextLine, shouldQueueAutoplay]);

  const currentPart = getCurrentVisiblePart({
    partsList: parts_list,
    storyProgress,
    hideQuestions: settings.hide_questions,
  });
  const currentEditorLine = getVisibleEditorLine({
    currentPart,
    partProgress,
  });
  const currentFeedbackLineIndex = getFeedbackLineIndex(
    currentPart,
    partProgress,
  );
  const currentFeedbackLineText = getFeedbackLineText(currentPart);
  const currentFeedbackLineElement = getFeedbackLineElement({
    currentPart,
    currentEditorLine,
  });
  const editHref =
    editHrefBase && currentEditorLine
      ? `${editHrefBase}?line=${currentEditorLine}`
      : editHrefBase;

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      preview ||
      !story ||
      storyProgress < 0 ||
      currentEditorLine === undefined
    ) {
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set("line", String(currentEditorLine));

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;

    window.history.replaceState(window.history.state, "", nextUrl);
  }, [currentEditorLine, story, storyProgress, preview]);

  if (!story || !parts_list) return null;

  const visibleStoryLength = getVisibleStoryLength(
    parts_list,
    settings.hide_questions,
  );
  const visibleStoryProgress =
    storyProgress === -1
      ? undefined
      : getVisibleStoryProgress(
          parts_list,
          storyProgress,
          settings.hide_questions,
        );

  function getIndex(parts: StoryElement[]) {
    return parts[0].trackingProperties.line_index || 0;
  }

  const part_list_with_component = [];
  const character_list: string[] = ["Narrator"];
  for (let parts of parts_list) {
    const character = getCharacter(parts);
    if (character && !character_list.includes(`${character}`)) {
      character_list.push(`${character}`);
    }
    const hidden = !(storyProgress >= getIndex(parts) || settings.show_all);
    if (1) {
      //storyProgress >= getIndex(parts) || settings.show_all) {
      if (shouldSkipStoryPart(parts, settings.hide_questions)) continue;
      part_list_with_component.push({
        parts,
        id: getIndex(parts),
        hidden,
        Component: getComponent(parts),
      });
    }
  }

  const content = (
    <div
      className={cn(
        "mx-auto max-w-[500px] p-4 print:w-full print:max-w-full",
        settings.rtl && "[direction:rtl]",
      )}
      data-rtl={settings.rtl ? "true" : undefined}
    >
      {settings.show_names && (
        <>
          <NameButtons
            character_list={character_list}
            highlight_name={settings.highlight_name}
            setHighlightName={settings.setHighlightName}
            hideNonHighlighted={settings.hideNonHighlighted}
            setHideNonHighlighted={settings.setHideNonHighlighted}
          />
          <h1>{story.from_language_name}</h1>
        </>
      )}
      <AnimatePresence>
        {part_list_with_component.map(({ Component, id, parts, hidden }) => {
          const active =
            storyProgress === getIndex(parts) && !settings.show_all;
          return (
            <Component
              key={id}
              parts={parts}
              partProgress={partProgress}
              setButtonStatus={
                active ? setButtonStatus : () => console.log("not allowed")
              }
              active={active}
              settings={settings}
              hidden={hidden}
            ></Component>
          );
        })}
      </AnimatePresence>
      <div className="h-[33vh]" />
      {storyProgress === parts_list.length && (
        <StoryFinishedScreen story={story} disableScroll={settings.show_all} />
      )}
    </div>
  );
  return (
    <>
      <div
        className={cn(
          !settings.show_all &&
            "min-h-screen pt-[126px] pb-[156px] max-[800px]:pb-[104px] max-[500px]:pt-[52px]",
        )}
      >
        {!settings.show_all ? (
          <div data-story-js-only="true">
            <StoryHeaderProgress
              onExit={onExit}
              course={story.course_short}
              setId={story.set_id}
              progress={visibleStoryProgress}
              length={storyProgress === -1 ? undefined : visibleStoryLength}
              editHref={editHref}
            />
          </div>
        ) : null}
        {storyProgress === -1 && !settings.show_all ? (
          <div data-story-js-only="true">
            <StoryTitlePage story={story} next={next} crossLinks={crossLinks} />
          </div>
        ) : null}
        {renderContent &&
        storyProgress >= 0 &&
        storyProgress < parts_list.length
          ? renderContent(content, storyProgress, buttonStatus)
          : content}
        {!settings.show_all && storyProgress !== -1 ? (
          <div data-story-js-only="true">
            <StoryFooter
              buttonStatus={buttonStatus}
              onClick={next}
              onBackToOverview={onBackToOverview}
              finishedLabel={finishedLabel}
              nextStoryPreview={nextStoryPreview}
              learningLanguageName={story.learning_language_long}
              showFinishedPrimaryAction={showFinishedPrimaryAction}
              feedback={
                !preview && (
                  <StoryFeedback
                    storyId={story.id}
                    line={currentEditorLine}
                    lineIndex={currentFeedbackLineIndex}
                    lineText={currentFeedbackLineText}
                    lineElement={currentFeedbackLineElement}
                    settings={settings}
                    hidden={buttonStatus === "..."}
                  />
                )
              }
            />
          </div>
        ) : null}
      </div>
    </>
  );
}

function NameButtons({
  character_list,
  highlight_name,
  setHighlightName,
  hideNonHighlighted,
  setHideNonHighlighted,
}: {
  character_list: string[];
  highlight_name: string[];
  setHighlightName: (name: string[]) => void;
  hideNonHighlighted: boolean;
  setHideNonHighlighted: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const chipClass = (active: boolean) =>
    cn(
      "cursor-pointer rounded-full border-2 px-3 py-1 text-sm font-bold transition-colors",
      active
        ? "border-[#c3d353] bg-[#e6f484] text-black"
        : "border-[var(--overview-hr)] bg-transparent text-[var(--text-color-dim)] hover:bg-[var(--body-background-faint)]",
    );
  return (
    <>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        {character_list.map((character) => (
          <button
            key={character}
            className={chipClass(highlight_name.includes(character))}
            aria-pressed={highlight_name.includes(character)}
            onClick={() => {
              if (highlight_name.includes(character)) {
                const newList = highlight_name.filter((v) => v != character);
                setHighlightName(newList);
              } else {
                const newList = [...highlight_name, character];
                setHighlightName(newList);
              }
            }}
          >
            {character}
          </button>
        ))}
        <button
          className={chipClass(hideNonHighlighted)}
          aria-pressed={hideNonHighlighted}
          onClick={() => setHideNonHighlighted((i) => !i)}
        >
          Hide Others
        </button>
      </div>
    </>
  );
}

export default StoryProgress;
