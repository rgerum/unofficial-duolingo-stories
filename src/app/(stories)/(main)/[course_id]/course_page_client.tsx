"use client";

import React from "react";
import { api } from "@convex/_generated/api";
import { Preloaded, usePreloadedQuery, useQuery } from "convex/react";
import Header from "../header";
import StoryButton from "./story_button";
import get_localisation_func from "@/lib/get_localisation_func";
import ContributorList, {
  ContributorAvatar,
} from "@/components/ContributorList";
import Switch from "@/components/ui/switch";
import { hasNoAudioCourseTag } from "@/lib/course-tags";
import CourseInterestCard from "./course_interest_card";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

function SetTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="col-[1/-1] w-full overflow-x-hidden text-center text-[calc(27/16*1rem)] font-bold flex before:flex-1 after:flex-1 items-center before:relative before:right-4 before:-ml-1/2 before:inline-block before:h-[2px] before:w-1/2 before:align-middle before:bg-[var(--overview-hr)] before:content-[''] after:relative after:left-4 after:-mr-1/2 after:inline-block after:h-[2px] after:w-1/2 after:align-middle after:bg-[var(--overview-hr)] after:content-[''] max-[480px]:text-[calc(22/16*1rem)]">
      {children}
    </div>
  );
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

type CourseContributor = {
  legacyUserId: number;
  name: string;
  image: string | null;
  discordLinked: boolean;
};

const MAX_STACKED_AVATARS = 3;

function ContributorGroup({
  label,
  children,
}: {
  label: React.ReactNode | null;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-3 last-of-type:mb-0">
      {label ? (
        <h3 className="mb-2 text-[13px] font-bold tracking-wide text-[var(--title-color-dim)] uppercase">
          {label}
        </h3>
      ) : null}
      {children}
    </div>
  );
}

function Contributors({
  contributors,
  contributorsPast,
  localization,
}: {
  contributors: CourseContributor[];
  contributorsPast: CourseContributor[];
  localization: ReturnType<typeof get_localisation_func>;
}) {
  const sameContributor = (a: CourseContributor, b: CourseContributor) =>
    a.legacyUserId === b.legacyUserId && a.name === b.name;
  const dedupe = (list: CourseContributor[]) =>
    list.filter(
      (contributor, index) =>
        index ===
        list.findIndex((other) => sameContributor(other, contributor)),
    );
  const active = dedupe(contributors);
  const past = dedupe(contributorsPast).filter(
    (contributor) =>
      !active.some((other) => sameContributor(other, contributor)),
  );
  const allContributors = [...active, ...past];

  const count = allContributors.length;
  if (count === 0) return null;

  // Show up to three faces; past that, two faces and a "+N" bubble so the
  // stack never gets wider than three avatars.
  const stacked =
    count > MAX_STACKED_AVATARS
      ? allContributors.slice(0, MAX_STACKED_AVATARS - 1)
      : allContributors;
  const hiddenCount = count - stacked.length;

  // Names joined with commas and a "+N" overflow, so the line needs no
  // language-specific "and" / "more".
  const namedCount = count > MAX_STACKED_AVATARS ? 2 : count;
  const names =
    allContributors
      .slice(0, namedCount)
      .map((contributor) => contributor.name)
      .join(", ") + (count > namedCount ? ` +${count - namedCount}` : "");

  const heading =
    count === 1
      ? (localization("course_page_translator") ?? "Volunteer translator")
      : (localization("course_page_translators", { $count: `${count}` }) ??
        `${count} volunteer translators`);

  // Collapsed by default so the story sets start on the first screen. The
  // faces and the heading still tell learners that people translated this
  // course; the full list opens in place.
  return (
    <details className="group mx-auto mb-6 max-w-[720px]">
      <summary className="mx-auto flex w-fit max-w-full cursor-pointer list-none items-center gap-3 rounded-2xl py-1.5 pr-3 pl-1.5 select-none hover:bg-[var(--body-background-faint)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--link-blue)] [&::-webkit-details-marker]:hidden">
        <span className="flex shrink-0" aria-hidden="true">
          {stacked.map((contributor, index) => (
            <ContributorAvatar
              key={`${contributor.legacyUserId}-${contributor.name}`}
              contributor={contributor}
              size="sm"
              className={`shadow-[0_0_0_2px_var(--body-background)] ${index > 0 ? "-ml-2.5" : ""}`}
            />
          ))}
          {hiddenCount > 0 ? (
            <span className="-ml-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--body-background-faint)] text-[12px] font-bold text-[var(--text-color-dim)] shadow-[0_0_0_2px_var(--body-background)]">
              +{hiddenCount}
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-col text-left leading-[1.3]">
          <span className="truncate text-[15px] font-bold">{heading}</span>
          <span className="truncate text-[14px] text-[var(--text-color-dim)]">
            {names}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.4}
          className="h-3.5 w-3.5 shrink-0 text-[var(--title-color-dim)] transition-[rotate] group-open:rotate-180 motion-reduce:transition-none"
        >
          <path d="M5 8l5 5 5-5" />
        </svg>
      </summary>
      <div className="mt-3 rounded-2xl bg-[var(--body-background-faint)] p-4">
        {active.length > 0 ? (
          <ContributorGroup
            label={
              past.length > 0
                ? (localization("course_page_contributors_active") ?? "Active")
                : null
            }
          >
            <ContributorList contributors={active} size="md" />
          </ContributorGroup>
        ) : null}
        {past.length > 0 ? (
          <ContributorGroup
            label={
              localization("course_page_contributors_past") ??
              "Past contributors"
            }
          >
            <ContributorList contributors={past} size="sm" muted />
          </ContributorGroup>
        ) : null}
        <p className="mt-4 border-t border-[var(--overview-hr)] pt-3 text-[14px] text-[var(--text-color-dim)] [&_a]:font-bold [&_a]:text-[var(--link-blue)]">
          {localization("course_page_contributors_invite", {}, [
            "https://discord.gg/4NGVScARR3",
          ]) ?? (
            <>
              Every story here was translated and checked by volunteers. Want to
              help?{" "}
              <a
                href="https://discord.gg/4NGVScARR3"
                target="_blank"
                rel="noreferrer"
              >
                Join us on Discord
              </a>
            </>
          )}
        </p>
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
        <Contributors
          contributors={course.contributors}
          contributorsPast={course.contributors_past}
          localization={localization}
        />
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
