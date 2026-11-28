import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync(
  new URL("../public/styles.css", import.meta.url),
  "utf8",
);

const favicon = readFileSync(new URL("../public/favicon.ico", import.meta.url));

describe("static assets", () => {
  it("enables cross-document view transitions", () => {
    expect(styles).toContain("@view-transition");
    expect(styles).toContain("navigation: auto");
  });

  it("assigns view transition names to the stable layout regions", () => {
    expect(styles).toContain("view-transition-name: site-header");
    expect(styles).toContain("view-transition-name: site-content");
  });

  it("ships a real ICO favicon", () => {
    expect(favicon.length).toBeGreaterThan(0);
    expect([...favicon.subarray(0, 4)]).toEqual([0, 0, 1, 0]);
  });
});
