"use client";

import { Compartment, EditorSelection, EditorState } from "@codemirror/state";
import { api } from "@convex/_generated/api";
import { basicSetup, EditorView } from "codemirror";
import { useQuery } from "convex/react";
import { EyeIcon, PencilIcon, ShieldIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";
import { useStoryEditorPreferences } from "@/app/editor/_components/story_editor_preferences";
import BulkAudioEditor, {
  type BulkAudioEditorItem,
  type BulkAudioEditorUpdate,
} from "@/app/editor/story/[story]/bulk-audio-editor";
import type { EditorStateType } from "@/app/editor/story/[story]/editor_state";
import { StoryEditorHeader } from "@/app/editor/story/[story]/header";
import SoundRecorder from "@/app/editor/story/[story]/sound-recorder";
import type { Avatar, StoryData } from "@/app/editor/story/[story]/types";
import Cast from "@/components/editor/story/cast";
import useResizeEditor from "@/components/editor/story/editor-resize";
import { example, highlightStyle } from "@/components/editor/story/parser";
import useScrollLinking from "@/components/editor/story/scroll_linking";
import type {
  Audio,
  StoryElement,
  StoryElementHeader,
  StoryElementLine,
} from "@/components/editor/story/syntax_parser_types";
import StoryEditorPreview from "@/components/StoryEditorPreview";
import VisuallyHidden from "@/components/VisuallyHidden";
import {
  type AudioInsertAnchor,
  create_audio_insert_anchor,
  insert_audio_at_anchor,
  insert_audio_lines,
  map_audio_insert_anchor,
  timings_to_text,
} from "@/lib/editor/audio/audio_edit_tools";
import { fix_audio_line_order } from "@/lib/editor/audio/fix_audio_line_order";
import { serializeTimingKeypointsUnchecked } from "@/lib/editor/audio/timing_text";
import AdminControls from "./admin_controls";
import {
  interleavedPreviewExtension,
  setInterleavedPreview,
} from "./interleaved_preview";
import { lineLinkGutter } from "./line_link_gutter";
import { LintPanel } from "./lint_panel";
import { mobileEditorPresentation } from "./mobile_editor_presentation";
import {
  type OriginalStorySource,
  originalStoryPreview,
  setOriginalStorySource,
} from "./original_story_preview";
import { useStoryEditorModel } from "./use_story_editor_model";

type StoryNavigation = {
  previousStory: {
    href: string;
    name: string;
  } | null;
  nextStory: {
    href: string;
    name: string;
  } | null;
};

type MobilePane = "edit" | "preview";

const DOC_SYNC_DEBOUNCE_MS = 150;

const desktopEditorMediaQuery = "(min-width: 976px)";
function subscribeToDesktopEditor(callback: () => void) {
  const mediaQuery = window.matchMedia(desktopEditorMediaQuery);
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function isDesktopEditor() {
  return window.matchMedia(desktopEditorMediaQuery).matches;
}

type LanguageData = {
  languageId: string;
  id: number;
  name: string;
  short: string;
  flag: number | null;
  flag_file: string | null;
  speaker: string | null;
  default_text: string;
  tts_replace: string | null;
  public: boolean;
  rtl: boolean;
};

function getMax<T>(list: T[], callback: (obj: T) => number) {
  let max = -Infinity;
  for (const obj of list) {
    const v = callback(obj);
    if (v > max) max = v;
  }
  return max;
}

function normalizeDocText(text: string): string {
  // Repair audio lines that older imports placed above the hint lines, so the
  // loaded document parses cleanly; saving then persists the corrected order.
  return fix_audio_line_order(text.replace(/\r\n/g, "\n"));
}

function scrollEditorLineIntoView(view: EditorView, lineNumber: number) {
  const boundedLine = Math.min(Math.max(lineNumber, 1), view.state.doc.lines);
  const pos = view.state.doc.line(boundedLine).from;

  view.dispatch({
    selection: EditorSelection.cursor(pos),
  });

  view.requestMeasure({
    read(view) {
      const block = view.lineBlockAt(pos);
      const targetTop = Math.max(
        0,
        block.top - view.scrollDOM.clientHeight / 3,
      );
      return targetTop;
    },
    write(targetTop, view) {
      view.scrollDOM.scrollTo({
        top: targetTop,
        behavior: "auto",
      });
      view.scrollDOM.dispatchEvent(
        new CustomEvent("story-editor-sync-preview"),
      );
      view.focus();
    },
  });
}

function getElementAudio(
  element: StoryElementLine | StoryElementHeader | undefined,
): Audio | undefined {
  if (!element) return undefined;
  if (element.type === "HEADER") return element.audio;
  return element.line.content.audio ?? element.audio;
}

function getBulkAudioEditorItems(
  elements: StoryElement[],
): BulkAudioEditorItem[] {
  const items: BulkAudioEditorItem[] = [];
  let order = 1;

  for (const element of elements) {
    if (element.type !== "HEADER" && element.type !== "LINE") continue;
    if (!element.audio) continue;

    const text =
      element.type === "HEADER"
        ? element.learningLanguageTitleContent?.text
        : element.line.content?.text;
    const content =
      element.type === "HEADER"
        ? element.learningLanguageTitleContent
        : element.line.content;
    const speaker =
      element.type === "HEADER"
        ? "Narrator"
        : element.line.type === "CHARACTER"
          ? (element.line.characterName ??
            element.line.characterId?.toString() ??
            "Narrator")
          : "Narrator";

    if (!text || !content) continue;

    items.push({
      id: `${element.type}-${element.trackingProperties.line_index}-${element.audio.ssml.inser_index}`,
      order,
      lineIndex: element.trackingProperties.line_index || 0,
      type: element.type,
      speaker,
      content,
      hideRangesForChallenge:
        element.type === "LINE" ? element.hideRangesForChallenge : undefined,
      existingFilename: element.audio.url?.replace(/^audio\//, "") ?? "",
      existingKeypoints: element.audio.keypoints ?? [],
      ssml: element.audio.ssml,
    });

    order += 1;
  }

  return items;
}

export default function EditorV2({
  isAdmin,
  story_data,
  avatar_names,
  initialFocusLine,
  initialBulkAudioOpen = false,
  feedbackReturnHref,
  story_navigation,
}: {
  isAdmin: boolean;
  story_data: StoryData;
  avatar_names: Record<number, Avatar>;
  initialFocusLine?: number;
  initialBulkAudioOpen?: boolean;
  feedbackReturnHref?: string;
  story_navigation: StoryNavigation;
}) {
  const router = useRouter();
  const navigate = router.push;
  const editorRef = React.useRef<HTMLDivElement>(null);
  const previewRef = React.useRef<HTMLDivElement>(null);
  const marginRef = React.useRef<SVGSVGElement>(null);
  const svgParentRef = React.useRef<SVGSVGElement>(null);
  const viewRef = React.useRef<EditorView | null>(null);
  const hasAppliedInitialFocusRef = React.useRef(false);
  const previousStoryIdRef = React.useRef<number | null>(null);
  const previousMobilePaneRef = React.useRef<MobilePane>("edit");
  const skipNextMobilePaneSyncRef = React.useRef(false);
  const mobilePresentationCompartmentRef = React.useRef(new Compartment());
  const trackedAudioAnchorsRef = React.useRef<Set<AudioInsertAnchor>>(
    new Set(),
  );
  const audioEditorAnchorRef = React.useRef<{
    anchor: AudioInsertAnchor;
    release: () => void;
  } | null>(null);
  const [view, setView] = React.useState<EditorView | undefined>(undefined);
  const [editorFocused, setEditorFocused] = React.useState(false);

  const language_data = (useQuery(api.editorRead.getEditorLanguageByLegacyId, {
    legacyLanguageId: story_data.learning_language,
  }) ?? undefined) as LanguageData | undefined;
  const language_data2 = (useQuery(api.editorRead.getEditorLanguageByLegacyId, {
    legacyLanguageId: story_data.from_language,
  }) ?? undefined) as LanguageData | undefined;

  // The official Spanish story this one was translated from. Its text is only
  // loaded once an editor opens an original-block preview.
  const [originalTextRequested, setOriginalTextRequested] =
    React.useState(false);
  const originalStoryRef = useQuery(
    api.editorRead.getEditorOriginalStory,
    story_data.duo_id ? { duoId: story_data.duo_id } : "skip",
  );
  // An es-en story is its own original: no preview there.
  const originalStory =
    originalStoryRef && originalStoryRef.id !== story_data.id
      ? originalStoryRef
      : null;
  const originalStoryText = useQuery(
    api.editorRead.getEditorOriginalStoryText,
    originalTextRequested && originalStory
      ? { storyId: originalStory.id }
      : "skip",
  );
  // null while loading; "" when the original has no saved text.
  const originalText =
    originalStoryText === undefined ? null : (originalStoryText?.text ?? "");
  const originalStorySource = React.useMemo<OriginalStorySource | null>(
    () =>
      originalStory
        ? {
            id: originalStory.id,
            name: originalStory.name,
            courseShort: originalStory.course_short,
            text: originalText,
          }
        : null,
    [originalStory, originalText],
  );
  const requestOriginalText = React.useCallback(
    () => setOriginalTextRequested(true),
    [],
  );

  const [docText, setDocText] = React.useState(story_data.text ?? "");
  const docTextRef = React.useRef(docText);
  docTextRef.current = docText;
  const [hasPendingDocChange, setHasPendingDocChange] = React.useState(false);
  const revisionRef = React.useRef(0);
  const docSyncTimeoutRef = React.useRef<number | null>(null);
  const getRevision = React.useCallback(() => revisionRef.current, []);
  const getLatestDocText = React.useCallback(
    () => viewRef.current?.state.doc.toString() ?? docTextRef.current,
    [],
  );
  const cancelPendingDocSync = React.useCallback(() => {
    if (docSyncTimeoutRef.current !== null) {
      window.clearTimeout(docSyncTimeoutRef.current);
      docSyncTimeoutRef.current = null;
    }
  }, []);
  const flushDocText = React.useCallback(
    (nextText?: string) => {
      cancelPendingDocSync();
      const resolved = nextText ?? getLatestDocText();
      docTextRef.current = resolved;
      setDocText(resolved);
      setHasPendingDocChange(false);
    },
    [cancelPendingDocSync, getLatestDocText],
  );
  const {
    showHints: show_trans,
    setShowHints: set_show_trans,
    showAudio: show_ssml,
    setShowAudio: set_show_ssml,
    interleavedPreview,
    setInterleavedPreview: setInterleavedPreviewPreference,
  } = useStoryEditorPreferences();
  const [audioEditorData, setAudioEditorData] = React.useState<
    StoryElementLine | StoryElementHeader | undefined
  >(undefined);
  const [bulkAudioOpen, setBulkAudioOpen] =
    React.useState(initialBulkAudioOpen);
  const [bulkAudioFlaggedIds, setBulkAudioFlaggedIds] = React.useState<
    ReadonlySet<string>
  >(() => new Set());
  const toggleBulkAudioFlag = React.useCallback((itemId: string) => {
    setBulkAudioFlaggedIds((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, []);
  const [mobilePane, setMobilePane] = React.useState<MobilePane>("edit");
  const desktopLayout = React.useSyncExternalStore(
    subscribeToDesktopEditor,
    isDesktopEditor,
    () => false,
  );
  const storyId = story_data.id;
  const model = useStoryEditorModel({
    isAdmin,
    storyData: story_data,
    avatarNames: avatar_names,
    docText,
    hasPendingDocChange,
    getRevision,
    getLatestDocText,
    onFlushDocText: flushDocText,
    learningLanguage: language_data,
    fromLanguage: language_data2,
  });
  const {
    audioInsertLines,
    dirty,
    getAudioInsertLines,
    getInitialText,
    isDeleting,
    isSaving,
    parsedStory,
    save,
  } = model;
  // Read by the line-link gutter, which is created once per editor view.
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;

  const releaseTrackedAudioEditorAnchor = React.useCallback(() => {
    audioEditorAnchorRef.current?.release();
    audioEditorAnchorRef.current = null;
  }, []);

  const createAudioInsertAnchorFromPreview = React.useCallback(
    (ssml: Audio["ssml"]) => {
      const view = viewRef.current;
      if (!view || !audioInsertLines) return undefined;
      // Preview SSML carries `inser_index` from the debounced `docText` parse.
      // If a newer edit is still pending, flush it and reject the stale action
      // rather than pairing an old index with newly parsed insertion lines.
      if (getLatestDocText() !== docTextRef.current) {
        flushDocText();
        return undefined;
      }
      return create_audio_insert_anchor(ssml, view, audioInsertLines);
    },
    [audioInsertLines, flushDocText, getLatestDocText],
  );

  const trackAudioInsertAnchor = React.useCallback(
    (ssml: Audio["ssml"]) => {
      const anchor = createAudioInsertAnchorFromPreview(ssml);
      if (!anchor) return undefined;
      trackedAudioAnchorsRef.current.add(anchor);
      return {
        anchor,
        release: () => {
          trackedAudioAnchorsRef.current.delete(anchor);
        },
      };
    },
    [createAudioInsertAnchorFromPreview],
  );

  const openAudioEditor = React.useCallback(
    (data: StoryElementLine | StoryElementHeader | undefined) => {
      releaseTrackedAudioEditorAnchor();
      if (!data) {
        setAudioEditorData(undefined);
        return;
      }
      if (getLatestDocText() !== docTextRef.current) {
        flushDocText();
        setAudioEditorData(undefined);
        return;
      }
      const audio = getElementAudio(data);
      const trackedAnchor = audio?.ssml
        ? trackAudioInsertAnchor(audio.ssml)
        : undefined;
      if (trackedAnchor) {
        audioEditorAnchorRef.current = trackedAnchor;
      }
      setAudioEditorData(data);
    },
    [
      flushDocText,
      getLatestDocText,
      releaseTrackedAudioEditorAnchor,
      trackAudioInsertAnchor,
    ],
  );

  React.useEffect(() => {
    const previousStoryId = previousStoryIdRef.current;
    previousStoryIdRef.current = storyId;

    // Reset editor-local state when switching stories, even if the text matches.
    cancelPendingDocSync();
    const initialNormalized = normalizeDocText(getInitialText().text);
    docTextRef.current = initialNormalized;
    setDocText(initialNormalized);
    setHasPendingDocChange(false);
    revisionRef.current = 0;
    setOriginalTextRequested(false);
    hasAppliedInitialFocusRef.current = false;
    releaseTrackedAudioEditorAnchor();
    setAudioEditorData(undefined);
    if (previousStoryId !== null && previousStoryId !== storyId) {
      setBulkAudioOpen(false);
      setBulkAudioFlaggedIds(new Set());
    }
  }, [
    cancelPendingDocSync,
    getInitialText,
    releaseTrackedAudioEditorAnchor,
    storyId,
  ]);

  React.useEffect(
    () => () => {
      cancelPendingDocSync();
      releaseTrackedAudioEditorAnchor();
      trackedAudioAnchorsRef.current.clear();
    },
    [cancelPendingDocSync, releaseTrackedAudioEditorAnchor],
  );

  useResizeEditor(editorRef.current, previewRef.current, marginRef.current);
  useScrollLinking(view, previewRef, svgParentRef, desktopLayout);

  React.useEffect(() => {
    if (desktopLayout) {
      previousMobilePaneRef.current = mobilePane;
      return;
    }
    if (previousMobilePaneRef.current === mobilePane) return;
    previousMobilePaneRef.current = mobilePane;
    if (skipNextMobilePaneSyncRef.current) {
      skipNextMobilePaneSyncRef.current = false;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      if (mobilePane === "preview") {
        viewRef.current?.scrollDOM.dispatchEvent(
          new CustomEvent("story-editor-sync-preview"),
        );
      } else {
        previewRef.current?.dispatchEvent(
          new CustomEvent("story-editor-sync-editor"),
        );
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [desktopLayout, mobilePane]);

  React.useEffect(() => {
    const initialStory = getInitialText();
    if (initialStory.id !== storyId) return;

    const sync = EditorView.updateListener.of((update) => {
      if (update.focusChanged) setEditorFocused(update.view.hasFocus);

      if (update.docChanged) {
        for (const anchor of trackedAudioAnchorsRef.current) {
          map_audio_insert_anchor(anchor, update.changes);
        }
        revisionRef.current += 1;
        setHasPendingDocChange(true);
        cancelPendingDocSync();
        docSyncTimeoutRef.current = window.setTimeout(() => {
          docSyncTimeoutRef.current = null;
          const latest = viewRef.current?.state.doc.toString();
          if (latest !== undefined) {
            docTextRef.current = latest;
            setDocText(latest);
          }
          setHasPendingDocChange(false);
        }, DOC_SYNC_DEBOUNCE_MS);
      }
    });

    const state = EditorState.create({
      doc: normalizeDocText(initialStory.text),
      extensions: [
        basicSetup,
        lineLinkGutter(() => dirtyRef.current),
        originalStoryPreview(requestOriginalText),
        sync,
        example(),
        highlightStyle,
        EditorView.editorAttributes.of({ class: "cm-story-editor" }),
        interleavedPreviewExtension,
        mobilePresentationCompartmentRef.current.of(
          isDesktopEditor() ? [] : mobileEditorPresentation,
        ),
      ],
    });

    const view = new EditorView({
      state,
      parent: editorRef.current ?? undefined,
    });

    viewRef.current = view;
    setView(view);
    return () => {
      cancelPendingDocSync();
      view.destroy();
      viewRef.current = null;
      setView(undefined);
    };
  }, [cancelPendingDocSync, getInitialText, requestOriginalText, storyId]);

  React.useEffect(() => {
    if (!view) return;
    view.dispatch({ effects: setOriginalStorySource.of(originalStorySource) });
  }, [originalStorySource, view]);

  React.useEffect(() => {
    if (!view) return;
    view.dispatch({
      effects: mobilePresentationCompartmentRef.current.reconfigure(
        desktopLayout ? [] : mobileEditorPresentation,
      ),
    });
  }, [desktopLayout, view]);

  React.useEffect(() => {
    const editorView = viewRef.current ?? view;
    if (!editorView || !initialFocusLine || hasAppliedInitialFocusRef.current)
      return;
    hasAppliedInitialFocusRef.current = true;
    scrollEditorLineIntoView(editorView, initialFocusLine);
  }, [initialFocusLine, view]);

  React.useEffect(() => {
    const warningMessage =
      "You have unsaved changes. Are you sure you want to leave this page?";

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = warningMessage;
    };

    const onDocumentClick = (event: MouseEvent) => {
      if (!dirty) return;
      if (event.defaultPrevented) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target as Element | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      const nextUrl = new URL(anchor.href, window.location.href);
      const currentUrl = new URL(window.location.href);
      const isSameRoute =
        nextUrl.origin === currentUrl.origin &&
        nextUrl.pathname === currentUrl.pathname &&
        nextUrl.search === currentUrl.search;

      if (isSameRoute) return;

      const shouldLeave = window.confirm(warningMessage);
      if (shouldLeave) return;

      event.preventDefault();
      event.stopPropagation();
    };

    const onPopState = () => {
      if (!dirty) return;
      const shouldLeave = window.confirm(warningMessage);
      if (shouldLeave) return;
      window.history.pushState(null, "", window.location.href);
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onDocumentClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onDocumentClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [dirty]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "s") return;
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      if (isSaving || isDeleting) return;
      void save();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDeleting, isSaving, save]);

  const onAudioSave = React.useCallback(
    (filename: string, timingText: string) => {
      const view = viewRef.current;
      let trackedAnchor = audioEditorAnchorRef.current;
      if (!trackedAnchor) {
        const audio = getElementAudio(audioEditorData);
        trackedAnchor = audio?.ssml
          ? (trackAudioInsertAnchor(audio.ssml) ?? null)
          : null;
        if (trackedAnchor) {
          audioEditorAnchorRef.current = trackedAnchor;
        }
      }
      if (!view || !trackedAnchor) return;
      insert_audio_at_anchor(
        `$${filename}${timingText}`,
        view,
        trackedAnchor.anchor,
      );
    },
    [audioEditorData, trackAudioInsertAnchor],
  );

  const onBulkAudioApply = React.useCallback(
    (updates: BulkAudioEditorUpdate[]) => {
      const view = viewRef.current;
      if (!view) return;
      const insertLines = getAudioInsertLines();
      if (!insertLines || updates.length === 0) return;
      insert_audio_lines(
        updates.map((update) => ({
          text: update.serializedText,
          ssml: update.ssml,
        })),
        view,
        insertLines,
      );
    },
    [getAudioInsertLines],
  );

  const soundRecorderNext = React.useCallback(() => {
    if (!audioEditorData) return;
    const index = audioEditorData.trackingProperties.line_index || 0;
    for (const element of parsedStory.elements) {
      if (
        element.type === "LINE" &&
        (element.trackingProperties?.line_index ?? 0) > index
      ) {
        openAudioEditor(element);
        break;
      }
    }
  }, [audioEditorData, openAudioEditor, parsedStory.elements]);

  const soundRecorderPrevious = React.useCallback(() => {
    if (!audioEditorData) return;
    const index = audioEditorData.trackingProperties.line_index || 0;
    for (const element of [...parsedStory.elements].reverse()) {
      if (
        (element.type === "LINE" || element.type === "HEADER") &&
        (element.trackingProperties?.line_index ?? 0) < index
      ) {
        openAudioEditor(element);
        break;
      }
    }
  }, [audioEditorData, openAudioEditor, parsedStory.elements]);

  const editorStateForPreview: EditorStateType | undefined =
    React.useMemo(() => {
      if (!view) return undefined;
      return {
        view,
        select: (line: string, scroll: boolean) => {
          const lineNumber = Number.parseInt(line, 10);
          if (!Number.isFinite(lineNumber) || lineNumber <= 0) return;
          if (scroll) {
            if (!desktopLayout && mobilePane === "preview") {
              skipNextMobilePaneSyncRef.current = true;
              setMobilePane("edit");
              window.requestAnimationFrame(() => {
                scrollEditorLineIntoView(view, lineNumber);
              });
              return;
            }
            scrollEditorLineIntoView(view, lineNumber);
            return;
          }
          const boundedLine = Math.min(
            Math.max(lineNumber, 1),
            view.state.doc.lines,
          );
          const pos = view.state.doc.line(boundedLine).from;
          view.dispatch({
            selection: EditorSelection.cursor(pos),
          });
        },
        audio_insert_lines: audioInsertLines,
        create_audio_insert_anchor: (ssml) =>
          createAudioInsertAnchorFromPreview(ssml),
        track_audio_insert_anchor: (anchor) => {
          trackedAudioAnchorsRef.current.add(anchor);
          return () => {
            trackedAudioAnchorsRef.current.delete(anchor);
          };
        },
        insert_audio_at_anchor: (text, anchor) =>
          insert_audio_at_anchor(text, view, anchor),
        show_audio_editor: (data) => openAudioEditor(data),
      };
    }, [
      audioInsertLines,
      createAudioInsertAnchorFromPreview,
      desktopLayout,
      mobilePane,
      openAudioEditor,
      view,
    ]);
  const latestEditorStateForPreviewRef = React.useRef<
    EditorStateType | undefined
  >(undefined);

  const editorStateForInterleavedPreview = React.useMemo<
    EditorStateType | undefined
  >(() => {
    if (!view) return undefined;
    return {
      view,
      select: (line, scroll) =>
        latestEditorStateForPreviewRef.current?.select(line, scroll),
      get audio_insert_lines() {
        return latestEditorStateForPreviewRef.current?.audio_insert_lines;
      },
      create_audio_insert_anchor: (ssml) =>
        latestEditorStateForPreviewRef.current?.create_audio_insert_anchor(
          ssml,
        ),
      track_audio_insert_anchor: (anchor) =>
        latestEditorStateForPreviewRef.current?.track_audio_insert_anchor(
          anchor,
        ) ?? (() => {}),
      insert_audio_at_anchor: (text, anchor) =>
        latestEditorStateForPreviewRef.current?.insert_audio_at_anchor(
          text,
          anchor,
        ),
      show_audio_editor: (data) =>
        latestEditorStateForPreviewRef.current?.show_audio_editor(data),
    };
  }, [view]);

  React.useEffect(() => {
    latestEditorStateForPreviewRef.current = editorStateForPreview;
  }, [editorStateForPreview]);

  React.useEffect(() => {
    if (!view) return;
    const enabled = !desktopLayout && interleavedPreview;
    view.dispatch({
      effects: setInterleavedPreview.of(
        enabled
          ? {
              story: model.parsedStory,
              editorState: editorStateForInterleavedPreview,
              showHints: show_trans,
              showAudio: show_ssml,
              onOpenAudioEditor:
                editorStateForInterleavedPreview?.show_audio_editor,
            }
          : null,
      ),
    });
  }, [
    desktopLayout,
    editorStateForInterleavedPreview,
    interleavedPreview,
    model.parsedStory,
    show_ssml,
    show_trans,
    view,
  ]);

  const handleMobilePaneChange = React.useCallback(
    (pane: MobilePane) => {
      if (pane === "preview") flushDocText();
      setMobilePane(pane);
    },
    [flushDocText],
  );

  const setInterleavedPreviewMode = React.useCallback(
    (show: boolean) => {
      setInterleavedPreviewPreference(show);
      if (show) setMobilePane("edit");
    },
    [setInterleavedPreviewPreference],
  );

  const audioEditorDataContent =
    (audioEditorData?.type === "LINE" && audioEditorData.line.content) ||
    (audioEditorData?.type === "HEADER" &&
      audioEditorData.learningLanguageTitleContent);
  const audioEditorAudio = getElementAudio(audioEditorData);
  const audioEditorInitialTimingText = React.useMemo(() => {
    if (!audioEditorAudio) return "";
    const filename = audioEditorAudio.url ?? "";
    const keypoints = audioEditorAudio.keypoints ?? [];
    try {
      return timings_to_text({ filename, keypoints });
    } catch {
      // Stored timings can be corrupt (e.g. negative deltas like ";-1,975").
      // Serialize them unvalidated so SoundRecorder can open and flag them
      // instead of the throw crashing the whole editor at render time.
      return (
        (filename ? "$" + filename : "") +
        serializeTimingKeypointsUnchecked(keypoints)
      );
    }
  }, [audioEditorAudio]);
  const bulkAudioItems = React.useMemo(
    () =>
      bulkAudioOpen ? getBulkAudioEditorItems(model.parsedStory.elements) : [],
    [bulkAudioOpen, model.parsedStory.elements],
  );

  return (
    <div id="body" className="flex h-full min-h-0 flex-col">
      {model.saveError && (
        <>
          <div
            className="fixed inset-0 z-[1999] bg-[rgba(0,0,0,0.5)]"
            onClick={model.clearSaveError}
          />
          <div className="fixed bottom-0 left-0 right-0 z-[9999] bg-[#f44336] p-[10px] text-center text-white">
            {model.saveErrorMessage}
            <button
              className="ml-2 rounded border border-white/60 px-2 py-0.5 text-[0.85rem] hover:bg-white/15 disabled:cursor-default disabled:opacity-70"
              disabled={model.isSaving || model.isDeleting}
              onClick={() => {
                void model.save();
              }}
            >
              {model.isSaving ? "Saving..." : "Retry"}
            </button>
            <div
              className="absolute right-[10px] top-0"
              onClick={model.clearSaveError}
            >
              X
            </div>
          </div>
        </>
      )}

      <StoryEditorHeader
        isAdmin={isAdmin}
        story_data={story_data}
        unsaved_changes={model.dirty}
        func_save={model.save}
        func_delete={async () => {
          await model.remove();
          navigate(`/editor/course/${story_data.short}`);
        }}
        is_saving={model.isSaving}
        is_deleting={model.isDeleting}
        last_saved_at={model.lastSavedAt}
        show_trans={show_trans}
        set_show_trans={set_show_trans}
        show_ssml={show_ssml}
        set_show_ssml={set_show_ssml}
        interleaved_preview={interleavedPreview}
        set_interleaved_preview={setInterleavedPreviewMode}
        open_bulk_audio={() => {
          flushDocText();
          setAudioEditorData(undefined);
          setBulkAudioOpen(true);
        }}
        previous_story={story_navigation.previousStory}
        next_story={story_navigation.nextStory}
        feedbackReturnHref={feedbackReturnHref}
      />
      {bulkAudioOpen ? (
        <BulkAudioEditor
          open={bulkAudioOpen}
          onOpenChange={setBulkAudioOpen}
          storyId={story_data.id}
          courseId={story_data.short}
          items={bulkAudioItems}
          onApply={onBulkAudioApply}
          flaggedIds={bulkAudioFlaggedIds}
          onToggleFlag={toggleBulkAudioFlag}
        />
      ) : null}
      {audioEditorData &&
        audioEditorAudio &&
        audioEditorDataContent &&
        model.parsedStory && (
          <SoundRecorder
            key={audioEditorData.trackingProperties.line_index}
            content={audioEditorDataContent}
            initialTimingText={audioEditorInitialTimingText}
            url={`https://ptoqrnbx8ghuucmt.public.blob.vercel-storage.com/${audioEditorAudio.url}`}
            story_id={story_data.id}
            onClose={() => openAudioEditor(undefined)}
            onSave={onAudioSave}
            soundRecorderNext={soundRecorderNext}
            soundRecorderPrevious={soundRecorderPrevious}
            total_index={getMax(
              model.parsedStory.elements,
              (elem) => elem.trackingProperties.line_index || 0,
            )}
            current_index={audioEditorData.trackingProperties.line_index || 0}
          />
        )}

      <div className="relative flex min-h-0 flex-1">
        {!interleavedPreview ? (
          <MobilePaneSwitch
            value={mobilePane}
            onChange={handleMobilePaneChange}
          />
        ) : null}
        <svg
          className="pointer-events-none fixed z-[-1] h-full w-full float-left max-[975px]:hidden"
          ref={svgParentRef}
        >
          <path
            className="fill-[var(--svg-fill)] stroke-[var(--svg-stroke)]"
            d=""
          />
        </svg>
        <RtlContainer
          ref={editorRef}
          rtl={Boolean(language_data?.rtl)}
          mobileVisible={interleavedPreview || mobilePane === "edit"}
        />
        <svg
          className="h-full w-[2%] cursor-col-resize overflow-scroll float-left max-[975px]:hidden"
          ref={marginRef}
        />
        <div
          ref={previewRef}
          className={`relative min-h-0 w-[100px] grow overflow-auto p-3 [scroll-behavior:auto] max-[975px]:h-full max-[975px]:w-full ${
            !interleavedPreview && mobilePane === "preview"
              ? ""
              : "max-[975px]:hidden"
          }`}
        >
          {isAdmin ? (
            <Link
              href={`/admin/story/${story_data.id}`}
              className="sticky top-3 right-3 z-10 float-right inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--header-border)] bg-[var(--body-background)] text-[var(--text-color-dim)] transition-colors duration-100 hover:border-[color:color-mix(in_srgb,var(--link-blue)_22%,var(--header-border))] hover:bg-[color:color-mix(in_srgb,var(--overview-hr)_35%,var(--body-background))] hover:text-[var(--text-color)] active:bg-[color:color-mix(in_srgb,var(--overview-hr)_55%,var(--body-background))] max-[975px]:top-14"
            >
              <ShieldIcon aria-hidden="true" className="h-6 w-6" />
              <VisuallyHidden>Open story in admin panel</VisuallyHidden>
            </Link>
          ) : null}
          {isAdmin ? <AdminControls storyId={story_data.id} /> : null}
          <Cast
            id={story_data.id}
            cast={model.parsedMeta.cast}
            short={story_data.short}
          />
          <StoryEditorPreview
            story={model.parsedStory}
            editorState={editorStateForPreview}
            onOpenAudioEditor={openAudioEditor}
          />
        </div>
      </div>
      <LintPanel
        findings={model.lintFindings}
        editorState={editorStateForPreview}
        mobileEditing={!desktopLayout && editorFocused}
      />
    </div>
  );
}

function MobilePaneSwitch({
  value,
  onChange,
}: {
  value: MobilePane;
  onChange: (value: MobilePane) => void;
}) {
  return (
    <div
      className="fixed right-4 top-[68px] z-30 inline-flex rounded-full border border-[var(--header-border)] bg-[color:color-mix(in_srgb,var(--body-background)_90%,transparent)] p-1 shadow-lg backdrop-blur-sm min-[976px]:hidden"
      aria-label="Story editor view"
      role="group"
    >
      {(["edit", "preview"] as const).map((pane) => {
        const label = pane === "edit" ? "Edit" : "Preview";
        return (
          <button
            key={pane}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={value === pane}
            className={`grid size-11 place-items-center rounded-full transition-colors ${
              value === pane
                ? "bg-[var(--button-background)] text-white shadow-sm"
                : "text-[var(--text-color-dim)] hover:bg-[var(--overview-hr)]"
            }`}
            onClick={() => onChange(pane)}
          >
            {pane === "edit" ? (
              <PencilIcon
                aria-hidden="true"
                width={28}
                height={28}
                className="size-7 shrink-0"
              />
            ) : (
              <EyeIcon
                aria-hidden="true"
                width={28}
                height={28}
                className="size-7 shrink-0"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

const RtlContainer = React.forwardRef<
  HTMLDivElement,
  { rtl: boolean; mobileVisible: boolean }
>(function RtlContainer({ rtl, mobileVisible }, ref) {
  return (
    <div
      ref={ref}
      className={`min-h-0 w-[100px] grow [scroll-behavior:auto] max-[975px]:h-full max-[975px]:w-full ${
        mobileVisible ? "" : "max-[975px]:hidden"
      }`}
      dir={rtl ? "rtl" : undefined}
    />
  );
});
