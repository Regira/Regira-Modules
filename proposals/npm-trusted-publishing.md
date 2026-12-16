# Proposal: Publish to npm through trusted publishing

As of 2026-12-16. Sources: `Regira-Modules`, branch `wip` at `58de247` (6.7.0, released): `.github/workflows/publish-npm.yml`,
`package.json`, `README.md` § *Releasing*; the 6.7.0 publish run (Node 24.22.3, npm 11.19.1); and the npm and GitHub
sources listed under *Sources*.

**Status: proposal, nothing implemented. Wanted before 2027-02-28; two questions are open (see *Risks and open
questions*).**

## Summary

`publish-npm.yml` stops publishing with the `NPM_TOKEN` secret and publishes through npm trusted publishing instead:
GitHub Actions proves to npm, with a short-lived OIDC token, that the run comes from this repository's
`publish-npm.yml`, and npm accepts the publish without any stored token. Every guard, the tests and the build stay as
they are. Provenance keeps working and no longer needs a flag.

The gain is that no long-lived publish token exists any more, so none can leak or expire, and the release keeps
working after npm ends direct publishing with 2FA-bypassing tokens. The cost is one setting on npmjs.com, a few lines
in the workflow, and a release-day ordering rule for the switch itself.

**Decision asked:** adopt trusted publishing for `@regira/modules`, switched over on the next release.

## Motivation

