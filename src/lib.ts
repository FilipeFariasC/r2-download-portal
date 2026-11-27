import { normalize } from "node:path";

/**
 * Normalizes any user-provided path into a safe, canonical URL path.
 *
 * - Decodes percent-encoding (so `%2e%2e` cannot bypass traversal checks).
 * - Treats backslashes as path separators.
 * - Uses `path.normalize` to resolve `.` and `..` segments.
 * - Always returns a path starting with `/` and without a trailing slash
 *   (except for the root `/`).
 */
export function normalizePath(input: string): string {
  let decoded = input;

  try {
    decoded = decodeURIComponent(input);
  } catch {
    // Keep the raw value when it is not valid percent-encoding.
  }

  const withSlashes = decoded.replace(/\\/g, "/");
  const normalized = normalize(`/${withSlashes}`);
  const withoutLeading = normalized.replace(/^\/+/, "");
  let result = `/${withoutLeading}`;

  if (result.length > 1) {
    result = result.replace(/\/+$/, "");
  }

  return result === "" ? "/" : result;
}

/** Converts a normalized path into an R2 object key prefix. */
export function keyFromPath(normalizedPath: string): string {
  return normalizedPath.replace(/^\/+/, "").replace(/\/+$/, "");
}

export type EntryType = "dir" | "file";

export interface Entry {
  type: EntryType;
  /** Display name (last path segment). */
  name: string;
  /** Full R2 key (for files) or key prefix (for directories). */
  key: string;
  /** File size in bytes (files only). */
  size?: number;
}

/**
 * Sorts entries with directories first, then files. Within each group the
 * order is alphabetical by Unicode code point (0-9, A-Z, a-z).
 */
export function sortEntries<T extends { type: EntryType; name: string }>(
  entries: T[],
): T[] {
  return entries.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "dir" ? -1 : 1;
    }

    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return 0;
  });
}

export interface BreadcrumbItem {
  label: string;
  /** `null` for the current (last) item, which is not a link. */
  href: string | null;
}

/**
 * Builds a breadcrumb following the pattern:
 *
 *   `/abc/123/def` -> `${rootTitle} > abc > 123 > def`
 *
 * The root title links to `/`, every intermediate segment links to its
 * accumulated prefix, and the last segment is plain text.
 */
export function buildBreadcrumb(
  normalizedPath: string,
  rootTitle: string,
): BreadcrumbItem[] {
  const segments =
    normalizedPath === "/" ? [] : normalizedPath.slice(1).split("/");

  const items: BreadcrumbItem[] = [
    {
      label: rootTitle,
      href: segments.length === 0 ? null : "/",
    },
  ];

  let accumulated = "";

  segments.forEach((segment, index) => {
    accumulated += `/${segment}`;
    const isLast = index === segments.length - 1;

    items.push({
      label: segment,
      href: isLast ? null : accumulated,
    });
  });

  return items;
}
