import { ALL_SOURCE_LANGUAGES } from "./course_filter";

const SOURCE_PARAM = "source";

/** The source language short code in a query string, like `?source=en`. */
export function sourceFromSearch(search: string) {
  return new URLSearchParams(search).get(SOURCE_PARAM);
}

/** The query string with this source language selected, or none for "all". */
export function searchWithSource(search: string, source: string) {
  const params = new URLSearchParams(search);
  if (source === ALL_SOURCE_LANGUAGES) {
    params.delete(SOURCE_PARAM);
  } else {
    params.set(SOURCE_PARAM, source);
  }

  const nextSearch = params.toString();
  return nextSearch ? `?${nextSearch}` : "";
}
