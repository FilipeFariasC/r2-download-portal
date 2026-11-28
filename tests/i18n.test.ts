import { describe, expect, it } from "vitest";
import { resolveLocale } from "../src/i18n";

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

  it("falls back to English for unsupported languages", () => {
    expect(
      resolveLocale(new URL("https://example.com/"), "fr-FR,fr;q=0.9"),
    ).toBe("en");
  });

  it("ignores unsupported lang values and uses the header", () => {
    expect(
      resolveLocale(new URL("https://example.com/?lang=fr"), "pt-BR"),
    ).toBe("pt-BR");
  });
});
