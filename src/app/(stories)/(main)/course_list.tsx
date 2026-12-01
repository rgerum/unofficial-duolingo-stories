"use client";

import { api } from "@convex/_generated/api";
import { type Preloaded, usePreloadedQuery } from "convex/react";
import CourseBrowser from "./course_browser";

export default function CourseList({
  preloadedLandingData,
}: {
  preloadedLandingData: Preloaded<typeof api.landing.getPublicLandingPageData>;
}) {
  const landingData = usePreloadedQuery(preloadedLandingData);

  return <CourseBrowser groups={landingData.groups} copy={landingData.copy} />;
}
