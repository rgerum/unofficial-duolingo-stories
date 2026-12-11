"use client";

import React from "react";
import { useConvex, useConvexAuth, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import {
  processStoryFile,
  type StoryType,
} from "@/components/editor/story/syntax_parser_new";
import type { Avatar, StoryData } from "@/app/editor/story/[story]/types";
import { retryOnceAfterAuthRefresh } from "./save_auth_retry";
import { checkStoryLineAudio } from "./audio_problem_check";
import { hasHumanAudioCourseTag, hasNoAudioCourseTag } from "@/lib/course-tags";
import { lintStory, type LintFinding } from "@/lib/editor/lint";

type LanguageLike = {
  short: string;
  rtl: boolean;
  tts_replace: string | null;
};

type ImageLike = {
  active: string;
  gilded: string;
  locked: string;
};

type UseStoryEditorModelArgs = {
  isAdmin: boolean;
  storyData: StoryData;
  avatarNames: Record<number, Avatar>;
  docText: string;
  hasPendingDocChange?: boolean;
  getRevision: () => number;
  getLatestDocText?: () => string;
  onFlushDocText?: (text: string) => void;
  learningLanguage?: LanguageLike;
  fromLanguage?: LanguageLike;
};

type StoryInitialText = {
  id: number;
  text: string;
};

function normalizeDocText(text: string): string {
  return text.replace(/\r\n/g, "\n");
}

function toConvexValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map((item) => toConvexValue(item));
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = toConvexValue(item);
    }
    return result;
  }
  return value;
}

type EditorModel = {
  parsedStory: StoryType & {
    learning_language_rtl?: boolean;
    from_language_rtl?: boolean;
    learning_language?: string;
    from_language?: string;
    illustrations: {
      active?: string;
      gilded?: string;
      locked?: string;
    };
  };
  parsedMeta: ReturnType<typeof processStoryFile>[1];
  audioInsertLines: ReturnType<typeof processStoryFile>[2];
  getAudioInsertLines: () => ReturnType<typeof processStoryFile>[2];
  lintFindings: LintFinding[];
  save: () => Promise<void>;
  remove: () => Promise<void>;
  isSaving: boolean;
  isDeleting: boolean;
  saveError: boolean;
  saveErrorMessage: string;
  clearSaveError: () => void;
  lastSavedAt: number | null;
  dirty: boolean;
  getInitialText: () => StoryInitialText;
};

