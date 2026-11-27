# Agent Rules

## Tests for new features

Every new feature **must** be accompanied by tests.

- Add or update tests under `tests/` for any new behavior.
- Run `pnpm test` before considering the work done.
- Run `pnpm typecheck` as well.
- A change that adds a feature without tests is incomplete and must not be
  committed.

## Project constraints

- Package manager: **pnpm** only (no npm/yarn lockfiles).
- Runtime: Cloudflare Workers with the native **R2 binding** (`env.BUCKET`).
- Normalize every path input with `path.normalize` (see `src/lib.ts`).
- Credentials belong in Worker secrets; non-secret configuration belongs in
  Worker environment variables (`[vars]` in `wrangler.toml`).
- CSS belongs in Workers static assets (`public/`).
- Keep responses cacheable for 30 minutes where applicable.
