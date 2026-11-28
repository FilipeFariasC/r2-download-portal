import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync(
  new URL("../public/styles.css", import.meta.url),
  "utf8",
);

describe("static assets", () => {
  it("enables cross-document view transitions", () => {
    expect(styles).toContain("@view-transition");
    expect(styles).toContain("navigation: auto");
  });

  it("assigns view transition names to the stable layout regions", () => {
    expect(styles).toContain("view-transition-name: site-header");
    expect(styles).toContain("view-transition-name: site-content");
  });
});
