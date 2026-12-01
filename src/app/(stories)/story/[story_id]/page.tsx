import React, { Suspense } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import StoryWrapper from "./story_wrapper";
import { get_story, get_story_meta } from "./getStory";
import { get_story_cross_links } from "./getStoryCrossLinks";
import StoryTranscript from "./StoryTranscript";
import { getStoryDescription, getStoryTitle } from "./story_seo";
import LocalisationProvider from "@/components/LocalisationProvider";
import { get_course_data } from "../../(main)/get_course_data";
import { preload_course_page_data } from "../../(main)/[course_id]/get_course_page_data";
import { preloadedQueryResult } from "convex/nextjs";

// parseInt would accept alias slugs like "1abc" and serve story 1's content
// at infinitely many crawlable URLs; only pure integer slugs may resolve.
function parseStoryId(slug: string) {
  if (!/^\d+$/.test(slug)) notFound();
  const story_id = Number(slug);
  if (!Number.isSafeInteger(story_id)) notFound();
  return story_id;
}

// Deleted stories 308 to their course page (when the course is public) so
// accumulated links keep working; unknown ids 404. Shared by generateMetadata
// and Page — generateMetadata runs first, so it must redirect too or the
// notFound there would win before Page gets a chance.
async function resolveStoryMeta(story_id: number) {
  const storyMeta = await get_story_meta(story_id);
  if (storyMeta && "deleted" in storyMeta) {
    if (storyMeta.coursePublic && storyMeta.courseShort) {
      permanentRedirect(`/${storyMeta.courseShort}`);
    }
    notFound();
  }
  if (!storyMeta) notFound();
  return storyMeta;
}

// Cache Components needs at least one real param to prerender the route.
// Every other story is rendered on its first visit and then served from the
// ISR cache.
// Unlisted params wait for the full static render instead of streaming the
// App Shell first, so notFound() and redirects keep their real status codes.
export const ensureStatic = "navigation";

// Reads params outside <Suspense>, which the dev-only instant-navigation check
// flags. Opt out like the other blocking routes; it doesn't change rendering.
export const instant = false;

export async function generateStaticParams() {
  // Some public courses have no listed stories yet, so take the first one
  // that does. Usually that's the first course.
  for (const course of await get_course_data()) {
    const coursePage = preloadedQueryResult(
      await preload_course_page_data(course.short),
    );
    const story = coursePage?.stories[0];
    if (story) return [{ story_id: String(story.id) }];
  }
  throw new Error("No public story found to prerender");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ story_id: string }>;
}) {
  const story_id = parseStoryId((await params).story_id);
  const story = await get_story(story_id);
  if (!story) {
    await resolveStoryMeta(story_id); // redirects deleted stories, else 404s
    notFound();
  }

  const title = getStoryTitle(story);
  const description = getStoryDescription(story);

  if (!story.public) {
    return {
      title,
      description,
      robots: { index: false, follow: false },
      // Explicit null: otherwise the story layout's site-root canonical is
      // inherited, and noindex pages would claim the homepage as canonical.
      alternates: { canonical: null },
      keywords: [story.learning_language_long, story.from_language_long],
      openGraph: {
        images: [
          `/api/og-story?title=${story.from_language_name}&image=${story.image}&name=${story.learning_language_long}`,
        ],
        type: "article",
        title,
        description,
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  }

  return {
    title,
    description,
    alternates: {
      canonical: `https://duostories.org/story/${story_id}`,
    },
    keywords: [story.learning_language_long, story.from_language_long],
    openGraph: {
      images: [
        `/api/og-story?title=${story.from_language_name}&image=${story.image}&name=${story.learning_language_long}`,
      ],
      url: `https://duostories.org/story/${story_id}`,
      type: "article",
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ story_id: string }>;
}) {
  const story_id = parseStoryId((await params).story_id);

  const story = await get_story(story_id);
  if (!story) {
    await resolveStoryMeta(story_id); // redirects deleted stories, else 404s
    notFound();
  }
  // Needs the course id to tag its cache entry, so it runs after the story.
  const crossLinks = await get_story_cross_links(story_id, story.course_id);

  // Home > Course > Story, so crawlers see where this page sits in the site
  // hierarchy. Only emitted for public courses (crossLinks is null otherwise).
  const breadcrumbs = crossLinks
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Duostories",
            item: "https://duostories.org",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: crossLinks.course.name,
            item: `https://duostories.org/${crossLinks.course.short}`,
          },
          {
            "@type": "ListItem",
            position: 3,
            // Despite the name, `from_language_name` is the story's own title
            // as written in the from-language (see `getStoryByLegacyId`, which
            // maps it from `story.name`) - not the language name.
            name: story.from_language_name,
            item: `https://duostories.org/story/${story.id}`,
          },
        ],
      }
    : null;

  return (
    <>
      {breadcrumbs ? (
        <script
          type="application/ld+json"
          // Course and story names are contributor-controlled; escape "<" so
          // no name can terminate this tag.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbs).replaceAll("<", "\\u003c"),
          }}
        />
      ) : null}
      <LocalisationProvider lang={story.from_language_id}>
        <style>{`
          [data-story-js-only="true"] { display: none; }
          [data-story-no-js="true"] { display: block; }
          html[data-story-js="true"] [data-story-js-only="true"] { display: block; }
          html[data-story-js="true"] [data-story-no-js="true"] { display: none; }
          html[data-story-js="true"] [data-story-future="true"] { display: none; }
        `}</style>
        <div data-story-no-js="true">
          <StoryTranscript story={story} crossLinks={crossLinks} />
        </div>
        <div data-story-js-only="true">
          <Suspense fallback={null}>
            <StoryWrapper
              story={story}
              crossLinks={crossLinks}
              //localization={localization}
            />
          </Suspense>
        </div>
      </LocalisationProvider>
    </>
  );
}
