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

test("keeps only the stories for the selected source languages", () => {
  const result = filterCourseGroups(groups, "", {
    sourceLanguageShort: "en",
  });

  assert.deepEqual(result, [groups[0]]);
});

test("combines the source filter with the search query", () => {
  assert.deepEqual(
    filterCourseGroups(groups, "French", { sourceLanguageShort: "en" }),
    [{ ...groups[0], courses: [groups[0].courses[1]] }],
  );
  assert.deepEqual(
    filterCourseGroups(groups, "French", { sourceLanguageShort: "fr" }),
    [],
  );
});

test("lists each source language once, in page order", () => {
  assert.deepEqual(getSourceLanguageOptions(groups), [
    { value: "en", label: "English", flag: 0, flagFile: undefined },
    { value: "fr", label: "Français", flag: 17, flagFile: undefined },
  ]);
});

test("carries the source flag file for custom flags", () => {
  const withCustomFlag = [
    {
      ...groups[1],
      fromLanguageShort: "gsw",
      fromLanguageFlagFile: "flag_gsw.svg",
    },
  ];

  assert.deepEqual(getSourceLanguageOptions(withCustomFlag), [
    { value: "gsw", label: "Français", flag: 17, flagFile: "flag_gsw.svg" },
  ]);
});

test("filters by the group's source code, not by its course shorts", () => {
  const group = {
    ...groups[0],
    courses: [
      {
        id: 1,
        short: "ko-no-en",
        name: "Korean",
        count: 1,
        learningLanguage: { short: "ko" },
      },
    ],
  };

  assert.deepEqual(getSourceLanguageOptions([group]), [
    { value: "en", label: "English", flag: 0, flagFile: undefined },
  ]);
  assert.deepEqual(
    filterCourseGroups([group], "", { sourceLanguageShort: "en" }),
    [group],
  );
  assert.deepEqual(
    filterCourseGroups([group], "", { sourceLanguageShort: "ko-no" }),
    [],
  );
});

test("keeps source codes that contain a hyphen", () => {
  const portuguese = [
    {
      fromLanguageId: "portugues",
      fromLanguageShort: "pt-PT",
      fromLanguageName: "Português (Portugal)",
      labels: { storiesFor: "Histórias para", nStoriesTemplate: "$count" },
      courses: [
        {
          id: 1,
          short: "brq-pt-PT",
          name: "Mirandês",
          count: 2,
          learningLanguage: { short: "brq" },
        },
        {
          id: 2,
          short: "gl-pt-PT",
          name: "Galego",
          count: 4,
          learningLanguage: { short: "gl" },
        },
      ],
    },
  ];

  assert.deepEqual(
    getSourceLanguageOptions(portuguese).map((option) => option.value),
    ["pt-PT"],
  );
  assert.deepEqual(
    filterCourseGroups(portuguese, "", { sourceLanguageShort: "pt-PT" }),
    portuguese,
  );
});

test("skips groups without a source short code", () => {
  const withoutCodes = [
    {
      fromLanguageId: "unknown",
      fromLanguageShort: "",
      fromLanguageName: "Unknown",
      labels: {
        storiesFor: "Stories for",
        nStoriesTemplate: "$count stories",
      },
      courses: [
        {
          id: 1,
          short: "es",
          name: "Español",
          count: 1,
          learningLanguage: { short: "es" },
        },
      ],
    },
    ...groups,
  ];

  assert.deepEqual(getSourceLanguageOptions(withoutCodes), [
    { value: "en", label: "English", flag: 0, flagFile: undefined },
    { value: "fr", label: "Français", flag: 17, flagFile: undefined },
  ]);
  assert.deepEqual(
    filterCourseGroups(withoutCodes, "", { sourceLanguageShort: "en" }),
    [groups[0]],
  );
});
