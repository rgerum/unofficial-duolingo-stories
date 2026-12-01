"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Input from "@/components/ui/input";
import { Search } from "lucide-react";
import LanguageButton from "./language_button";
import {
  ALL_SOURCE_LANGUAGES,
  type CourseGroup,
  filterCourseGroups,
  getSourceLanguageOptions,
} from "./course_filter";
import { sourceFromSearch, searchWithSource } from "./course_source_url";
import CourseSourceSelect from "./course_source_select";
import { type CourseFilterCopy, emptyStateCopy } from "./course_copy";

/**
 * Keeps the chosen source language in `?source=` so a filtered homepage can
 * be linked. The landing page is prerendered, so the URL is read after
 * hydration instead of with `useSearchParams`, which would client-render the
 * whole list.
 */
function useShareableSourceLanguage() {
  const [sourceLanguage, setSourceLanguage] =
    useState<string>(ALL_SOURCE_LANGUAGES);

  useEffect(() => {
    const fromUrl = sourceFromSearch(window.location.search);
    if (fromUrl) setSourceLanguage(fromUrl);

    // Moving through history, like back to a filtered link, re-applies it.
    const syncFromUrl = () => {
      setSourceLanguage(
        sourceFromSearch(window.location.search) ?? ALL_SOURCE_LANGUAGES,
      );
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const selectSourceLanguage = useCallback((language: string) => {
    setSourceLanguage(language);

    const search = searchWithSource(window.location.search, language);
    if (search === window.location.search) return;
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${search}${window.location.hash}`,
    );
  }, []);

  return [sourceLanguage, selectSourceLanguage] as const;
}

function RenderCourseGroups({ groups }: { groups: CourseGroup[] }) {
  let startIndex = 0;
  return (
    <>
      {groups.map((group) => {
        const currentStart = startIndex;
        startIndex += group.courses.length;
        return (
          <div key={group.fromLanguageId} className="flex flex-col">
            <hr className="my-0 mt-[30px] mb-[22px] h-0 w-full border-0 border-t-2 border-[var(--overview-hr)]" />
            <div className="mb-[14px] w-full pl-[5px] text-[calc(24/16*1rem)] font-bold">
              {group.labels.storiesFor}
            </div>
            <ol className="grid w-full list-none grid-cols-[repeat(auto-fill,minmax(min(190px,calc(50%-12px)),1fr))] gap-3 p-0">
              {group.courses.map((course, index) => (
                <li key={course.id}>
                  <LanguageButton
                    course={course}
                    storiesTemplate={group.labels.nStoriesTemplate}
                    eagerFlagImage={currentStart + index < 8}
                  />
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}

export default function CourseBrowser({
  groups,
  copy,
}: {
  groups: CourseGroup[];
  copy: CourseFilterCopy;
}) {
  const [sourceLanguage, selectSourceLanguage] = useShareableSourceLanguage();
  const [query, setQuery] = useState("");
  const sourceOptions = useMemo(
    () => getSourceLanguageOptions(groups),
    [groups],
  );
  // A shared or hand-edited URL can name source languages the stories don't
  // include.
  const selectedSource = sourceOptions.find(
    (option) => option.value === sourceLanguage,
  );
  const activeSource = selectedSource ? sourceLanguage : ALL_SOURCE_LANGUAGES;
  const filteredGroups = filterCourseGroups(groups, query, {
    sourceLanguageShort:
      activeSource === ALL_SOURCE_LANGUAGES ? undefined : activeSource,
  });
  const trimmedQuery = query.trim();
  const selectedSourceLabel = selectedSource?.label;

  // Drop links to source languages that disappeared from the data.
  useEffect(() => {
    if (activeSource !== sourceLanguage) {
      selectSourceLanguage(ALL_SOURCE_LANGUAGES);
    }
  }, [activeSource, sourceLanguage, selectSourceLanguage]);

  return (
    <section aria-label="Courses" className="pb-6">
      <div className="mx-auto mt-2 flex w-full max-w-2xl flex-col gap-2 sm:flex-row">
        <div className="relative w-full flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[var(--text-color-dim)] opacity-60"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search courses"
            aria-label="Search courses"
            autoComplete="off"
            className="pl-12 text-[calc(18/16)*1rem]"
          />
        </div>
        {/* Wide enough for the selected source language, so long names like
            "Português (Portugal)" are not cut off; 50% caps it on narrow
            screens and the trigger still truncates past that. */}
        <div className="w-full sm:w-auto sm:min-w-[230px] sm:max-w-[50%] sm:shrink-0">
          <CourseSourceSelect
            options={sourceOptions}
            value={activeSource}
            onValueChange={selectSourceLanguage}
            copy={copy}
          />
        </div>
      </div>
      {filteredGroups.length > 0 ? (
        <RenderCourseGroups groups={filteredGroups} />
      ) : (
        <p className="py-16 text-center text-[calc(18/16*1rem)] text-[var(--text-color-dim)]">
          {emptyStateCopy(copy, {
            query: trimmedQuery,
            speaker: selectedSourceLabel,
          })}
        </p>
      )}
    </section>
  );
}
