"use client";

import React from "react";
import { api } from "@convex/_generated/api";
import { Preloaded, usePreloadedQuery, useQuery } from "convex/react";
import Header from "../header";
import StoryButton from "./story_button";
import get_localisation_func from "@/lib/get_localisation_func";
import ContributorList from "@/components/ContributorList";
import Switch from "@/components/ui/switch";
import { hasNoAudioCourseTag } from "@/lib/course-tags";
import CourseInterestCard from "./course_interest_card";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const setTitleClassName =
  "col-[1/-1] w-full overflow-x-hidden text-center text-[calc(27/16*1rem)] font-bold flex before:flex-1 after:flex-1 items-center before:relative before:right-4 before:-ml-1/2 before:inline-block before:h-[2px] before:w-1/2 before:align-middle before:bg-[var(--overview-hr)] before:content-[''] after:relative after:left-4 after:-mr-1/2 after:inline-block after:h-[2px] after:w-1/2 after:align-middle after:bg-[var(--overview-hr)] after:content-[''] max-[480px]:text-[calc(22/16*1rem)]";

function SetTitle({
  children,
  as: Tag = "div",
  className,
}: {
  children: React.ReactNode;
  as?: "div" | "summary";
  className?: string;
}) {
  return <Tag className={cn(setTitleClassName, className)}>{children}</Tag>;
}

function SetGrid({
  setId,
  setName,
  children,
}: {
  setId: number;
  setName: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ol
      id={`${setId}`}
      style={{ scrollMarginTop: "3.5rem" }}
      className="m-0 mx-auto grid max-w-[720px] list-none grid-cols-[repeat(auto-fill,clamp(140px,50%,180px))] justify-center justify-items-center p-0"
    >
      <SetTitle>{setName}</SetTitle>
      {children}
    </ol>
  );
}

function About({ about }: { about: string }) {
  if (!about) return <></>;
  return (
    <div className="mx-auto max-w-[720px]">
      <SetTitle>About</SetTitle>
      <p>{about}</p>
    </div>
  );
}

function Contributors({
  contributors,
  contributorsPast,
}: {
  contributors: Array<{
    legacyUserId: number;
    name: string;
    image: string | null;
    discordLinked: boolean;
  }>;
  contributorsPast: Array<{
    legacyUserId: number;
    name: string;
    image: string | null;
    discordLinked: boolean;
  }>;
}) {
  const allContributors = [...contributors, ...contributorsPast].filter(
    (contributor, index, list) =>
      index ===
      list.findIndex(
        (candidate) =>
          candidate.legacyUserId === contributor.legacyUserId &&
          candidate.name === contributor.name,
      ),
  );

  if (allContributors.length === 0) return null;

  // Collapsed by default so the story sets start on the first screen, which
  // matters most on phones, where a course with a dozen contributors used to
  // push the first story past the fold. The count keeps the credit visible.
  return (
    <details className="group mx-auto max-w-[720px]">
      <SetTitle
        as="summary"
        className="cursor-pointer list-none rounded-lg py-2 select-none hover:bg-[var(--body-background-faint)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)] [&::-webkit-details-marker]:hidden"
      >
        <span className="whitespace-nowrap">
          Contributors ({allContributors.length})
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          className="ml-2 h-4 w-4 shrink-0 text-[var(--title-color-dim)] transition-[rotate] group-open:rotate-180 motion-reduce:transition-none"
        >
          <path d="M5 8l5 5 5-5" />
        </svg>
      </SetTitle>
      <div className="mt-4">
        <ContributorList contributors={allContributors} size="md" />
      </div>
    </details>
  );
}

function NoNativeWarning() {
  return (
    <div className="mx-auto mt-4 mb-4 max-w-[720px] rounded-xl border border-yellow-700/50 bg-yellow-50 px-4 py-3 text-yellow-900">
      <p className="font-bold">Course quality note</p>
      <p className="mt-1">
        This course does not currently have a native speaker translator or
        proofreader, so some stories may not be 100% correct. If you are a
        native speaker and want to help improve this course, please join our{" "}
        <a
          className="underline underline-offset-2"
          href="https://discord.gg/4NGVScARR3"
          target="_blank"
          rel="noreferrer"
        >
          Discord server
        </a>
        .
      </p>
    </div>
  );
}

