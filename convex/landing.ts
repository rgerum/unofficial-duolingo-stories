import { query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { courseContributorValidator } from "./lib/courseContributors";
import { listPublicCourseStories } from "./lib/publicCourseStories";

const courseListItemValidator = v.object({
  id: v.number(),
  short: v.string(),
  name: v.string(),
  count: v.number(),
  about: v.string(),
  tags: v.array(v.string()),
  publicSince: v.optional(v.number()),
  from_language: v.number(),
  fromLanguageId: v.id("languages"),
  from_language_name: v.string(),
  learning_language: v.number(),
  learningLanguageId: v.id("languages"),
  learning_language_name: v.string(),
});

const landingCourseItemValidator = v.object({
  id: v.number(),
  short: v.string(),
  name: v.string(),
  count: v.number(),
  learningLanguage: v.object({
    id: v.id("languages"),
    short: v.string(),
    flag: v.optional(v.union(v.number(), v.string())),
    flag_file: v.optional(v.string()),
  }),
});

const landingGroupValidator = v.object({
  fromLanguageId: v.id("languages"),
  fromLanguageShort: v.string(),
  fromLanguageName: v.string(),
  fromLanguageFlag: v.optional(v.union(v.number(), v.string())),
  fromLanguageFlagFile: v.optional(v.string()),
  labels: v.object({
    storiesFor: v.string(),
    nStoriesTemplate: v.string(),
  }),
  courses: v.array(landingCourseItemValidator),
});

// Page-level text for the source-language filter. Like `stories_for`, each
// string comes from the `localizations` table and falls back to English, so
// wording and translations live in data rather than in the component.
const landingCopyValidator = v.object({
  allSpeakers: v.string(),
  filterBySpeakerLanguage: v.string(),
  noCourses: v.string(),
  noCoursesForQuery: v.string(),
  noCoursesAmongSpeakers: v.string(),
  noCoursesForQueryAmongSpeakers: v.string(),
});

const landingPageDataValidator = v.object({
  stats: v.object({
    courseCount: v.number(),
    storyCount: v.number(),
  }),
  copy: landingCopyValidator,
  groups: v.array(landingGroupValidator),
});

type LandingCourseItem = {
  id: number;
  short: string;
  name: string;
  count: number;
  learningLanguage: {
    id: Id<"languages">;
    short: string;
    flag: number | string | undefined;
    flag_file: string | undefined;
  };
};

type LandingGroup = {
  fromLanguageId: Id<"languages">;
  fromLanguageShort: string;
  fromLanguageName: string;
  fromLanguageFlag: number | string | undefined;
  fromLanguageFlagFile: string | undefined;
  labels: {
    storiesFor: string;
    nStoriesTemplate: string;
  };
  courses: LandingCourseItem[];
};

export const getPublicCourseList = query({
  args: {},
  returns: v.array(courseListItemValidator),
  handler: async (ctx) => {
    const courses = await ctx.db
      .query("courses")
      .withIndex("by_public", (q) => q.eq("public", true))
      .collect();

    const languageIds = new Set<Id<"languages">>();
    for (const course of courses) {
      languageIds.add(course.fromLanguageId);
      languageIds.add(course.learningLanguageId);
    }
    const languageRows = await Promise.all(
      Array.from(languageIds).map(async (languageId) => ({
        languageId,
        language: await ctx.db.get(languageId),
      })),
    );
    const legacyLanguageIdByConvexId = new Map<Id<"languages">, number>();
    const languageNameByConvexId = new Map<Id<"languages">, string>();
    for (const row of languageRows) {
      if (!row.language) continue;
      legacyLanguageIdByConvexId.set(row.languageId, row.language.legacyId);
      languageNameByConvexId.set(row.languageId, row.language.name);
    }

    return courses
      .map((course) => {
        if (!course.short) return null;

        const fromLanguageName =
          languageNameByConvexId.get(course.fromLanguageId) ?? "";
        const learningLanguageName =
          languageNameByConvexId.get(course.learningLanguageId) ?? "";

        return {
          id: course.legacyId,
          short: course.short,
          name:
            course.name && course.name.trim().length > 0
              ? course.name
              : learningLanguageName,
          count: course.count ?? 0,
          about: course.about ?? "",
          tags: course.tags ?? [],
          publicSince: course.publicSince,
          from_language:
            legacyLanguageIdByConvexId.get(course.fromLanguageId) ?? 0,
          fromLanguageId: course.fromLanguageId as Id<"languages">,
          from_language_name: fromLanguageName,
          learning_language:
            legacyLanguageIdByConvexId.get(course.learningLanguageId) ?? 0,
          learningLanguageId: course.learningLanguageId as Id<"languages">,
          learning_language_name: learningLanguageName,
        };
      })
      .filter(
        (
          course,
        ): course is {
          id: number;
          short: string;
          name: string;
          count: number;
          about: string;
          tags: string[];
          publicSince: number | undefined;
          from_language: number;
          fromLanguageId: Id<"languages">;
          from_language_name: string;
          learning_language: number;
          learningLanguageId: Id<"languages">;
          learning_language_name: string;
        } => course !== null,
      )
      .sort((a, b) => {
        const fromCmp = a.from_language_name.localeCompare(
          b.from_language_name,
        );
        if (fromCmp !== 0) return fromCmp;
        return a.name.localeCompare(b.name);
      });
  },
});

export const getPublicLandingPageData = query({
  args: {},
  returns: landingPageDataValidator,
  handler: async (ctx) => {
    const courses = await ctx.db
      .query("courses")
      .withIndex("by_public", (q) => q.eq("public", true))
      .collect();

    const englishLanguage = await ctx.db
      .query("languages")
      .withIndex("by_short", (q) => q.eq("short", "en"))
      .unique();

    const languageIds = new Set<Id<"languages">>();
    for (const course of courses) {
      languageIds.add(course.fromLanguageId);
      languageIds.add(course.learningLanguageId);
    }
    if (englishLanguage?._id) {
      languageIds.add(englishLanguage._id);
    }

    const languageRows = await Promise.all(
      Array.from(languageIds).map(async (languageId) => ({
        languageId,
        language: await ctx.db.get(languageId),
      })),
    );
    const languageById = new Map<
      Id<"languages">,
      (typeof languageRows)[number]["language"]
    >();
    for (const row of languageRows) {
      if (!row.language) continue;
      languageById.set(row.languageId, row.language);
    }

    const englishRows = englishLanguage
      ? await ctx.db
          .query("localizations")
          .withIndex("by_language_id_and_tag", (q) =>
            q.eq("languageId", englishLanguage._id),
          )
          .collect()
      : [];
    const englishLocalization = new Map<string, string>();
    for (const row of englishRows) {
      if (!row.tag || !row.text) continue;
      englishLocalization.set(row.tag, row.text);
    }

    // The filter is one control for the whole page, so its copy follows the
    // page's UI language (English, as elsewhere in the homepage chrome)
    // instead of a single group's language.
    const copy = {
      allSpeakers: englishLocalization.get("all_speakers") ?? "All speakers",
      filterBySpeakerLanguage:
        englishLocalization.get("filter_by_speaker_language") ??
        "Filter stories by speaker language",
      noCourses: englishLocalization.get("no_courses") ?? "No courses found.",
      noCoursesForQuery:
        englishLocalization.get("no_courses_for_query") ??
        "No courses found for “$query”.",
      noCoursesAmongSpeakers:
        englishLocalization.get("no_courses_among_speakers") ??
        "No courses found among $speaker speakers.",
      noCoursesForQueryAmongSpeakers:
        englishLocalization.get("no_courses_for_query_among_speakers") ??
        "No courses found for “$query” among $speaker speakers.",
    };

    const fromLanguageIds = Array.from(
      new Set(courses.map((course) => course.fromLanguageId)),
    );
    const localizationByFromLanguageId = new Map<
      Id<"languages">,
      Map<string, string>
    >();
    await Promise.all(
      fromLanguageIds.map(async (fromLanguageId) => {
        const targetRows =
          englishLanguage?._id === fromLanguageId
            ? englishRows
            : await ctx.db
                .query("localizations")
                .withIndex("by_language_id_and_tag", (q) =>
                  q.eq("languageId", fromLanguageId),
                )
                .collect();
        const merged = new Map<string, string>(englishLocalization);
        for (const row of targetRows) {
          if (!row.tag || !row.text) continue;
          merged.set(row.tag, row.text);
        }
        localizationByFromLanguageId.set(fromLanguageId, merged);
      }),
    );

    const coursesByFromLanguageId = new Map<
      Id<"languages">,
      LandingCourseItem[]
    >();
    for (const course of courses) {
      if (!course.short) continue;
      const fromLanguage = languageById.get(course.fromLanguageId);
      const learningLanguage = languageById.get(course.learningLanguageId);
      if (!fromLanguage || !learningLanguage) continue;

      const mappedCourse = {
        id: course.legacyId,
        short: course.short,
        name:
          course.name && course.name.trim().length > 0
            ? course.name
            : learningLanguage.name,
        count: course.count ?? 0,
        learningLanguage: {
          id: course.learningLanguageId as Id<"languages">,
          short: learningLanguage.short,
          flag: learningLanguage.flag,
          flag_file: learningLanguage.flag_file,
        },
      };

      const list = coursesByFromLanguageId.get(course.fromLanguageId) ?? [];
      list.push(mappedCourse);
      coursesByFromLanguageId.set(course.fromLanguageId, list);
    }

    for (const [, groupCourses] of coursesByFromLanguageId) {
      groupCourses.sort((a, b) => a.name.localeCompare(b.name));
    }

    const englishGroup = englishLanguage?._id
      ? coursesByFromLanguageId.get(englishLanguage._id)
        ? [englishLanguage._id]
        : []
      : [];
    const otherGroupIds = Array.from(coursesByFromLanguageId.keys())
      .filter((languageId) => languageId !== englishLanguage?._id)
      .sort((a, b) => {
        const nameA = languageById.get(a)?.name ?? "";
        const nameB = languageById.get(b)?.name ?? "";
        return nameA.localeCompare(nameB);
      });
    const orderedGroupIds = [...englishGroup, ...otherGroupIds];

    const groups = orderedGroupIds
      .map((fromLanguageId) => {
        const fromLanguage = languageById.get(fromLanguageId);
        const coursesInGroup =
          coursesByFromLanguageId.get(fromLanguageId) ?? [];
        if (!fromLanguage || coursesInGroup.length === 0) return null;
        const localization = localizationByFromLanguageId.get(fromLanguageId);

        return {
          fromLanguageId,
          fromLanguageShort: fromLanguage.short,
          fromLanguageName: fromLanguage.name,
          fromLanguageFlag: fromLanguage.flag,
          fromLanguageFlagFile: fromLanguage.flag_file,
          labels: {
            storiesFor: localization?.get("stories_for") ?? "Stories for",
            nStoriesTemplate:
              localization?.get("n_stories") ?? "$count stories",
          },
          courses: coursesInGroup,
        };
      })
      .filter((group): group is LandingGroup => group !== null);

    let storyCount = 0;
    for (const group of groups) {
      for (const course of group.courses) {
        storyCount += course.count;
      }
    }

    return {
      stats: {
        courseCount: groups.reduce(
          (count, group) => count + group.courses.length,
          0,
        ),
        storyCount,
      },
      copy,
      groups,
    };
  },
});

const publicStoryListItemValidator = v.object({
  id: v.number(),
  name: v.string(),
  course_id: v.number(),
  image: v.string(),
  set_id: v.number(),
  set_index: v.number(),
  active: v.string(),
  gilded: v.string(),
  active_lip: v.string(),
  gilded_lip: v.string(),
  // Millisecond timestamps used for sitemap <lastmod>.
  change_date: v.optional(v.number()),
  date_published: v.optional(v.number()),
});

const localizationEntryValidator = v.object({
  tag: v.string(),
  text: v.string(),
});

const publicCoursePageValidator = v.union(
  v.object({
    ...courseListItemValidator.fields,
    // Flag identifiers for the learning language, used by the mobile
    // next-story widget (which renders the flag server-side as a PNG).
    learning_language_short: v.string(),
    learning_language_flag: v.optional(v.union(v.number(), v.string())),
    learning_language_flag_file: v.optional(v.string()),
    contributors: v.array(courseContributorValidator),
    contributors_past: v.array(courseContributorValidator),
    stories: v.array(publicStoryListItemValidator),
    localization: v.array(localizationEntryValidator),
  }),
  v.null(),
);

export const getPublicCoursePageData = query({
  args: {
    short: v.string(),
  },
  returns: publicCoursePageValidator,
  handler: async (ctx, args) => {
    const course = await ctx.db
      .query("courses")
      .withIndex("by_short", (q) => q.eq("short", args.short))
      .unique();
    if (!course || !course.public || !course.short) return null;

    const languageRows = await Promise.all([
      ctx.db.get(course.fromLanguageId),
      ctx.db.get(course.learningLanguageId),
    ]);
    const fromLanguage = languageRows[0];
    const learningLanguage = languageRows[1];
    const legacyFromLanguageId = fromLanguage?.legacyId ?? 0;
    const legacyLearningLanguageId = learningLanguage?.legacyId ?? 0;
    const fromLanguageName = fromLanguage?.name ?? "";
    const learningLanguageName = learningLanguage?.name ?? "";

    const publicStories = await listPublicCourseStories(ctx, course._id);

    const englishLanguage = await ctx.db
      .query("languages")
      .withIndex("by_short", (q) => q.eq("short", "en"))
      .unique();
    const englishRows = englishLanguage
      ? await ctx.db
          .query("localizations")
          .withIndex("by_language_id_and_tag", (q) =>
            q.eq("languageId", englishLanguage._id),
          )
          .collect()
      : [];
    const targetRows =
      !fromLanguage || fromLanguage._id === englishLanguage?._id
        ? englishRows
        : await ctx.db
            .query("localizations")
            .withIndex("by_language_id_and_tag", (q) =>
              q.eq("languageId", fromLanguage._id),
            )
            .collect();
    const localizationMap = new Map<string, string>();
    for (const row of englishRows) {
      if (!row.tag || !row.text) continue;
      localizationMap.set(row.tag, row.text);
    }
    for (const row of targetRows) {
      if (!row.tag || !row.text) continue;
      localizationMap.set(row.tag, row.text);
    }

    // `listPublicCourseStories` already applied the public filter and sorted
    // by (set_id, set_index).
    const mappedStories = publicStories.map(
      ({ story, legacyId, image, set_id, set_index }) => ({
        id: legacyId,
        name: story.name,
        course_id: course.legacyId,
        image: image.legacyId,
        set_id,
        set_index,
        active: image.active,
        gilded: image.gilded,
        active_lip: image.active_lip,
        gilded_lip: image.gilded_lip,
        change_date: story.change_date,
        date_published: story.date_published,
      }),
    );
    const contributorLists = {
      contributors: course.contributorDetails ?? [],
      contributors_past: course.contributorDetailsPast ?? [],
    };

    return {
      id: course.legacyId,
      short: course.short,
      name:
        course.name && course.name.trim().length > 0
          ? course.name
          : learningLanguageName,
      count: course.count ?? 0,
      about: course.about ?? "",
      tags: course.tags ?? [],
      // publicSince is intentionally NOT returned here: no public UI shows it
      // (old courses have no value, so a visible date would look inconsistent).
      // It stays in getPublicCourseList as data-only for the Control Center.
      from_language: legacyFromLanguageId,
      fromLanguageId: course.fromLanguageId as Id<"languages">,
      from_language_name: fromLanguageName,
      learning_language: legacyLearningLanguageId,
      learningLanguageId: course.learningLanguageId as Id<"languages">,
      learning_language_name: learningLanguageName,
      learning_language_short: learningLanguage?.short ?? "",
      learning_language_flag: learningLanguage?.flag,
      learning_language_flag_file: learningLanguage?.flag_file ?? undefined,
      contributors: contributorLists.contributors,
      contributors_past: contributorLists.contributors_past,
      stories: mappedStories,
      localization: Array.from(localizationMap.entries()).map(
        ([tag, text]) => ({
          tag,
          text,
        }),
      ),
    };
  },
});
