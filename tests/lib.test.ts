import { describe, expect, it } from "vitest";
import {
  buildBreadcrumb,
  keyFromPath,
  normalizePath,
  sortEntries,
  type Entry,
} from "../src/lib";

describe("normalizePath", () => {
  it("keeps the root path", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
  });

  it("keeps a regular path unchanged", () => {
    expect(normalizePath("/abc/123/def")).toBe("/abc/123/def");
  });

  it("collapses duplicate and trailing slashes", () => {
    expect(normalizePath("//abc//123/")).toBe("/abc/123");
  });

  it("resolves dot segments", () => {
    expect(normalizePath("/abc/../def")).toBe("/def");
    expect(normalizePath("/abc/./123")).toBe("/abc/123");
  });

  it("resolves encoded traversal attempts", () => {
    expect(normalizePath("/%2e%2e/%2e%2e/etc/passwd")).toBe("/etc/passwd");
  });

  it("treats backslashes as separators", () => {
    expect(normalizePath("\\abc\\def")).toBe("/abc/def");
  });
});

describe("keyFromPath", () => {
  it("returns an empty key for the root", () => {
    expect(keyFromPath("/")).toBe("");
  });

  it("strips leading and trailing slashes", () => {
    expect(keyFromPath("/abc/123/")).toBe("abc/123");
  });
});

describe("sortEntries", () => {
  it("sorts directories first and then by Unicode order", () => {
    const entries: Entry[] = [
      { type: "file", name: "b.txt", key: "b.txt" },
      { type: "dir", name: "zeta", key: "zeta" },
      { type: "file", name: "A.txt", key: "A.txt" },
      { type: "dir", name: "0-dir", key: "0-dir" },
      { type: "file", name: "a.txt", key: "a.txt" },
      { type: "dir", name: "Alpha", key: "Alpha" },
      { type: "file", name: "0.txt", key: "0.txt" },
    ];

    expect(sortEntries(entries).map((entry) => entry.name)).toEqual([
      "0-dir",
      "Alpha",
      "zeta",
      "0.txt",
      "A.txt",
      "a.txt",
      "b.txt",
    ]);
  });
});

describe("buildBreadcrumb", () => {
  it("builds the expected breadcrumb with links for previous folders", () => {
    expect(buildBreadcrumb("/abc/123/def", "Root Title")).toEqual([
      { label: "Root Title", href: "/" },
      { label: "abc", href: "/abc" },
      { label: "123", href: "/abc/123" },
      { label: "def", href: null },
    ]);
  });

  it("marks the root title as current on the root page", () => {
    expect(buildBreadcrumb("/", "Root Title")).toEqual([
      { label: "Root Title", href: null },
    ]);
  });
});
