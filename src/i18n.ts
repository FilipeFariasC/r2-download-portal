export type Locale = "en" | "pt-BR";

export const DEFAULT_LOCALE: Locale = "en";

export interface Messages {
  dir: string;
  empty: string;
  notFoundTitle: string;
  notFoundMessage: (path: string) => string;
  backToRoot: string;
  breadcrumbLabel: string;
}

const messages: Record<Locale, Messages> = {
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

export function getMessages(locale: Locale): Messages {
  return messages[locale];
}

function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;

  const tag = value.trim().toLowerCase();

  if (tag === "pt" || tag.startsWith("pt-")) return "pt-BR";
  if (tag === "en" || tag.startsWith("en-")) return "en";

  return null;
}

function fromAcceptLanguage(header: string | null): Locale | null {
  if (!header) return null;

  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim();
    const locale = normalizeLocale(tag);

    if (locale) return locale;
  }

  return null;
}

/**
 * Resolves the UI locale with this priority:
 *   1. `?lang=` query parameter
 *   2. `Accept-Language` header
 *   3. English (default)
 */
export function resolveLocale(url: URL, acceptLanguage: string | null): Locale {
  return (
    normalizeLocale(url.searchParams.get("lang")) ??
    fromAcceptLanguage(acceptLanguage) ??
    DEFAULT_LOCALE
  );
}
