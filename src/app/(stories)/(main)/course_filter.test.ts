import assert from "node:assert/strict";
import test from "node:test";
import { filterCourseGroups, getSourceLanguageOptions } from "./course_filter";

const groups = [
  {
    fromLanguageId: "english",
    fromLanguageShort: "en",
    fromLanguageName: "English",
    fromLanguageFlag: 0,
    fromLanguageFlagFile: undefined,
    labels: { storiesFor: "Stories for", nStoriesTemplate: "$count stories" },
    courses: [
      {
        id: 1,
        short: "es-en",
        name: "Español",
        count: 10,
        learningLanguage: { short: "es" },
      },
      {
        id: 2,
        short: "fr-en",
        name: "French",
        count: 8,
        learningLanguage: { short: "fr" },
      },
    ],
  },
  {
    fromLanguageId: "francais",
    fromLanguageShort: "fr",
    fromLanguageName: "Français",
    fromLanguageFlag: 17,
    labels: {
      storiesFor: "Histoires pour",
      nStoriesTemplate: "$count histoires",
    },
    courses: [
      {
        id: 3,
        short: "de-fr",
        name: "Allemand",
        count: 5,
        learningLanguage: { short: "de" },
      },
      {
        id: 4,
        short: "es-fr",
        name: "Espagnol",
        count: 7,
        learningLanguage: { short: "es" },
      },
    ],
  },
];

test("returns every group for a blank query", () => {
  assert.equal(filterCourseGroups(groups, "   "), groups);
});

test("matches course names without case or accents", () => {
  const result = filterCourseGroups(groups, "ESPANOL");

  assert.deepEqual(
    result.map((group) => group.courses.map((course) => course.name)),
    [["Español"]],
  );
});

test("matches course codes and source-language names", () => {
  assert.deepEqual(
    filterCourseGroups(groups, "de-fr").flatMap((group) => group.courses),
    [groups[1].courses[0]],
  );
  assert.deepEqual(
    filterCourseGroups(groups, "francais").flatMap((group) => group.courses),
    groups[1].courses,
  );
});

test("matches queries that combine course and source-language names", () => {
  assert.deepEqual(
    filterCourseGroups(groups, "French English").flatMap(
      (group) => group.courses,
    ),
    [groups[0].courses[1]],
  );
});

test("removes groups with no matching courses", () => {
  assert.deepEqual(filterCourseGroups(groups, "Klingon"), []);
});

test("filters by source language, alone and with a search query", () => {
  assert.deepEqual(
    filterCourseGroups(groups, "", { sourceLanguageShort: "en" }),
    [groups[0]],
  );
  assert.deepEqual(
    filterCourseGroups(groups, "French", { sourceLanguageShort: "en" }),
    [{ ...groups[0], courses: [groups[0].courses[1]] }],
  );
  assert.deepEqual(
    filterCourseGroups(groups, "French", { sourceLanguageShort: "fr" }),
    [],
  );
});

test("lists each source language once, in page order, skipping missing codes", () => {
  const withDuplicateAndMissing = [
    { ...groups[0], fromLanguageShort: "" },
    ...groups,
    { ...groups[0], fromLanguageId: "english-again" },
  ];

  assert.deepEqual(getSourceLanguageOptions(withDuplicateAndMissing), [
    { value: "en", label: "English", flag: 0, flagFile: undefined },
    { value: "fr", label: "Français", flag: 17, flagFile: undefined },
  ]);
});
