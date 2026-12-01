import type { LandingCourseButtonData } from "./language_button";

/** A landing-page group: the courses for one source language. */
export interface CourseGroup {
  fromLanguageId: string;
  /** Source language short code, like `en` or `pt-PT`. */
  fromLanguageShort: string;
  fromLanguageName: string;
  fromLanguageFlag?: number | string;
  fromLanguageFlagFile?: string;
  labels: {
    storiesFor: string;
    nStoriesTemplate: string;
  };
  courses: LandingCourseButtonData[];
}

/** Select value that keeps the stories of every source language visible. */
export const ALL_SOURCE_LANGUAGES = "all";

export interface SourceLanguageOption {
  /** Source language short code, like `en` or `pt-PT`. */
  value: string;
  label: string;
  flag?: number | string;
  flagFile?: string;
}

function normalizeSearchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase()
    .trim();
}

export function filterCourseGroups(
  groups: CourseGroup[],
  query: string,
  options: {
    /** Only keep stories for this source language (short code). */
    sourceLanguageShort?: string;
  } = {},
): CourseGroup[] {
  const normalizedQuery = normalizeSearchText(query);
  const sourceLanguageShort = options.sourceLanguageShort;
  if (!normalizedQuery && !sourceLanguageShort) return groups;
  const queryTerms = normalizedQuery ? normalizedQuery.split(/\s+/) : [];

  return groups.flatMap((group) => {
    if (sourceLanguageShort && group.fromLanguageShort !== sourceLanguageShort)
      return [];

    const courses = group.courses.filter((course) => {
      if (queryTerms.length === 0) return true;
      const searchableText = normalizeSearchText(
        `${course.name} ${course.short} ${group.fromLanguageName}`,
      );
      return queryTerms.every((term) => searchableText.includes(term));
    });

    return courses.length > 0 ? [{ ...group, courses }] : [];
  });
}

/**
 * The source languages on the landing page, in the order the page shows them
 * (the site language's sources come first).
 */
export function getSourceLanguageOptions(
  groups: CourseGroup[],
): SourceLanguageOption[] {
  const options = new Map<string, SourceLanguageOption>();

  for (const group of groups) {
    if (!group.fromLanguageShort || options.has(group.fromLanguageShort))
      continue;
    options.set(group.fromLanguageShort, {
      value: group.fromLanguageShort,
      label: group.fromLanguageName,
      flag: group.fromLanguageFlag,
      flagFile: group.fromLanguageFlagFile,
    });
  }

  return [...options.values()];
}
