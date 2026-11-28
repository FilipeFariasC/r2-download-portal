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

function makeEnv(
  files: Record<string, FakeObject>,
  overrides: Record<string, unknown> = {},
) {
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
    ...overrides,
  } as never;
}

function get(
  path: string,
  env: ReturnType<typeof makeEnv>,
  headers?: HeadersInit,
) {
  return worker.fetch(
    new Request(`https://example.com${path}`, { headers }),
    env,
  );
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
    expect(response.headers.get("Content-Language")).toBe("en");
    expect(response.headers.get("Vary")).toBe("Accept-Language");
    expect(html).toContain("Root Title");
    expect(html).toContain("my-bucket");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("directory");
    expect(html).toContain('href="/favicon.ico"');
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

  it("supports pt-BR via Accept-Language", async () => {
    const response = await get("/", makeEnv(files), {
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
    });
    const html = await response.text();

    expect(response.headers.get("Content-Language")).toBe("pt-BR");
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain("diretório");
  });

  it("uses localized SITE_TITLE and BUCKET_NAME", async () => {
    const env = makeEnv(files, {
      SITE_TITLE_EN: "English Title",
      SITE_TITLE_PT: "Título PT",
      BUCKET_NAME_EN: "Bucket EN",
      BUCKET_NAME_PT: "Bucket PT",
    });

    const ptResponse = await get("/", env, { "Accept-Language": "pt-BR" });
    const ptHtml = await ptResponse.text();

    expect(ptHtml).toContain("Título PT");
    expect(ptHtml).toContain("Bucket PT");
    expect(ptHtml).not.toContain("English Title");

    const enResponse = await get("/", env, { "Accept-Language": "en" });
    const enHtml = await enResponse.text();

    expect(enHtml).toContain("English Title");
    expect(enHtml).toContain("Bucket EN");
    expect(enHtml).not.toContain("Título PT");
  });

  it("falls back to base names when localized names are missing", async () => {
    const response = await get("/", makeEnv(files), {
      "Accept-Language": "pt-BR",
    });
    const html = await response.text();

    expect(html).toContain("Root Title");
    expect(html).toContain("my-bucket");
  });

  it("renders Open Graph and Twitter metadata", async () => {
    const response = await get("/dir", makeEnv(files));
    const html = await response.text();

    expect(html).toContain('<meta property="og:title" content="dir">');
    expect(html).toContain(
      '<meta property="og:site_name" content="Root Title">',
    );
    expect(html).toContain('<meta property="og:type" content="website">');
    expect(html).toContain('<meta property="og:image" content="/favicon.ico">');
    expect(html).toContain('<meta name="twitter:card" content="summary">');
    expect(html).toContain('<meta name="twitter:title" content="dir">');
    expect(html).toContain(
      '<meta name="twitter:image" content="/favicon.ico">',
    );
  });

  it("lets OG_TITLE and OG_SITE_NAME override the defaults", async () => {
    const env = makeEnv(files, {
      OG_TITLE: "Shared Title",
      OG_SITE_NAME: "Shared Site",
    });
    const html = await (await get("/dir", env)).text();

    expect(html).toContain('<meta property="og:title" content="Shared Title">');
    expect(html).toContain(
      '<meta property="og:site_name" content="Shared Site">',
    );
    expect(html).toContain(
      '<meta name="twitter:title" content="Shared Title">',
    );
  });

  it("supports localized OG values", async () => {
    const env = makeEnv(files, {
      OG_TITLE_EN: "OG EN",
      OG_TITLE_PT: "OG PT",
      OG_SITE_NAME_EN: "Site EN",
      OG_SITE_NAME_PT: "Site PT",
    });

    const ptHtml = await (
      await get("/", env, { "Accept-Language": "pt-BR" })
    ).text();
    expect(ptHtml).toContain('content="OG PT"');
    expect(ptHtml).toContain('content="Site PT"');

    const enHtml = await (
      await get("/", env, { "Accept-Language": "en" })
    ).text();
    expect(enHtml).toContain('content="OG EN"');
    expect(enHtml).toContain('content="Site EN"');
  });

  it("supports pt-BR via lang query and propagates it in links", async () => {
    const response = await get("/?lang=pt", makeEnv(files));
    const html = await response.text();

    expect(response.headers.get("Content-Language")).toBe("pt-BR");
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('href="/dir?lang=pt-BR"');
  });

  it("lets the lang query override Accept-Language", async () => {
    const response = await get("/?lang=en", makeEnv(files), {
      "Accept-Language": "pt-BR",
    });
    const html = await response.text();

    expect(response.headers.get("Content-Language")).toBe("en");
    expect(html).toContain('<html lang="en">');
  });

  it("localizes the 404 page", async () => {
    const response = await get("/does-not-exist?lang=pt", makeEnv(files));
    const html = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Language")).toBe("pt-BR");
    expect(html).toContain("não existe neste bucket");
    expect(html).toContain('href="/?lang=pt-BR"');
  });

  it("serves the stylesheet from static assets", async () => {
    const response = await get("/styles.css", makeEnv(files));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("color: red");
  });

  it("serves the favicon from static assets", async () => {
    const response = await get("/favicon.ico", makeEnv(files));

    expect(response.status).toBe(200);
  });
});
