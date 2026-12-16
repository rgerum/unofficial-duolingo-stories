import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { head } from "@vercel/blob";

const headers = {
  "Content-Type": "video/mp4",
  "Cache-Control": "private, no-store",
};
export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return new Response(null, { status: 404 });
  }

  // Let Blob serve the public recording directly, outside the function payload limit.
  if (process.env.VERCEL_ENV === "preview") {
    try {
      const video = await head("sign-language/VID-20261204-WA0001.mp4");
      return Response.redirect(video.url, 307);
    } catch {
      // The reader offers a local file picker if this preview has no store.
      return new Response(null, { status: 404 });
    }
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
