import { getMessages, type Locale, type Messages } from "./i18n";
import type { BreadcrumbItem, Entry } from "./lib";
import { buildBreadcrumb } from "./lib";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function withLang(path: string, langSuffix: string): string {
  return `${path}${langSuffix}`;
}

function formatSize(bytes: number | undefined): string {
  if (bytes === undefined) return "";
  if (bytes < 1024) return `${bytes} B`;

  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function renderBreadcrumb(
  items: BreadcrumbItem[],
  messages: Messages,
  langSuffix: string,
): string {
  const parts = items.map((item) => {
    const label = escapeHtml(item.label);

    if (item.href === null) {
      return `<span class="breadcrumb-current" aria-current="page">${label}</span>`;
    }

    const href = escapeHtml(withLang(encodePath(item.href), langSuffix));

    return `<a href="${href}">${label}</a>`;
  });

  return `<nav class="breadcrumb" aria-label="${escapeHtml(
    messages.breadcrumbLabel,
  )}">${parts.join(
    '<span class="breadcrumb-separator" aria-hidden="true">&gt;</span>',
  )}</nav>`;
}

function renderEntry(
  entry: Entry,
  messages: Messages,
  langSuffix: string,
): string {
  const href = escapeHtml(withLang(encodePath(`/${entry.key}`), langSuffix));
  const name = escapeHtml(entry.name);

  if (entry.type === "dir") {
    return `<li class="entry entry-dir">
      <a href="${href}" class="entry-link">
        <span class="entry-icon" aria-hidden="true">&#128193;</span>
        <span class="entry-name">${name}</span>
        <span class="entry-meta">${escapeHtml(messages.dir)}</span>
      </a>
    </li>`;
  }

  return `<li class="entry entry-file">
    <a href="${href}" class="entry-link" download>
      <span class="entry-icon" aria-hidden="true">&#128196;</span>
      <span class="entry-name">${name}</span>
      <span class="entry-meta">${escapeHtml(formatSize(entry.size))}</span>
    </a>
  </li>`;
}

function renderSocialMeta(title: string, siteName: string): string {
  return `<meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:site_name" content="${escapeHtml(siteName)}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="/favicon.ico">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:image" content="/favicon.ico">`;
}

export interface ListingOptions {
  siteTitle: string;
  bucketName?: string;
  currentPath: string;
  entries: Entry[];
  locale: Locale;
  langSuffix?: string;
  ogTitle?: string;
  ogSiteName?: string;
  defaultLanguage?: string;
}

export function renderListing({
  siteTitle,
  bucketName,
  currentPath,
  entries,
  locale,
  langSuffix = "",
  ogTitle,
  ogSiteName,
  defaultLanguage = "en",
}: ListingOptions): string {
  const messages = getMessages(locale, defaultLanguage);
  const breadcrumb = renderBreadcrumb(
    buildBreadcrumb(currentPath, bucketName || siteTitle),
    messages,
    langSuffix,
  );
  const currentName =
    currentPath === "/"
      ? siteTitle
      : (currentPath.split("/").pop() ?? siteTitle);
  const title = ogTitle || currentName;
  const siteName = ogSiteName || siteTitle;
  const socialMeta = renderSocialMeta(title, siteName);

  const content =
    entries.length === 0
      ? `<p class="empty">${escapeHtml(messages.empty)}</p>`
      : `<ul class="entries">${entries
          .map((entry) => renderEntry(entry, messages, langSuffix))
          .join("")}</ul>`;

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · ${escapeHtml(siteName)}</title>
  ${socialMeta}
  <link rel="stylesheet" href="/styles.css">
  <link rel="icon" href="/favicon.ico" type="image/x-icon">
</head>
<body>
  <header class="site-header">
    <a class="site-title" href="/">${escapeHtml(siteTitle)}</a>
  </header>
  <main class="content">
    ${breadcrumb}
    ${content}
  </main>
</body>
</html>`;
}

export interface NotFoundOptions {
  siteTitle: string;
  currentPath: string;
  bucketName?: string;
  locale: Locale;
  langSuffix?: string;
  ogTitle?: string;
  ogSiteName?: string;
  defaultLanguage?: string;
}

export function renderNotFound({
  siteTitle,
  currentPath,
  bucketName,
  locale,
  langSuffix = "",
  ogTitle,
  ogSiteName,
  defaultLanguage = "en",
}: NotFoundOptions): string {
  const messages = getMessages(locale, defaultLanguage);
  const breadcrumb = renderBreadcrumb(
    buildBreadcrumb(currentPath, bucketName || siteTitle),
    messages,
    langSuffix,
  );
  const rootHref = escapeHtml(withLang("/", langSuffix));
  const title = ogTitle || messages.notFoundTitle;
  const siteName = ogSiteName || siteTitle;
  const socialMeta = renderSocialMeta(title, siteName);

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · ${escapeHtml(siteName)}</title>
  ${socialMeta}
  <link rel="stylesheet" href="/styles.css">
  <link rel="icon" href="/favicon.ico" type="image/x-icon">
</head>
<body>
  <header class="site-header">
    <a class="site-title" href="/">${escapeHtml(siteTitle)}</a>
  </header>
  <main class="content">
    ${breadcrumb}
    <section class="not-found">
      <h1>${escapeHtml(messages.notFoundTitle)}</h1>
      <p>${escapeHtml(messages.notFoundMessage(currentPath))}</p>
      <p><a href="${rootHref}">${escapeHtml(messages.backToRoot)}</a></p>
    </section>
  </main>
</body>
</html>`;
}
