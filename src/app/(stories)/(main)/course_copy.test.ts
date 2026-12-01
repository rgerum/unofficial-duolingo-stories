import assert from "node:assert/strict";
import test from "node:test";
import { type CourseFilterCopy, emptyStateCopy } from "./course_copy";

const copy: CourseFilterCopy = {
  allSpeakers: "All speakers",
  filterBySpeakerLanguage: "Filter stories by speaker language",
  noCourses: "No courses found.",
  noCoursesForQuery: "No courses found for “$query”.",
  noCoursesAmongSpeakers: "No courses found among $speaker speakers.",
  noCoursesForQueryAmongSpeakers:
    "No courses found for “$query” among $speaker speakers.",
};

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
