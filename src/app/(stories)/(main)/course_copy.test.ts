import assert from "node:assert/strict";
import test from "node:test";
import { type CourseFilterCopy, emptyStateCopy, fillCopy } from "./course_copy";

const copy: CourseFilterCopy = {
  allSpeakers: "All speakers",
  filterBySpeakerLanguage: "Filter stories by speaker language",
  noCourses: "No courses found.",
  noCoursesForQuery: "No courses found for “$query”.",
  noCoursesAmongSpeakers: "No courses found among $speaker speakers.",
  noCoursesForQueryAmongSpeakers:
    "No courses found for “$query” among $speaker speakers.",
};

test("fills every placeholder it knows", () => {
  assert.equal(fillCopy("$count stories", { count: "3" }), "3 stories");
  assert.equal(fillCopy("$a and $b", { a: "1", b: "2" }), "1 and 2");
});

test("leaves unknown placeholders alone", () => {
  assert.equal(
    fillCopy("$query in $unknown", { query: "abc" }),
    "abc in $unknown",
  );
});

test("picks one template per search and speaker combination", () => {
  assert.equal(emptyStateCopy(copy, { query: "" }), "No courses found.");
  assert.equal(
    emptyStateCopy(copy, { query: "Klingon" }),
    "No courses found for “Klingon”.",
  );
  assert.equal(
    emptyStateCopy(copy, { query: "", speaker: "English" }),
    "No courses found among English speakers.",
  );
  assert.equal(
    emptyStateCopy(copy, { query: "Klingon", speaker: "English" }),
    "No courses found for “Klingon” among English speakers.",
  );
});

test("ignores a query that is only whitespace", () => {
  assert.equal(
    emptyStateCopy(copy, { query: "   ", speaker: "English" }),
    "No courses found among English speakers.",
  );
});

test("lets a translation order the sentence its own way", () => {
  const german: CourseFilterCopy = {
    ...copy,
    noCoursesForQueryAmongSpeakers:
      "Keine Kurse für „$query“ bei $speaker-Sprechern.",
  };
  assert.equal(
    emptyStateCopy(german, { query: "Klingonisch", speaker: "Deutsch" }),
    "Keine Kurse für „Klingonisch“ bei Deutsch-Sprechern.",
  );
});
