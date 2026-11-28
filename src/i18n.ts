export type Locale = string;

export interface Messages {
  dir: string;
  empty: string;
  notFoundTitle: string;
  notFoundMessage: (path: string) => string;
  backToRoot: string;
  breadcrumbLabel: string;
}

const messages: Record<string, Messages> = {
  en: {
    dir: "directory",
    empty: "No files or directories found.",
    notFoundTitle: "404 NOT FOUND",
    notFoundMessage: (path) =>
      `The path ${path} does not exist in this bucket.`,
    backToRoot: "Back to root",
    breadcrumbLabel: "Breadcrumb",
  },
  "pt-BR": {
    dir: "diretório",
    empty: "Nenhum arquivo ou diretório encontrado.",
    notFoundTitle: "404 NOT FOUND",
    notFoundMessage: (path) => `O caminho ${path} não existe neste bucket.`,
    backToRoot: "Voltar para a raiz",
    breadcrumbLabel: "Breadcrumb",
  },
};

function normalizeTag(value: string | null | undefined): string | null {
  if (!value) return null;

  const tag = value.trim();
  if (!tag) return null;

  const lower = tag.toLowerCase();
  if (lower === "pt" || lower.startsWith("pt-")) return "pt-BR";
  if (lower === "en" || lower.startsWith("en-")) return "en";

  const parts = tag.split(/[-_]/);
  return parts
    .map((part, index) => {
      if (index === 0) return part.toLowerCase();
      if (part.length === 2 || /^\d{3}$/.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join("-");
}

function fromAcceptLanguage(header: string | null): string | null {
  if (!header) return null;

  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim();
    const locale = normalizeTag(tag);
    if (locale) return locale;
  }

  return null;
}

/**
 * Resolves the UI locale with this priority:
 *   1. `?lang=` query parameter
 *   2. `Accept-Language` header
 *   3. `DEFAULT_LANGUAGE` (defaults to English)
 */
export function resolveLocale(
  url: URL,
  acceptLanguage: string | null,
  defaultLanguage = "en",
): Locale {
  const normalizedDefault = normalizeTag(defaultLanguage) ?? defaultLanguage;

  return (
    normalizeTag(url.searchParams.get("lang")) ??
    fromAcceptLanguage(acceptLanguage) ??
    normalizedDefault
  );
}

export function localeToEnvKey(locale: string): string {
  return locale.toUpperCase().replace(/-/g, "_");
}

export function getMessages(locale: string, defaultLanguage = "en"): Messages {
  return (
    messages[locale] ??
    messages[normalizeTag(defaultLanguage) ?? defaultLanguage] ??
    messages.en
  );
}

export const DEFAULT_LOCALE: Locale = "en";
