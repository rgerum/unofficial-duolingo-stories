import type { StoryType } from "@/components/editor/story/syntax_parser_new";
import type { Audio } from "@/components/editor/story/syntax_parser_types";

const PUBLIC_BLOB_BASE_URL =
  "https://ptoqrnbx8ghuucmt.public.blob.vercel-storage.com/";

type AudioCheckItem = {
  url: string | null;
};

export type StoryAudioProblemCheckResult = {
  audioProblemCount: 0 | 1;
  expectedAudioCount: number;
  missingAudioCount: number;
  checkedUrlCount: number;
  failedUrlCount: number;
};

function getAudioUrl(audio: Audio | undefined) {
  if (!audio?.url) return null;
  if (audio.url.startsWith("blob:") || audio.url.startsWith("http")) {
    return audio.url;
  }
  return `${PUBLIC_BLOB_BASE_URL}${audio.url}`;
}

export function collectStoryLineAudioUrls(story: StoryType): (string | null)[] {
  const items: AudioCheckItem[] = [];
  for (const element of story.elements) {
    if (element.type === "HEADER") {
      items.push({ url: getAudioUrl(element.audio) });
      continue;
    }
    if (element.type === "LINE") {
      items.push({
        url: getAudioUrl(element.line.content.audio ?? element.audio),
      });
    }
  }
  return items.map((item) => item.url);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
) {
  if (timeoutMs <= 0) {
    throw new DOMException("Audio request timed out.", "AbortError");
  }
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function remainingTime(deadline: number) {
  return Math.max(0, deadline - Date.now());
}

function isHeadUnsupportedStatus(status: number) {
  return status === 405 || status === 501;
}

function shouldFallbackFromHeadError(error: unknown) {
  if (error instanceof Error && error.name === "AbortError") return false;
  return error instanceof TypeError;
}

async function canLoadAudioUrl(url: string) {
  const deadline = Date.now() + 10_000;
  let shouldTryGet = false;

  try {
    const headResponse = await fetchWithTimeout(
      url,
      { method: "HEAD", cache: "no-store" },
      remainingTime(deadline),
    );
    if (headResponse.ok) return true;
    shouldTryGet = isHeadUnsupportedStatus(headResponse.status);
  } catch (error) {
    shouldTryGet = shouldFallbackFromHeadError(error);
  }
  if (!shouldTryGet) return false;

  try {
    const getResponse = await fetchWithTimeout(
      url,
      {
        method: "GET",
        cache: "no-store",
        headers: { Range: "bytes=0-0" },
      },
      remainingTime(deadline),
    );
    return getResponse.ok;
  } catch {
    return false;
  }
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>,
  shouldStop?: (result: R) => boolean,
) {
  const results: R[] = [];
  let nextIndex = 0;
  let stopped = false;
  const workers = Array.from(
    { length: Math.min(concurrency, values.length) },
    async () => {
      while (!stopped && nextIndex < values.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        const result = await mapper(values[currentIndex]);
        results.push(result);
        if (shouldStop?.(result)) {
          stopped = true;
        }
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export type CheckStoryLineAudioOptions = {
  /** URLs already confirmed reachable in this editing session. */
  verifiedUrls?: Set<string>;
};

export async function checkStoryLineAudio(
  story: StoryType,
  options?: CheckStoryLineAudioOptions,
): Promise<StoryAudioProblemCheckResult> {
  const urls = collectStoryLineAudioUrls(story);
  const missingAudioCount = urls.filter((url) => !url).length;
  // A single missing audio line already makes audioProblemCount = 1, so skip
  // network HEAD requests for the remaining lines.
  if (missingAudioCount > 0) {
    return {
      audioProblemCount: 1,
      expectedAudioCount: urls.length,
      missingAudioCount,
      checkedUrlCount: 0,
      failedUrlCount: 0,
    };
  }

  const verifiedUrls = options?.verifiedUrls;
  const uniqueUrls = [
    ...new Set(urls.filter((url): url is string => Boolean(url))),
  ].filter((url) => !verifiedUrls?.has(url));

  const loadResults = await mapWithConcurrency(
    uniqueUrls,
    8,
    async (url) => {
      const ok = await canLoadAudioUrl(url);
      if (ok) verifiedUrls?.add(url);
      return ok;
    },
    (ok) => !ok,
  );
  const failedUrlCount = loadResults.filter((ok) => !ok).length;

  return {
    audioProblemCount: failedUrlCount > 0 ? 1 : 0,
    expectedAudioCount: urls.length,
    missingAudioCount,
    checkedUrlCount: loadResults.length,
    failedUrlCount,
  };
}