export default function CoursePageClient({
  course_id,
  preloadedCourse,
}: {
  course_id: string;
  preloadedCourse: Preloaded<typeof api.landing.getPublicCoursePageData>;
}) {
  const listeningStorageKey = React.useMemo(
    () => `course_listening_mode:${course_id}`,
    [course_id],
  );
  const [listeningMode, setListeningMode] = React.useState(false);
  const { data: session } = authClient.useSession();
  const isAdmin =
    (session?.user as { role?: string } | undefined)?.role === "admin";
  const course = usePreloadedQuery(preloadedCourse);
  const noAudioCourse = hasNoAudioCourseTag(course?.tags);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (noAudioCourse) {
      setListeningMode(false);
      window.localStorage.setItem(listeningStorageKey, "0");
      return;
    }
    setListeningMode(window.localStorage.getItem(listeningStorageKey) === "1");
  }, [listeningStorageKey, noAudioCourse]);

  const toggleListeningMode = React.useCallback(() => {
    if (noAudioCourse) return;
    setListeningMode((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(listeningStorageKey, next ? "1" : "0");
      }
      return next;
    });
  }, [listeningStorageKey, noAudioCourse]);

  const localizationMap = React.useMemo(() => {
    const data: Record<string, string> = {};
    for (const row of course?.localization ?? []) data[row.tag] = row.text;
    return data;
  }, [course]);
  const localization = React.useMemo(
    () => get_localisation_func(localizationMap),
    [localizationMap],
  );

  const doneStoryIds = useQuery(
    api.storyDone.getDoneStoryIdsForCurrentUserInCourse,
    { courseShort: course_id },
  );
  const doneMap = React.useMemo(() => {
    const done: Record<number, boolean> = {};
    for (const storyId of doneStoryIds ?? []) done[storyId] = true;
    return done;
  }, [doneStoryIds]);

  const storiesBySet = React.useMemo(() => {
    if (!course) return [];
    const grouped: Record<number, typeof course.stories> = {};
    for (const story of course.stories) {
      if (!grouped[story.set_id]) grouped[story.set_id] = [];
      grouped[story.set_id].push(story);
    }
    return Object.entries(grouped)
      .map(([setId, stories]) => ({
        setId: Number.parseInt(setId, 10),
        stories: stories.sort((a, b) => a.set_index - b.set_index),
      }))
      .sort((a, b) => a.setId - b.setId);
  }, [course]);
  if (!course) {
    return (
      <Header>
        <h1>Course not found.</h1>
      </Header>
    );
  }
  const rawTags = course.tags ?? [];
  const normalizedTags = rawTags.map((tag) => tag.trim().toLowerCase());
  const showNoNativeWarning = normalizedTags.includes("no-native");
  const completedAllStories =
    course.stories.length > 0 &&
    course.stories.every((story) => doneMap[story.id] === true);
  const languageName = course.name || course.learning_language_name;

  return (
    <>
      <Header>
        {/* course.name is the learning language's name in the course's own
            base language ("Inglese" on an Italian-based course); the English
            learning_language_name is only a fallback for courses without it. */}
        <h1>
          {localization("course_page_title", {
            $language: course.name || course.learning_language_name,
          }) ??
            `${course.name || course.learning_language_name} Duolingo Stories`}
        </h1>
        <p>
          {localization("course_page_sub_title", {
            $language: course.name || course.learning_language_name,
            $count: `${course.count}`,
          }) ??
            `Learn ${course.name || course.learning_language_name} with ${course.count} stories.`}
        </p>
        <p className="[&_a]:underline [&_a]:underline-offset-2">
          {localization("course_page_discuss", {}, [
            "https://discord.gg/4NGVScARR3",
            "/faq",
          ])}
        </p>
      </Header>
      <div>
        {showNoNativeWarning ? <NoNativeWarning /> : null}
        {!noAudioCourse ? (
          <div
            className="mx-auto mb-6 flex w-full max-w-[720px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--overview-hr)] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--overview-hr)]"
            role="button"
            tabIndex={0}
            aria-pressed={listeningMode}
            onClick={toggleListeningMode}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleListeningMode();
              }
            }}
          >
            <div>
              <div className="font-bold">Listening mode (skip questions)</div>
              <div className="text-[calc(13/16*1rem)] text-[var(--text-color-dim)]">
                Opens stories in autoplay and skips interactive questions.
              </div>
            </div>
            <div
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <Switch checked={listeningMode} onClick={toggleListeningMode} />
            </div>
          </div>
        ) : null}
        {course.about ? <About about={course.about} /> : null}
        <Contributors
          contributors={course.contributors}
          contributorsPast={course.contributors_past}
        />
        {isAdmin && course.stories.length > 0 ? (
          <div className="mx-auto mb-8 max-w-[720px] rounded-xl border border-[var(--overview-hr)] px-5 py-4">
            <h2 className="text-lg font-bold">Course vocabulary</h2>
            <p className="mt-1 text-[var(--text-color-dim)]">
              See how the course&apos;s unique word list grows from story to
              story.
            </p>
            <Link
              className="mt-3 inline-block font-bold text-[var(--link-color)] underline underline-offset-2"
              href={`/${course_id}/vocabulary`}
            >
              Explore vocabulary →
            </Link>
          </div>
        ) : null}
        {storiesBySet.map((set) => (
          <SetGrid
            key={set.setId}
            setId={set.setId}
            setName={
              localization("set_n", { $count: `${set.setId}` }) ??
              `Set ${set.setId}`
            }
          >
            {set.stories.map((story) => (
              <li key={story.id}>
                <StoryButton
                  story={story}
                  done={doneMap[story.id]}
                  listeningMode={listeningMode}
                />
              </li>
            ))}
          </SetGrid>
        ))}
        <CourseInterestCard
          courseShort={course_id}
          languageName={languageName}
          completedAll={completedAllStories}
        />
      </div>
    </>
  );
}