export function useStoryEditorModel({
  isAdmin,
  storyData,
  avatarNames,
  docText,
  hasPendingDocChange = false,
  getRevision,
  getLatestDocText,
  onFlushDocText,
  learningLanguage,
  fromLanguage,
}: UseStoryEditorModelArgs): EditorModel {
  const convex = useConvex();
  const convexAuth = useConvexAuth();
  const setStoryMutation = useMutation(api.storyWrite.setStory);
  const deleteStoryMutation = useMutation(api.storyWrite.deleteStory);

  const [isSaving, setIsSaving] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [saveError, setSaveError] = React.useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = React.useState(
    "There was an error saving.",
  );
  const [lastSavedAt, setLastSavedAt] = React.useState<number | null>(null);
  const isConvexAuthRefreshingRef = React.useRef(convexAuth.isRefreshing);
  React.useEffect(() => {
    isConvexAuthRefreshingRef.current = convexAuth.isRefreshing;
  }, [convexAuth.isRefreshing]);

  const storySnapshot = React.useMemo(
    () => ({
      id: storyData.id,
      text: storyData.text ?? "",
    }),
    [storyData.id, storyData.text],
  );
  const storyId = storySnapshot.id;
  const storyText = storySnapshot.text;
  const storyInitialTextRef = React.useRef({
    id: storyId,
    text: storyText,
  });
  if (storyInitialTextRef.current.id !== storyId) {
    storyInitialTextRef.current = {
      id: storyId,
      text: storyText,
    };
  }
  const [lastSavedText, setLastSavedText] = React.useState(
    normalizeDocText(storyText),
  );
  const [image, setImage] = React.useState<ImageLike | null>(null);
  // Session-scoped cache of audio URLs already verified reachable for this
  // story; cleared on story switch so repeat saves don't re-HEAD every line.
  const verifiedAudioUrlsRef = React.useRef<Set<string>>(new Set());
  const getInitialText = React.useCallback(
    () => storyInitialTextRef.current,
    [],
  );

  React.useEffect(() => {
    if (storyInitialTextRef.current.id !== storyId) return;
    // Reset editor-save state when switching stories, even if the text matches.
    setIsSaving(false);
    setIsDeleting(false);
    setSaveError(false);
    setSaveErrorMessage("There was an error saving.");
    setLastSavedAt(null);
    setLastSavedText(normalizeDocText(storyInitialTextRef.current.text));
    verifiedAudioUrlsRef.current.clear();
  }, [storyId]);

  const parseStoryText = React.useCallback(
    (text: string) =>
      processStoryFile(
        text,
        storyData.id,
        avatarNames,
        {
          learning_language: learningLanguage?.short ?? "",
          from_language: fromLanguage?.short ?? "",
        },
        learningLanguage?.tts_replace ?? "",
        {
          voiceKind: hasHumanAudioCourseTag(storyData.course_tags)
            ? "human"
            : "tts",
        },
      ),
    [
      avatarNames,
      fromLanguage?.short,
      learningLanguage?.short,
      learningLanguage?.tts_replace,
      storyData.course_tags,
      storyData.id,
    ],
  );

  const [parsedStoryBase, parsedMeta, audioInsertLines] = React.useMemo(
    () => parseStoryText(docText),
    [docText, parseStoryText],
  );

  const getAudioInsertLines = React.useCallback(() => {
    const currentDocText = getLatestDocText?.() ?? docText;
    if (currentDocText === docText) return audioInsertLines;
    onFlushDocText?.(currentDocText);
    return parseStoryText(currentDocText)[2];
  }, [
    audioInsertLines,
    docText,
    getLatestDocText,
    onFlushDocText,
    parseStoryText,
  ]);

  React.useEffect(() => {
    let cancelled = false;
    const icon = parsedMeta.icon;
    if (!icon) {
      setImage(null);
      return;
    }

    void convex
      .query(api.editorRead.getEditorImageByLegacyId, { legacyImageId: icon })
      .then((value) => {
        if (cancelled) return;
        if (!value) {
          setImage(null);
          return;
        }
        setImage({
          active: value.active,
          gilded: value.gilded,
          locked: value.locked,
        });
      })
      .catch(() => {
        if (!cancelled) setImage(null);
      });

    return () => {
      cancelled = true;
    };
  }, [convex, parsedMeta.icon]);

  const parsedStory = React.useMemo(
    () => ({
      ...parsedStoryBase,
      illustrations: {
        active: image?.active,
        gilded: image?.gilded,
        locked: image?.locked,
      },
      learning_language_rtl: learningLanguage?.rtl ?? false,
      from_language_rtl: fromLanguage?.rtl ?? false,
      learning_language: learningLanguage?.short,
      from_language: fromLanguage?.short,
    }),
    [
      fromLanguage?.rtl,
      fromLanguage?.short,
      image?.active,
      image?.gilded,
      image?.locked,
      learningLanguage?.rtl,
      learningLanguage?.short,
      parsedStoryBase,
    ],
  );

  const lintFindings = React.useMemo(
    () =>
      lintStory({
        text: normalizeDocText(docText),
        story: parsedStoryBase,
        meta: parsedMeta,
        learningLanguage: learningLanguage?.short,
        noAudio: hasNoAudioCourseTag(storyData.course_tags),
        humanAudio: hasHumanAudioCourseTag(storyData.course_tags),
      }),
    [
      docText,
      learningLanguage?.short,
      parsedMeta,
      parsedStoryBase,
      storyData.course_tags,
    ],
  );

  const toFriendlyError = React.useCallback((error: unknown, verb: string) => {
    const rawMessage = error instanceof Error ? error.message : "";
    const isOffline =
      typeof window !== "undefined" && window.navigator.onLine === false;
    if (isOffline) {
      return `You are offline. Reconnect to the internet and retry ${verb}.`;
    }
    if (
      rawMessage.includes("Unauthorized") ||
      rawMessage.toLowerCase().includes("unauthorized")
    ) {
      return "Your session expired or your account no longer has editor access. Please sign in again and retry.";
    }
    if (rawMessage === "Official stories cannot be overwritten.") {
      return "Official stories cannot be overwritten unless you are an admin.";
    }
    if (
      rawMessage === "Official story overwrite requires explicit confirmation."
    ) {
      return "Official story overwrite requires confirmation before saving.";
    }
    return `There was an error ${verb}.`;
  }, []);

  const save = React.useCallback(async () => {
    if (isSaving || isDeleting) return;
    const confirmOfficialOverwrite =
      storyData.official && isAdmin
        ? window.confirm(
            "This is an official story. Saving will overwrite it. Continue?",
          )
        : false;
    if (storyData.official && !isAdmin) {
      const message =
        "Official stories cannot be overwritten unless you are an admin.";
      setSaveError(true);
      setSaveErrorMessage(message);
      return;
    }
    if (storyData.official && !confirmOfficialOverwrite) {
      return;
    }
    setIsSaving(true);
    const currentDocText = getLatestDocText?.() ?? docText;
    const isStaleDocText = currentDocText !== docText;
    if (isStaleDocText) {
      onFlushDocText?.(currentDocText);
    }
    const [storyToSave, metaToSave] = isStaleDocText
      ? parseStoryText(currentDocText)
      : [parsedStoryBase, parsedMeta];
    const saveStartRevision = getRevision();
    const operationKey = `story:${storyData.id}:set_story:v2:${Date.now()}:${saveStartRevision}`;
    try {
      const audioCheck = hasNoAudioCourseTag(storyData.course_tags)
        ? { audioProblemCount: 0 as const }
        : await checkStoryLineAudio(storyToSave, {
            verifiedUrls: verifiedAudioUrlsRef.current,
          });
      const saveArgs = {
        legacyStoryId: storyData.id,
        duo_id: storyData.duo_id ?? "",
        name: metaToSave.fromLanguageName,
        image: metaToSave.icon ?? "",
        set_id: metaToSave.set_id,
        set_index: metaToSave.set_index,
        legacyCourseId: storyData.course_id,
        text: currentDocText,
        json: toConvexValue(storyToSave),
        todo_count: metaToSave.todo_count,
        audioProblemCount: audioCheck.audioProblemCount,
        change_date: new Date().toISOString(),
        confirmOfficialOverwrite,
        operationKey,
      };
      const result = await retryOnceAfterAuthRefresh(
        () => setStoryMutation(saveArgs),
        {
          isRefreshing: () => isConvexAuthRefreshingRef.current,
        },
      );
      if (!result) {
        throw new Error(`Story ${storyData.id} not found`);
      }
      setLastSavedAt(Date.now());
      setLastSavedText(normalizeDocText(currentDocText));
      setSaveError(false);
      setSaveErrorMessage("There was an error saving.");
    } catch (error) {
      const message = toFriendlyError(error, "saving");
      setSaveError(true);
      setSaveErrorMessage(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  }, [
    docText,
    getLatestDocText,
    getRevision,
    isAdmin,
    isDeleting,
    isSaving,
    onFlushDocText,
    parseStoryText,
    parsedMeta,
    parsedStoryBase,
    setStoryMutation,
    storyData.course_id,
    storyData.course_tags,
    storyData.duo_id,
    storyData.id,
    storyData.official,
    toFriendlyError,
  ]);

  const remove = React.useCallback(async () => {
    if (isSaving || isDeleting) return;
    setIsDeleting(true);
    try {
      const result = await deleteStoryMutation({
        legacyStoryId: storyData.id,
        operationKey: `story:${storyData.id}:delete:v2:${Date.now()}`,
      });
      if (!result) throw new Error(`Story ${storyData.id} not found`);
    } catch (error) {
      const message = toFriendlyError(error, "deleting");
      setSaveError(true);
      setSaveErrorMessage(message);
      throw new Error(message);
    } finally {
      setIsDeleting(false);
    }
  }, [
    deleteStoryMutation,
    isDeleting,
    isSaving,
    storyData.id,
    toFriendlyError,
  ]);

  return {
    parsedStory,
    parsedMeta,
    audioInsertLines,
    getAudioInsertLines,
    lintFindings,
    save,
    remove,
    isSaving,
    isDeleting,
    saveError,
    saveErrorMessage,
    clearSaveError: () => setSaveError(false),
    lastSavedAt,
    dirty: hasPendingDocChange || normalizeDocText(docText) !== lastSavedText,
    getInitialText,
  };
}
