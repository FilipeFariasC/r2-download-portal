import {
  DEFAULT_LOCALE,
  localeToEnvKey,
  resolveLocale,
  type Locale,
} from "./i18n";
import {
  buildBreadcrumb,
  keyFromPath,
  normalizePath,
  sortEntries,
  type Entry,
} from "./lib";
import { renderListing, renderNotFound } from "./render";

type I18NKeys = "BUCKET_NAME" | "OG_TITLE" | "OG_SITE_NAME" | "SITE_TITLE";
type I18NLanguageKeys = `${I18NKeys}_${string}`;

interface Env {
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  DEFAULT_LANGUAGE?: string;
  SITE_TITLE?: string;
  BUCKET_NAME?: string;
  OG_TITLE?: string;
  OG_SITE_NAME?: string;
  [key: I18NLanguageKeys]: string;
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

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function localizedValue(
  env: Env,
  key: I18NKeys,
  locale: Locale,
  defaultLanguage: string,
): string | undefined {
  return (
    pickString(env[`${key}_${localeToEnvKey(locale)}`]) ??
    pickString(env[`${key}_${localeToEnvKey(defaultLanguage)}`]) ??
    pickString(env[key])
  );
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
    const defaultLanguage = pickString(env.DEFAULT_LANGUAGE) ?? "en";
    const locale = resolveLocale(
      url,
      request.headers.get("Accept-Language"),
      defaultLanguage,
    );
    const langParam = url.searchParams.get("lang");
    const langSuffix = langParam ? `?lang=${encodeURIComponent(locale)}` : "";

    // Static assets (CSS and favicon live in ./public and are served by
    // Workers Assets).
    if (normalizedPath === "/styles.css" || normalizedPath === "/favicon.ico") {
      return env.ASSETS.fetch(request);
    }

    const key = keyFromPath(normalizedPath);
    const siteTitle =
      localizedValue(env, "SITE_TITLE", locale, defaultLanguage) ||
      "R2 Download Portal";
    const bucketName = localizedValue(
      env,
      "BUCKET_NAME",
      locale,
      defaultLanguage,
    );
    const ogTitle = localizedValue(env, "OG_TITLE", locale, defaultLanguage);
    const ogSiteName =
      localizedValue(env, "OG_SITE_NAME", locale, defaultLanguage) || siteTitle;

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
          defaultLanguage,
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
        defaultLanguage,
      }),
      200,
      locale,
    );
  },
};

// Keep the breadcrumb helper referenced for consumers that import from the
// worker entrypoint (useful for tests/tools).
export { buildBreadcrumb };
