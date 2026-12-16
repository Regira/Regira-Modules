# Contributing

Procedures for specific contributor tasks. The rules that hold for every change are in [AGENTS.md](AGENTS.md).

## Adding, renaming or removing a module

Update together: `src/<path>/README.md` + `ai/` set (incl. `module.json`), the root `README.md` index,
`package.json` `exports`, and the `MODULES` array in `docs/sync-modules.mjs` ([Docs site](#docs-site)) — that
list is hand-maintained, and the sync skips an unknown module with a warning instead of failing, so a module
left out of it is simply absent from the published site with a green build.

The `src/bootstrap/ai/` meta package (front-end consumer bootstrap) is the exception: update its `ai/` set
only. It is served by the MCP (AGENTS.md §6), has **no `package.json` `exports` entry** (not a runtime
subpath), and is **not** listed in the developer `README.md` (which stays purely developer-facing — agent docs
and developer docs never cross-reference).

## Docs site

`https://regira.github.io/Regira-Modules/` is the VitePress project in `docs/`, with its own `package.json` and
`node_modules` (`cd docs && npm install` once; the commands are in AGENTS.md §3).

`docs/sync-modules.mjs` runs before every build and copies each module's **`README.md` + `docs/*.md`**
from `src/` into `docs/reference/<id>/`, rewriting relative links to the site's flat routes and writing
`.vitepress/sidebar.json`. Nothing is duplicated in git — the canonical markdown stays in `src/**`, and
`reference/` plus `sidebar.json` are `.gitignore`d. Two consequences worth holding on to:

- **A stale `docs/reference/` on disk is a local build artifact, not drift.** Re-run the sync rather than
  reconciling it by hand, and never edit a file under `reference/` — the next build overwrites it.
- The site sets `ignoreDeadLinks`, because module docs legitimately link to source files that have no
  published page. A broken link therefore **will not** fail the build; check links in `src/**` yourself.
