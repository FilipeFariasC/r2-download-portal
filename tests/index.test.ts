import { describe, expect, it } from "vitest";
import worker from "../src/index";

type FakeObject = { size: number; body?: string };

function makeBucket(files: Record<string, FakeObject>) {
  return {
    async get(key: string) {
      const file = files[key];
      if (!file) return null;

      return {
        body: new Response(file.body ?? "conteúdo").body,
        size: file.size,
        httpEtag: '"fake-etag"',
        writeHttpMetadata(headers: Headers) {
          headers.set("Content-Type", "application/octet-stream");
        },
      };
    },

    async list({
      prefix,
      delimiter,
    }: {
      prefix: string;
      delimiter: string;
      cursor?: string;
      limit?: number;
    }) {
      const objects: Array<{ key: string; size: number }> = [];
      const delimitedPrefixes = new Set<string>();

      for (const [key, file] of Object.entries(files)) {
        if (!key.startsWith(prefix)) continue;

        const rest = key.slice(prefix.length);
        const separatorIndex = rest.indexOf(delimiter);

        if (separatorIndex >= 0) {
          delimitedPrefixes.add(prefix + rest.slice(0, separatorIndex + 1));
        } else {
          objects.push({ key, size: file.size });
        }
      }

      return {
        objects,
        delimitedPrefixes: [...delimitedPrefixes],
        truncated: false,
        cursor: undefined,
      };
    },
  };
}

function makeEnv(files: Record<string, FakeObject>) {
  return {
    BUCKET: makeBucket(files),
    ASSETS: {
      async fetch() {
        return new Response("body { color: red; }", {
          headers: { "Content-Type": "text/css" },
        });
      },
    },
    SITE_TITLE: "Root Title",
    BUCKET_NAME: "my-bucket",
  } as never;
}

function get(path: string, env: ReturnType<typeof makeEnv>) {
  return worker.fetch(new Request(`https://example.com${path}`), env);
}

describe("worker", () => {
  const files = {
    "a.txt": { size: 100 },
    "B.txt": { size: 200 },
    "0.txt": { size: 300 },
    "dir/b.txt": { size: 400 },
    "abc/123/def/file.txt": { size: 500 },
  };

  it("lists directories first, then files, in Unicode order", async () => {
    const response = await get("/", makeEnv(files));
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("max-age=1800");
    expect(html).toContain("Root Title");
    expect(html).toContain("my-bucket");
    expect(html).not.toContain('class="bucket-name"');

    const dirIndex = html.indexOf('href="/dir"');
    const zeroIndex = html.indexOf("0.txt");
    const upperIndex = html.indexOf("B.txt");
    const lowerIndex = html.indexOf("a.txt");

    expect(dirIndex).toBeGreaterThan(-1);
    expect(dirIndex).toBeLessThan(zeroIndex);
    expect(zeroIndex).toBeLessThan(upperIndex);
    expect(upperIndex).toBeLessThan(lowerIndex);
  });

  it("lists a subdirectory using the path as prefix", async () => {
    const response = await get("/dir", makeEnv(files));
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("b.txt");
  });

  it("downloads an existing file", async () => {
    const response = await get("/a.txt", makeEnv(files));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("attachment");
    expect(response.headers.get("Cache-Control")).toContain("max-age=1800");
  });

  it("normalizes traversal attempts before resolving the object", async () => {
    const response = await get("/abc/../a.txt", makeEnv(files));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("attachment");
  });

  it("returns 404 for missing paths", async () => {
    const response = await get("/does-not-exist", makeEnv(files));
    const html = await response.text();

    expect(response.status).toBe(404);
    expect(html).toContain("404 NOT FOUND");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("renders the breadcrumb for the current path", async () => {
    const response = await get("/abc/123/def", makeEnv(files));
    const html = await response.text();

    expect(html).toContain("my-bucket");
    expect(html).toContain('href="/abc"');
    expect(html).toContain('href="/abc/123"');
    expect(html).toContain("breadcrumb-current");
    expect(html).toContain("def");
  });

  it("serves the stylesheet from static assets", async () => {
    const response = await get("/styles.css", makeEnv(files));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("color: red");
  });
});
