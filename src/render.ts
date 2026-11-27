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

function renderBreadcrumb(items: BreadcrumbItem[]): string {
  const parts = items.map((item) => {
    const label = escapeHtml(item.label);

    if (item.href === null) {
      return `<span class="breadcrumb-current" aria-current="page">${label}</span>`;
    }

    return `<a href="${escapeHtml(encodePath(item.href))}">${label}</a>`;
  });

  return `<nav class="breadcrumb" aria-label="Breadcrumb">${parts.join(
    '<span class="breadcrumb-separator" aria-hidden="true">&gt;</span>',
  )}</nav>`;
}

function renderEntry(entry: Entry): string {
  const href = escapeHtml(encodePath(`/${entry.key}`));
  const name = escapeHtml(entry.name);

  if (entry.type === "dir") {
    return `<li class="entry entry-dir">
      <a href="${href}" class="entry-link">
        <span class="entry-icon" aria-hidden="true">&#128193;</span>
        <span class="entry-name">${name}</span>
        <span class="entry-meta">diretório</span>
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

export interface ListingOptions {
  siteTitle: string;
  bucketName?: string;
  currentPath: string;
  entries: Entry[];
}

export function renderListing({
  siteTitle,
  bucketName,
  currentPath,
  entries,
}: ListingOptions): string {
  const breadcrumb = renderBreadcrumb(buildBreadcrumb(currentPath, siteTitle));
  const currentName =
    currentPath === "/" ? siteTitle : currentPath.split("/").pop() ?? siteTitle;

  const content =
    entries.length === 0
      ? `<p class="empty">Nenhum arquivo ou diretório encontrado.</p>`
      : `<ul class="entries">${entries.map(renderEntry).join("")}</ul>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(currentName)} · ${escapeHtml(siteTitle)}</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header class="site-header">
    <a class="site-title" href="/">${escapeHtml(siteTitle)}</a>
    ${bucketName ? `<span class="bucket-name">${escapeHtml(bucketName)}</span>` : ""}
  </header>
  <main class="content">
    ${breadcrumb}
    ${content}
  </main>
</body>
</html>`;
}

export function renderNotFound(
  siteTitle: string,
  currentPath: string,
  bucketName?: string,
): string {
  const breadcrumb = renderBreadcrumb(buildBreadcrumb(currentPath, siteTitle));

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>404 NOT FOUND · ${escapeHtml(siteTitle)}</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header class="site-header">
    <a class="site-title" href="/">${escapeHtml(siteTitle)}</a>
    ${bucketName ? `<span class="bucket-name">${escapeHtml(bucketName)}</span>` : ""}
  </header>
  <main class="content">
    ${breadcrumb}
    <section class="not-found">
      <h1>404 NOT FOUND</h1>
      <p>O caminho <code>${escapeHtml(currentPath)}</code> não existe neste bucket.</p>
      <p><a href="/">Voltar para a raiz</a></p>
    </section>
  </main>
</body>
</html>`;
}
