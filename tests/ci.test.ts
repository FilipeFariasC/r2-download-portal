import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const gitlabCi = readFileSync(
  new URL("../.gitlab-ci.yml", import.meta.url),
  "utf8",
);
const mise = readFileSync(new URL("../.mise.toml", import.meta.url), "utf8");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

const testCommands = [
  "pnpm typecheck",
  "pnpm lint",
  "pnpm format:check",
  "pnpm test",
];

describe("CI configuration", () => {
  it("runs typecheck, lint, format check and tests on GitLab", () => {
    for (const command of testCommands) {
      expect(gitlabCi).toContain(command);
    }
  });

  it("mirrors the GitLab test stage in mise", () => {
    for (const command of testCommands) {
      expect(mise).toContain(command);
    }
  });

  it("includes SAST and secret detection on GitLab", () => {
    expect(gitlabCi).toContain("Jobs/SAST.gitlab-ci.yml");
    expect(gitlabCi).toContain("Jobs/Secret-Detection.gitlab-ci.yml");
  });

  it("mirrors SAST and secret detection in mise", () => {
    expect(mise).toContain("opengrep scan");
    expect(mise).toContain("betterleaks detect");
    expect(mise).toContain(
      "mise run ci:test && mise run sast && mise run secret-detection",
    );
  });
});

describe("mise Wrangler tasks", () => {
  it("uses plain Wrangler commands", () => {
    expect(mise).toContain('run = "wrangler dev"');
    expect(mise).toContain('run = "wrangler dev --remote"');
    expect(mise).toContain('run = "wrangler deploy"');
  });

  it("does not use the wrapper script", () => {
    expect(mise).not.toContain("scripts/mise-wrangler.sh");
    expect(
      existsSync(new URL("../scripts/mise-wrangler.sh", import.meta.url)),
    ).toBe(false);
  });

  it("does not document a required -c/--config flag", () => {
    expect(readme).not.toContain("missing required -c/--config");
    expect(readme).not.toContain("**exigem**");
    expect(readme).toContain("mise run deploy");
    expect(readme).toContain("pnpm run deploy");
  });
});
