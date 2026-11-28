import { describe, expect, it } from "vitest";
import { getMessages, localeToEnvKey, resolveLocale } from "../src/i18n";

describe("resolveLocale", () => {
  it("defaults to English", () => {
    expect(resolveLocale(new URL("https://example.com/"), null)).toBe("en");
  });

  it("uses the lang query parameter first", () => {
    expect(
      resolveLocale(new URL("https://example.com/?lang=pt"), "en-US,en;q=0.9"),
    ).toBe("pt-BR");
  });

  it("supports pt-BR via Accept-Language", () => {
    expect(
      resolveLocale(new URL("https://example.com/"), "pt-BR,pt;q=0.9,en;q=0.8"),
    ).toBe("pt-BR");
  });

  it("accepts arbitrary languages", () => {
    expect(
      resolveLocale(new URL("https://example.com/"), "fr-FR,fr;q=0.9"),
    ).toBe("fr-FR");
  });

  it("uses the lang query parameter for arbitrary languages", () => {
    expect(
      resolveLocale(new URL("https://example.com/?lang=de"), "pt-BR"),
    ).toBe("de");
  });

  it("uses the configured default language", () => {
    expect(resolveLocale(new URL("https://example.com/"), null, "pt-BR")).toBe(
      "pt-BR",
    );
  });

  it("normalizes locale casing", () => {
    expect(
      resolveLocale(new URL("https://example.com/?lang=fr-fr"), null),
    ).toBe("fr-FR");
  });
});

describe("localeToEnvKey", () => {
  it("uppercases and replaces dashes with underscores", () => {
    expect(localeToEnvKey("pt-BR")).toBe("PT_BR");
    expect(localeToEnvKey("en-US")).toBe("EN_US");
    expect(localeToEnvKey("fr")).toBe("FR");
  });
});

describe("getMessages", () => {
  it("returns the locale messages", () => {
    expect(getMessages("pt-BR").dir).toBe("diretório");
  });

  it("falls back to the default language messages", () => {
    expect(getMessages("fr-FR", "pt-BR").dir).toBe("diretório");
  });

  it("falls back to English when nothing matches", () => {
    expect(getMessages("fr-FR", "de-DE").dir).toBe("directory");
  });
});
