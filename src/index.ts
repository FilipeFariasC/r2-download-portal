import { DEFAULT_LOCALE, resolveLocale, type Locale } from "./i18n";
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
  SITE_TITLE_EN?: string;
  SITE_TITLE_PT?: string;
  BUCKET_NAME?: string;
  BUCKET_NAME_EN?: string;
  BUCKET_NAME_PT?: string;
  OG_TITLE?: string;
  OG_TITLE_EN?: string;
  OG_TITLE_PT?: string;
  OG_SITE_NAME?: string;
  OG_SITE_NAME_EN?: string;
  OG_SITE_NAME_PT?: string;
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

function localizedName(
  locale: Locale,
  english: string | undefined,
  portuguese: string | undefined,
  fallback: string | undefined,
): string | undefined {
  return locale === "pt-BR" ? (portuguese ?? fallback) : (english ?? fallback);
}

function htmlResponse(
  html: string,
  status = 200,
  locale: Locale = DEFAULT_LOCALE,
): Response {
  return new Response(html, {
    status,
    headers: {
      ...HTML_HEADERS,
      "Content-Language": locale,
      Vary: "Accept-Language",
      "Cache-Control":
        status === 200 ? `public, max-age=${CACHE_SECONDS}` : "no-store",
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
    const locale = resolveLocale(url, request.headers.get("Accept-Language"));
    const langParam = url.searchParams.get("lang");
    const langSuffix = langParam ? `?lang=${encodeURIComponent(locale)}` : "";

    // Static assets (CSS and favicon live in ./public and are served by
    // Workers Assets).
    if (normalizedPath === "/styles.css" || normalizedPath === "/favicon.ico") {
      return env.ASSETS.fetch(request);
    }

    const key = keyFromPath(normalizedPath);
    const siteTitle =
      localizedName(
        locale,
        env.SITE_TITLE_EN,
        env.SITE_TITLE_PT,
        env.SITE_TITLE,
      ) || "R2 Download Portal";
    const bucketName = localizedName(
      locale,
      env.BUCKET_NAME_EN,
      env.BUCKET_NAME_PT,
      env.BUCKET_NAME,
    );
    const ogTitle = localizedName(
      locale,
      env.OG_TITLE_EN,
      env.OG_TITLE_PT,
      env.OG_TITLE,
    );
    const ogSiteName =
      localizedName(
        locale,
        env.OG_SITE_NAME_EN,
        env.OG_SITE_NAME_PT,
        env.OG_SITE_NAME,
      ) || siteTitle;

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
        renderNotFound({
          siteTitle,
          currentPath: normalizedPath,
          bucketName,
          locale,
          langSuffix,
          ogTitle,
          ogSiteName,
        }),
        404,
        locale,
      );
    }

    const entries = toEntries(prefix, objects, prefixes);

    return htmlResponse(
      renderListing({
        siteTitle,
        bucketName,
        currentPath: normalizedPath,
        entries,
        locale,
        langSuffix,
        ogTitle,
        ogSiteName,
      }),
      200,
      locale,
    );
  },
};

// Keep the breadcrumb helper referenced for consumers that import from the
// worker entrypoint (useful for tests/tools).
export { buildBreadcrumb };
