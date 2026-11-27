import {
  buildBreadcrumb,
  keyFromPath,
  normalizePath,
  sortEntries,
  type Entry,
} from "./lib";
import { renderListing, renderNotFound } from "./render";

interface Env {
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  SITE_TITLE?: string;
  BUCKET_NAME?: string;
}

const CACHE_SECONDS = 30 * 60; // 30 minutes

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
};

async function listAll(
  bucket: R2Bucket,
  prefix: string,
): Promise<{ objects: R2Object[]; prefixes: string[] }> {
  const objects: R2Object[] = [];
  const prefixes = new Set<string>();
  let cursor: string | undefined;

  do {
    const result = await bucket.list({
      prefix,
      delimiter: "/",
      cursor,
      limit: 1000,
    });

    objects.push(...result.objects);

    for (const delimitedPrefix of result.delimitedPrefixes ?? []) {
      prefixes.add(delimitedPrefix);
    }

    cursor = result.truncated ? result.cursor : undefined;
  } while (cursor);

  return { objects, prefixes: [...prefixes] };
}

function toEntries(
  prefix: string,
  objects: R2Object[],
  prefixes: string[],
): Entry[] {
  const entries: Entry[] = [];

  for (const delimitedPrefix of prefixes) {
    if (!delimitedPrefix.startsWith(prefix)) continue;

    const name = delimitedPrefix.slice(prefix.length).replace(/\/$/, "");
    if (!name) continue;

    entries.push({
      type: "dir",
      name,
      key: delimitedPrefix.replace(/\/$/, ""),
    });
  }

  for (const object of objects) {
    // Skip directory marker objects such as `foo/`.
    if (object.key === prefix) continue;
    if (!object.key.startsWith(prefix)) continue;

    const name = object.key.slice(prefix.length);
    // With `delimiter: "/"`, objects are direct children, but guard anyway.
    if (!name || name.includes("/")) continue;

    entries.push({
      type: "file",
      name,
      key: object.key,
      size: object.size,
    });
  }

  return sortEntries(entries);
}

function downloadResponse(object: R2ObjectBody, key: string): Response {
  const headers = new Headers();

  object.writeHttpMetadata(headers);

  const filename = key.split("/").pop() || "download";
  const asciiFilename = filename.replace(/["\\]/g, "_");

  headers.set(
    "Content-Disposition",
    `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(
      filename,
    )}`,
  );
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", `private, max-age=${CACHE_SECONDS}`);

  return new Response(object.body, { headers });
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      ...HTML_HEADERS,
      "Cache-Control":
        status === 200
          ? `public, max-age=${CACHE_SECONDS}`
          : "no-store",
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const url = new URL(request.url);
    const normalizedPath = normalizePath(url.pathname);

    // Static assets (CSS lives in ./public and is served by Workers Assets).
    if (normalizedPath === "/styles.css") {
      return env.ASSETS.fetch(request);
    }

    const key = keyFromPath(normalizedPath);
    const siteTitle = env.SITE_TITLE || "R2 Download Portal";

    // If the path points to an existing object, serve it as a download.
    if (key !== "") {
      const object = await env.BUCKET.get(key);

      if (object) {
        return downloadResponse(object, key);
      }
    }

    // Otherwise treat the path as a directory prefix and list its contents.
    const prefix = key === "" ? "" : `${key}/`;
    const { objects, prefixes } = await listAll(env.BUCKET, prefix);

    if (key !== "" && objects.length === 0 && prefixes.length === 0) {
      return htmlResponse(
        renderNotFound(siteTitle, normalizedPath, env.BUCKET_NAME),
        404,
      );
    }

    const entries = toEntries(prefix, objects, prefixes);

    return htmlResponse(
      renderListing({
        siteTitle,
        bucketName: env.BUCKET_NAME,
        currentPath: normalizedPath,
        entries,
      }),
    );
  },
};

// Keep the breadcrumb helper referenced for consumers that import from the
// worker entrypoint (useful for tests/tools).
export { buildBreadcrumb };
