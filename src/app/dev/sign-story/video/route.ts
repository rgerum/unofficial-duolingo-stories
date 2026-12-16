import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { get } from "@vercel/blob";

const headers = {
  "Content-Type": "video/mp4",
  "Cache-Control": "private, no-store",
};
export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return new Response(null, { status: 404 });
  }

  // Configure this only for the protected preview branch. Never return a storage URL.
  const token = process.env.SIGN_STORY_BLOB_READ_WRITE_TOKEN;
  if (process.env.VERCEL_ENV === "preview" && token) {
    const video = await get("sign-story/good-morning.mp4", {
      access: "private",
      token,
    });
    if (video?.statusCode !== 200) return new Response(null, { status: 404 });
    return new Response(video.stream, { headers });
  }

  const host = new URL(request.url).hostname;
  if (
    process.env.NODE_ENV !== "development" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(host)
  ) {
    return new Response(null, { status: 404 });
  }
  try {
    const bytes = await readFile(join(process.cwd(), "tmp", "sign-story.mp4"));
    return new Response(bytes, {
      headers,
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
