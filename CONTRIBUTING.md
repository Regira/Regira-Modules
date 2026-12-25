# Contributing

Procedures for specific contributor tasks. The rules that hold for every change are in [AGENTS.md](AGENTS.md),
and the commands (build, test, type-check, docs site) in its §3.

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

## Updating dependencies

```bash
npx npm-check-updates
npx npm-check-updates -u

npm install

npm audit fix
```

## Publishing

Publishing to the npm registry runs through [`.github/workflows/publish-npm.yml`](.github/workflows/publish-npm.yml):

1. Bump the version, or verify it already exceeds the last published release:
    ```bash
    npm version patch --no-git-tag-version
    ```
    `patch` covers fixes and doc-only changes, `minor` backward-compatible features, `major` breaking changes.
    Published npm versions are immutable, so the new version must exceed the last release; if it was already
    bumped since the last publish, reuse that bump rather than adding another.
2. In `CHANGELOG.md`, turn the **Unreleased** block into a `## <version> — <date>` heading and consolidate it into
   sections ([AGENTS.md](AGENTS.md) §8).
3. Commit both to `main`, then tag that commit and push the tag:
    ```bash
    git checkout main && git pull
    git tag v<version> && git push origin v<version>   # <version> = the version in package.json
    ```
    The workflow verifies that the tag matches `package.json`, the tagged commit is on `main`, the version is not
    already on npm, and the changelog has the dated release heading; it then type-checks, tests, builds (via
    `prepack`), publishes with provenance, and deploys the docs site from the tag. It can also be run manually from the Actions tab, started from the
    version tag under _Use workflow from_.

The workflow needs the `NPM_TOKEN` repository secret. For a package's first publish this must be an all-packages
(or org-scoped) npm access token, because a granular token cannot be scoped to a package that does not exist on the
registry yet; afterwards it can be a granular token narrowed to read/write on `@regira/modules`.
