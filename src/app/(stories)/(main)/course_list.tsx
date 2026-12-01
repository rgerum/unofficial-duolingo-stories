"use client";

import { api } from "@convex/_generated/api";
import { type Preloaded, usePreloadedQuery } from "convex/react";
import CourseBrowser from "./course_browser";
import { DEFAULT_COURSE_FILTER_COPY } from "./course_copy";

export default function CourseList({
  preloadedLandingData,
}: {
  preloadedLandingData: Preloaded<typeof api.landing.getPublicLandingPageData>;
}) {
  const landingData = usePreloadedQuery(preloadedLandingData);

  // `convex deploy --cmd` builds the site before it pushes the new functions,
  // so the prerender can hit a deployment that doesn't return `copy` yet.
  const copy = { ...DEFAULT_COURSE_FILTER_COPY, ...landingData.copy };

  return <CourseBrowser groups={landingData.groups} copy={copy} />;
}