- **The token stops working.** npm is targeting **2027-02-28** to end direct publishing with granular access tokens
  that bypass two-factor authentication, and will expire every such token with direct-publish access on that date
  ([GitHub changelog, 2026-12-14](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).
  A CI token publishes without a person present, so `NPM_TOKEN` is such a token. Since the
  [2026-07-31 change](https://blog.github.com/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/)
  these tokens already cannot change package access, maintainers or trusted-publishing settings. The 6.7.0 publish log
  shows npm's notice about the restriction. A release after the cutoff fails at the last step, after the tag is
  already pushed.
- **A stored token is the weakest link.** `NPM_TOKEN` is a long-lived secret with write access to the package. Whoever
  obtains it can publish a version of `@regira/modules` outside this workflow, bypassing every guard, test and
  provenance. With trusted publishing, the only thing that can publish is this workflow file running in this repository
  on a GitHub-hosted runner.
- **The recommended path.** Both npm and GitHub name trusted publishing as the way to keep publishing directly from CI.

## Current setup

- `publish-npm.yml` runs on a pushed `v*` tag, or manually from that tag. It holds `permissions: contents: read` and
  `id-token: write`; the second is there for the provenance attestation.
- `actions/setup-node@v7` installs Node 24 with `registry-url: https://registry.npmjs.org`. The 6.7.0 run got Node
  24.22.3 and npm 11.19.1.
- Four guards (a tag matching `package.json`, the tagged commit on `main`, a version npm does not have, a dated
  changelog heading), then type check, build and tests.
- The last step runs `npm publish --provenance --access public` with `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.
- `README.md` § *Releasing* and the workflow's header comment both say the workflow needs `NPM_TOKEN`.
- `package.json` `repository.url` is `git+https://github.com/Regira/Regira-Modules.git`, and the repository is public.

## Options considered

| Option | What it takes | Verdict |
|---|---|---|
| **Trusted publishing (OIDC)** | A trusted-publisher entry on npmjs.com; the workflow drops the token | **Proposed.** No secret, fully automatic, provenance included |
| Staged publishing with a new 2FA-bypassing token | The workflow stages each version; a maintainer approves it on npmjs.com with 2FA | Keeps a long-lived token, and adds a manual approval to every release |
| Keep the current token | Nothing | Stops working on the cutoff date |

## Proposed design

### On npmjs.com (owner, once)

On the `@regira/modules` package page, *Settings → Trusted publishing*, add a **GitHub Actions** publisher:

| Field | Value |
|---|---|
| Organization or user | `Regira` |
| Repository | `Regira-Modules` |
| Workflow filename | `publish-npm.yml` (the file name only, not the path) |
| Environment name | empty |

The fields are case-sensitive, and npm does not check them on save: a mismatch shows only at publish time, as
`ENEEDAUTH`. A new entry has to complete its first successful publish **within two days**, or it expires and has to
be created again.

### In `publish-npm.yml`

- **Permissions stay as they are.** `id-token: write` is what trusted publishing needs, and the workflow already has it.
- **The publish step loses the token:**

  ```yaml
  # Trusted publishing: npm accepts this workflow by its OIDC identity, configured on the package's npm settings
  # (Regira/Regira-Modules, publish-npm.yml). No token is stored; provenance is generated automatically.
  - name: Publish
    run: npm publish --access public
  ```

  `NODE_AUTH_TOKEN` goes. `--provenance` goes too, because npm generates provenance automatically for a trusted
  publish from a public repository. `--access public` stays (see *Risks and open questions*).
- **The npm version is guarded.** Trusted publishing needs npm 11.5.1 or later and Node 22.14.0 or later. Node 24 on the
  hosted runner brings npm 11.19.1 today, but the workflow does not pin a patch, so a guard before the publish fails a
  run with a clear message instead of an `ENEEDAUTH`:

  ```yaml
  - name: Guard — npm can publish through trusted publishing
    run: |
      set -euo pipefail
      if ! node -e 'const [a,b,c]=process.argv[1].split(".").map(Number);process.exit(a>11||(a===11&&(b>5||(b===5&&c>=1)))?0:1)' "$(npm --version)"; then
        echo "::error::npm $(npm --version) cannot use trusted publishing; it needs 11.5.1 or later" >&2
        exit 1
      fi
  ```

- **`setup-node` keeps `registry-url`.** npm's own example keeps it, and it does no harm without a token.
- **The header comment** describes the trusted publisher instead of `NPM_TOKEN` and the first-publish token rules.

The manual run keeps working: npm checks a `workflow_dispatch` run against the workflow that runs, and that is
`publish-npm.yml` itself.

### Afterwards (owner, once, after the first trusted publish)

1. Delete the `NPM_TOKEN` repository secret.
2. Revoke that token on npmjs.com (*Access Tokens*).
3. On the package, *Settings → Publishing access*, choose **Require two-factor authentication and disallow tokens**.
   This blocks token publishing; trusted publishing keeps working.

## Migration plan

The two-day expiry decides the order: the npm entry is created on release day, not ahead of it.

1. **On `wip`:** change `publish-npm.yml` and `README.md` § *Releasing* as above. They merge into `main` with the next
   release PR, like every other change.
2. **On release day, before pushing the tag:** the owner adds the trusted publisher on npmjs.com.
3. **Push the tag** as usual. The run publishes through OIDC. The npm package page shows the version with a
   provenance badge.
4. **If the publish step fails with `ENEEDAUTH`:** compare the npm entry with the table above. Fix the entry, then start
   the workflow again from the same tag. Nothing is published until that step succeeds, and the guards still pass
   because the version is not on npm yet.
5. **Once the version is on npm:** retire the token as under *Afterwards*.

Rolling back is restoring the `NODE_AUTH_TOKEN` line and a token secret, as long as the token has not been revoked and
the cutoff has not passed. That is why the token is retired only after the first trusted publish succeeds.

## Testing plan

The switch can only be proven by a real publish: npm offers no dry run that checks the OIDC identity. What can be
checked before:

- The changed workflow passes `actionlint`, or a review of its YAML.
- The npm guard runs green on a pushed branch through a temporary `workflow_dispatch`, then fails at the tag guard by
  design, before anything is published.
- On release day the publish itself is the test, with the rollback above.

## Risks and open questions

1. **`--access public` with OIDC.** npm's trusted-publishing guide shows a plain `npm publish` and does not mention
   `--access`. `@regira/modules` is already public, so the flag only restates what the registry has. The proposal keeps
   it; dropping it is equally valid. Open: keep it, or follow npm's example?
2. **The target date can move.** npm moved its target from January 2027
   ([2026-07-31](https://blog.github.com/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/)) to
   2027-02-28 ([2026-12-14](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).
   The switch does not depend on the date, only on happening first. Open: switch on the next release, or as a release of
   its own if none is due before February?
3. **Hosted runners only.** Trusted publishing does not work on self-hosted runners. The workflow uses `ubuntu-latest`;
   moving it to a self-hosted runner would break the publish.
4. **The repository has to stay public.** Automatic provenance needs a public repository. If it ever went private,
   publishing would still work, but without provenance.
5. **The release runbook outside this repository** names `NPM_TOKEN` in its configuration notes. It changes in the same
   step as the README.

## Sources

- npm, [Trusted publishing for npm packages](https://docs.npmjs.com/trusted-publishers): the version requirements,
  the publisher fields, the two-day expiry, hosted runners only, `workflow_dispatch` validation, and the *disallow
  tokens* setting.
- npm, [Generating provenance statements](https://docs.npmjs.com/generating-provenance-statements): automatic provenance
  for trusted publishing from a public repository.
- GitHub changelog, [Restricting npm bypass-2FA granular access tokens](https://blog.github.com/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/)
  (2026-07-31).
- GitHub changelog, [npm ending bypass-2FA direct publishing on Feb 28, 2027](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)
  (2026-12-14).
- The 6.7.0 run of *Publish to npm*: Node 24.22.3, npm 11.19.1, and npm's notice that tokens which bypass 2FA are being
  restricted.
