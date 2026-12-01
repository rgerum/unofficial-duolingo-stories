// The filter's text comes from the `localizations` table (see
// `landing.getPublicLandingPageData`), like `stories_for` and `n_stories`, so
// it can be reworded or translated without a code change. These are the
// fallbacks used when a tag has no row yet.
export type CourseFilterCopy = {
  allSpeakers: string;
  filterBySpeakerLanguage: string;
  noCourses: string;
  noCoursesForQuery: string;
  noCoursesAmongSpeakers: string;
  noCoursesForQueryAmongSpeakers: string;
};

/** Fills `$name` placeholders, the same way `n_stories` fills `$count`. */
export function fillCopy(template: string, values: Record<string, string>) {
  return template.replace(
    /\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (placeholder, name: string) =>
      name in values ? values[name] : placeholder,
  );
}

/**
 * One template per combination, rather than gluing fragments together, so a
 * translation can order the sentence its own way.
 */
export function emptyStateCopy(
  copy: CourseFilterCopy,
  { query, speaker }: { query: string; speaker?: string },
) {
  const searchTerm = query.trim();
  if (searchTerm && speaker) {
    return fillCopy(copy.noCoursesForQueryAmongSpeakers, {
      query: searchTerm,
      speaker,
    });
  }
  if (searchTerm) {
    return fillCopy(copy.noCoursesForQuery, { query: searchTerm });
  }
  if (speaker) {
    return fillCopy(copy.noCoursesAmongSpeakers, { speaker });
  }
  return copy.noCourses;
}
