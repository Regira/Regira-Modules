# Regira Front-end Consumer Bootstrap (Vue 3 SPA)

Authoritative downstream entry for building a **browser front-end** (Vue 3 single-page app / admin UI /
CRUD client) against a **Regira.Entities** API. Use this when the target is a SPA.

> **Building the .NET back-end instead?** That is a different flow — call `get_bootstrap_guide` (the
> default consumer bootstrap). This front-end family is **npm / TypeScript**, published from the
> `Regira-Modules` repo, with package ids like `regira_modules.vue.entities`. There is **no NuGet feed and
> no license key** on the front-end.

> **Building a React SPA?** Skip this guide: `get_package(id: "regira_modules.react", section: "react.instructions")`
> → `react.examples` → `core.examples`.

## Pick the build tier first

Decide the tier **before reading any further guides** — it determines which docs you need at all.
**Default: a scalable, production-ready app on the full reference scaffold — whatever the app type.** Treat
every build request as production-bound: implementing the full building-block set is what makes the app
scalable, and a storefront, demo, or embed still gets the full scaffold by default. Drop to a lighter tier
only when the **user explicitly asks for a lighter build** ("keep it minimal", "just the data layer", "no
scaffold") — the app type alone is never the signal. The user holds the highest authority: when they request
a lighter or custom approach, follow it. Declare the chosen tier either way (tier definitions:
`entities.instructions` → _How much to build_).

| Tier                        | Build when…                                                   | Read (everything else is skippable)                                                                                                         |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Full scaffold** (default) | any app, no explicit lighter ask — storefronts/demos included | the full reading order below                                                                                                                |
| **Lean** (generic views)    | the user asks for a lighter build with standard lists         | `entities.instructions` → _How much to build_ + `entities.setup` → _Install_ / _Lean tier_ + `ui.instructions`                              |
| **Headless** (data layer)   | the user asks for data-only access / a fully bespoke UI       | `entities.setup` → _Install_ / _Headless quick-start_ + `entities.namespaces` + `ui.instructions` for any list/form UI; skip the shell docs |

**Every tier keeps the UI kit** — a lighter tier drops the slice scaffold and the shell, not the building
blocks. `Paging`/`ResultSummary`, `LoadingContainer`, `Feedback`/`useFeedback`, `DefaultModal`,
`TabContainer`, `ConfirmButton`, and `Autocomplete` import à la carte from `vue/ui` into any Vue 3 app (no
plugins required); dates/currency come from `vue/formatters`, hierarchies from `treelist` — see
`entities.setup` → _UI building blocks without the scaffold_ and `ui.instructions`.

**Full scaffold** = the complete plugin stack, the per-entity slice
(`config`/`data`/`filter`/`overview`/`details`/`selecting`/`setup`), the app shell (dashboard + navbar),
the preloader, and the `app-config.ts` runtime config. Use the **full** features of `@regira/modules`, not a
hand-rolled subset — the scaffold type-checks green out of the box and ships the server-searchable relation
pickers, pooling, and preloader a hand-rolled tier would only have to rebuild. Scaffold each entity by
copying the shipped slice template rather than re-writing ~23 files:

```bash
node node_modules/@regira/modules/_template/scaffold.mjs --shell    # → app shell once: main.ts, App.vue, router, dashboard/navbar, layout, views (--no-auth variant)
node node_modules/@regira/modules/_template/scaffold.mjs Product     # → src/entities/products/  (--no-auth for a no-auth app)
```

The app shell — the config-driven **dashboard + navbar** (`entity-navigation/` + `layout/`) — is
**auth-independent**: it builds from `$configs` + `config.json → navigation`, not the auth store, so build it
even for a no-auth app. Navigation entries reference each entity by its **`config.key`** — the literal string
in the slice's `config.ts` (conventionally the class name, e.g. `"Product"`), not the route/kebab plural and
**not** `Entity.name`: `config.json` holds a literal, and a minified build renames the class. An unmatched key is
skipped with a console warning. The slice keys its IoC service, its `$configs` entry and its Pinia store id on
`Entity.name`, which is safe only while every slice sits in one chunk: a minifier names classes per chunk, so two
lazily loaded slices can get the same name and share an IoC key and a store id. Import slices eagerly, as the
scaffold's routes do, and the route views too: a view loaded with `() => import(…)` that uses a slice can move slice
modules into a shared chunk of their own. `vite build` should list one app chunk; raise
`build.chunkSizeWarningLimit` for its 500 kB notice rather than split. Hand-rolling a navbar
instead of `useNavigation()` forfeits that config-driven shell; only `users/` + `user-plugin` are auth-coupled.

**Token economy.** Prefer heading-scoped reads — `get_package(id, section, heading)` — over pulling a whole
large section. When scaffolding multiple slices, read **one** generated slice in full, then template the
rest: `List.vue`, `ListItem.vue` and `SelectorList.vue` are model-agnostic (they render `item.$title`), so
only `Form.vue` and `FilterAdv.vue` change per entity.

## MCP server

The Regira MCP server (`https://mcp.regira.com/mcp`) has full knowledge of every front-end module,
including ones not yet installed locally. Use it to discover and read guides on demand:

Parameter names are **not** uniform across these tools — the search term is `query` on one, `pattern` on
another and `task` on a third, and a package is `id` everywhere except `search_docs`, where `package` scopes
the search. Copy the call form below rather than inferring it from a neighbouring tool; where a package is
taken, `id`, `pkg` and `package` all resolve, so a wrong guess costs nothing.

| Tool                      | Call                                                                                        | Purpose                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `list_packages`           | `list_packages(category: "vue")`                                                            | Browse the front-end module catalog.                                                                                                 |
| `recommend_packages`      | `recommend_packages(feature: "…", platform: "frontend")`                                    | First-pass package discovery. `search_packages(query: "…")` for keywords.                                                            |
| `get_package_card`        | `get_package_card(id: "regira_modules.vue.entities")`                                       | **Orient first** — the must-know card; often enough on its own.                                                                      |
| `get_package_toc`         | `get_package_toc(id: "regira_modules.vue.entities")`                                        | List a package's documentation sections.                                                                                             |
| `get_section_toc`         | `get_section_toc(id: "regira_modules.vue.ui", section: "ui.signatures")`                    | List a section's headings before loading content.                                                                                    |
| `get_package`             | `get_package(id: "regira_modules.vue.ui", section: "ui.examples", heading: "Modal, Icons")` | Read the actual guidance, scoped. `heading` takes a comma-separated list; `maxChars` / `page` paginate.                              |
| `get_example`             | `get_example(id: "regira_modules.vue.entities", pattern: "owned collection")`               | Pull only matching examples. `section` scopes it.                                                                                    |
| `search_docs`             | `search_docs(query: "…", package: "regira_modules.vue.ui")`                                 | When you don't know where a topic lives — searches every package at once.                                                            |
| `list_types` / `get_type` | `get_type(id: "regira_modules.vue.ui", typeName: "useFeedback")`                            | **One symbol, one call** — exact signature from the `.d.ts` map. Composables and component prop types are indexed, not just classes. |

Context economy: orient with `get_package_card` first; read only your tier's primary guides in full; for
everything else prefer `get_section_toc` + heading-scoped `get_package` (several headings in one call,
comma-separated) and `get_example(pattern: …)` over whole-section reads. When you
**delegate reference-mining to a sub-agent**, ask it for distilled patterns + the 3–4 files worth cloning —
never a verbatim dump of every file (that alone can cost 100k+ tokens for little gain).

**Checking one signature: use `get_type`.** `get_type(id: "regira_modules.vue.ui", typeName: "useFeedback")` returns the
declaration in a single call. Reach for the installed `dist/**/*.d.ts` (in `node_modules/@regira/modules`) when you want to _browse_ a module's
surface — locating the right file first costs several shell round-trips, which is enough friction that
guessing starts to look cheaper than verifying. It never is: `useFeedback`, `useOwnedCollection` and
`useDetails` are the three most-misremembered shapes in this library.

**Components answer to the same call, under a different name.** A `.vue` build emits an anonymous default
export, so a component is never indexed — its authored contract is, as `<Component>Props` / `<Component>Emits`
/ `<Component>Slots`. `get_type(id: "regira_modules.vue.ui", typeName: "ConfirmButton")` resolves to those types for you and
says which of the three exist; for slots, events and defaults that the prop type cannot carry, the source of
truth is `get_package(id: "regira_modules.vue.ui", section: "ui.signatures")`.

## Pre-flight checklist

- [ ] **Probe the install before reading further.** `@regira/modules` installs from the npm registry
      (a plain `npm install @regira/modules` — always the latest published version) with a prebuilt
      `dist/` — a normal, fast registry install; no `git`
      binary, no on-install build. Run the `npm install` first and surface any blocker before spending
      context on guides. (Only when pinning an unreleased commit use
      `"@regira/modules": "github:Regira/Regira-Modules"` — that path needs `git` on `PATH`, can resolve over
      SSH, and runs the package's full `prepack` build on install, routinely past a 2-minute shell
      timeout; run it detached and poll rather than reading a timeout as failure.) No NuGet and no
      license key on the front-end.
- [ ] Peers + toolchain installed from the **known-good dependency set** (`entities.setup` → Install) in
      one `npm install` — the majors move as a set (`vue-router 5` → `vite 8` → `typescript 6` /
      `vue-tsc 3`); do not resolve them one `ERESOLVE` at a time.
- [ ] **Authentication is optional.** Do not assume the auth plugin is required; follow the _Running
      without authentication_ recipe in `entities.setup` to run without a login.
- [ ] **Optional: type the client from the API's OpenAPI** (`entities.patterns` → _Type the client from the
      API's OpenAPI_). Generated types keep nested fields in step with the server; the scaffolded slices build
      without them, and you hand-write the model classes either way.
- [ ] The primary guides **for the chosen tier** (full tier: `entities.instructions` + `entities.setup`) are read
      before generating slices, services, composables, or the app shell — their workflow sections in full, the
      rest by heading as the task needs it (_Reading order_ below).
- [ ] **Restyling never requires forking the library.** Theme tokens, stable `rg-*`/`is-*` css hooks,
      typed slots, contract-typed replacement skins, and `scaffold.mjs --ui <Component>` ejects cover
      every customization level — see `regira_modules.vue.ui` → `ui.customize`.
- [ ] Verify the SPA with `npm run build` (`vue-tsc -b && vite build`) in the generated app — not only a typecheck:
      `vue-tsc` alone can pass while the Vite build fails.
- [ ] **The app's `AGENTS.md`** at the repository root records the SPA's facts beside the API's: the
      `@regira/modules` version, the dev server port, the scaffolded slices and the ejected components. Read it
      first in an existing app; a new app writes it from the template in the back-end bootstrap,
      `get_bootstrap_guide(heading: "The app's own AGENTS.md")`. A SPA without a Regira API writes the same file and
      leaves out the back-end lines.

## Reading order (start here)

> **Building a React SPA?** Skip this guide: `get_package(id: "regira_modules.react", section: "react.instructions")`
> → `react.examples` → `core.examples`.

Minimum viable read: the card, then the workflow sections of `entities.instructions`. Everything below
that is fetched by heading when the current task needs it — `get_section_toc` first, then the one heading.
Loading a whole reference section is the exception, not the on-ramp.

0. `get_package_card id="regira_modules.vue.entities"` — the must-know bullets (built-ins checklist,
   owned-collection rule, save/paging contract). Orient here; it decides which sections you need at all.
1. `get_package id="regira_modules.vue.entities" section="entities.instructions"` — the entity-slice
   workflow and conventions (incl. the list-vs-search / simple-vs-complex composable mapping). Read the
   workflow before writing a slice; leave the gotcha and troubleshooting tables for symptom lookup.
2. `section="entities.setup"` — the new-project template (Vite + Pinia + vue-router): `main.ts`,
   `App.vue`, router, plugin install order, **required-vs-optional plugins**, **running with or without
   authentication**, the npm install (no alias needed), the **full project structure** (per-entity folder
   set incl. `selecting/`, plus `components/`, `infrastructure/`, `config.json` + `app-config.ts`), and
   **Bootstrap 5** styling.
3. `section="entities.namespaces"` (exact import specifiers) + `section="entities.signatures"` (entity-side
   signatures) + `regira_modules.vue.ui` → `section="ui.signatures"` (the **kit's** components and
   composables — `useFeedback`, `ConfirmButton`, `NullableCheckBox`, `Tab`, the inputs) — consult while
   coding. `ui.signatures` is not optional reading: the kit is what a hand-written view calls, and its member
   arities are the most commonly extrapolated-and-wrong shapes in the library. **Never guess** a front-end
   import or signature; `get_type` settles a single one in one call.
4. `section="entities.examples"` (simple + standard slices) / `section="entities.advanced.example"`
   (complex slice), then `section="entities.patterns"` (child collections, trees, JSON lookups, typing
   the client from OpenAPI, custom endpoints) — load on demand.

## Front-end module family

The CRUD client `regira_modules.vue.entities` wires onto sibling modules:

| Module id                                                           | Role                                                                                   |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `regira_modules.vue.entities`                                       | CRUD client: models, services, search/paging, overview/details/form composables        |
| `regira_modules.vue.ioc`                                            | DI container (`$services`, `get()`)                                                    |
| `regira_modules.vue.http`                                           | shared axios instance + query strings                                                  |
| `regira_modules.vue.app`                                            | app lifecycle (`AppStatus`, `$setAppStatus`) + culture                                 |
| `regira_modules.vue.ui`                                             | icon / loading / modal / feedback components and plugins                               |
| `regira_modules.vue.auth`                                           | bearer-token auth (**optional**)                                                       |
| `regira_modules.vue.lang`                                           | i18n (`$t`)                                                                            |
| `regira_modules.vue.directives`, `.formatters`, `.online`, `.debug` | smaller helpers                                                                        |
| `regira_modules.io`                                                 | `FileHelper` / `ImageHelper` (uploads, blob/base64/url, image ops)                     |
| `regira_modules.react`                                              | experimental React 19 / React Router 8 hooks over `core`; no tiers, scaffold or UI kit |

## You are the Vue 3 / TypeScript / Vite expert

These guides cover Regira's front-end modules only. General front-end concerns — dev server, proxy, CORS,
bundling, the build — are yours to own. Style with **Bootstrap 5**. When a Regira import, signature, or
option is unconfirmed, **stop and ask**; do not invent it — verify against `entities.namespaces` /
`entities.signatures` and the installed `dist/**/*.d.ts`.

## Following conventions

Follow the prescribed conventions by default; deviate deliberately, not by defaulting to a remembered
pattern, and declare any **intended deviations** and why. This applies especially to the **build tier**
(`entities.instructions` → _How much to build_) — declare which one and reuse the library data layer and
generic views (`EntityOverview` / `EntityForm`) rather than re-implementing them —
the **per-entity slice / project structure** (`entities.setup` → _Project structure_), and **Bootstrap 5**
styling (`entities.setup` → _Bootstrap — main.ts_). The scaffolded templates are **indicative of
functionality, not appearance** — their default styling is deliberately plain, and **improving it is
encouraged and expected**; the app-owned shell components go one step further and may be **replaced
outright** by your own design, not merely restyled. The customization ladder in `regira_modules.vue.ui` → `ui.customize` (theme
tokens → `rg-*` css hooks → slots → contract-typed replacement → `scaffold.mjs --ui` eject) covers every
level; what you preserve is the contract (composables, props/emits/slots, DI, plugin order, routing,
`_deleted` marking, `rg-*`/`is-*` hooks), not the look.

## App-quality defaults (apply unless the user opts out)

- **Prefer the provided components — for the UI kit.** Reach for a library built-in and
  restyle/wrap/eject it before writing a new one (pager, spinner, toast, modal, tab strip, confirm
  button, autocomplete, account form): their behaviour lives in the `use*` composables, so a rewrite
  re-earns it from scratch.
- **The app shell is yours to design.** The scaffolded shell components (`layout/`, `entity-navigation/`,
  the views) are app-owned **default implementations of a functionality**, not a prescribed look — replace
  any of them outright with your own design whenever the app calls for it (`entities.shell.template` →
  _Default implementations, not requirements_). Use the generated ones as-is when no stronger design is
  called for.
- **Keep the functionality when you replace a component.** A custom design may not silently drop what the
  component it replaced provided — every entity manageable, server-side paging + count + filtering,
  confirmed delete, related records openable from where they're shown, pooled (reactive) relation labels,
  visible feedback/loading, the **full** account surface when auth is requested (sign in, forgot, reset,
  change password, sign out, and sign-up when visitors create their own account: `auth.instructions` →
  _Sign-up_), a language selector when multilanguage. Checklist:
  `entities.instructions` → _Functionality contract_. If the **user** asks for less, build what they asked
  — the rule is against losing a capability by accident, not against a smaller scope.
- **Responsive layout, always** — unless the user explicitly requests otherwise. Bootstrap grid with
  breakpoint variants, `d-none d-md-inline` button labels (the button keeps that text in `aria-label`: a hidden
  label names nothing — `ui.instructions` → _Gotchas_), `d-none d-md-block` to drop list columns on
  small screens, `$screen` for JS-side switches (`entities.patterns` → _Overview list layout_).
- **Tabs for big forms.** When an entity form grows beyond a handful of fields or has related data
  (children, links, trees), split it with hash-routed tabs — a main `#form` tab plus related-data tabs
  (`entities.patterns` → _Tabbed forms_; always `:use-route-nav="!isPopup"`).
- **Auth means the full account surface, shown on time.** Wire login **and** forgot/reset/change
  password with the provided components (`vue/auth`), and sign-up when visitors create their own account
  (`auth.instructions` → _Sign-up_), and pop the login modal immediately for anonymous
  users instead of rendering a dashboard they can't use (`auth.instructions` → _Account UI_).
- **Role gating uses `authStore.hasRole(...)`,** never `hasPermission` (that reads a `permissions` claim
  the standard Identity backend doesn't mint); a role-gated route uses `meta.policy`, never `beforeEnter`
  (`auth.instructions` → _Route guard_). A `--no-auth` app with roles of its own has no guard to read
  `meta.policy` (`entities.patterns` → _Permission-gated UI_). The full backend-to-SPA chain is `Regira.Security` →
  security.instructions → _Roles end-to-end_ (`how_to` key `roles-end-to-end`).
- **Multilanguage means a visible selector.** Wire `LangSelector` (from `vue/lang`) into the header
  whenever the app is multilanguage. The account forms are English until they get `labels` (`auth.instructions`
  → _Account UI_), so pass translated ones wherever the app uses them.
- **Group form fields** with `FormSection` (+ `FormLabel`, `input-group` icon prefixes) instead of flat
  field lists.
- **Every component you add or modify gets deliberate styling and placement.** Spacing (`mb-2`/`mb-3`,
  `gap-*`), alignment (`align-items-center`), and a gap between an icon and its label are part of the
  work, not polish for later — a dropped-in component with none reads as unfinished.

## Code-generation workflow

1. Confirm the target is a Vue 3 SPA (a React 19 SPA: `regira_modules.react` → react.instructions instead; not an
   SPA: the back-end `get_bootstrap_guide`).
2. Choose the entity slices the app needs (one slice per entity).
3. **Hand-author `package.json`** from the known-good dependency set (`entities.setup` → Install) and run
   one `npm install`. Do **not** run `npm create vue@latest` — it prompts interactively and cannot be
   driven headless, and its output then blocks step 5: `scaffold.mjs --shell` refuses to overwrite the
   generated `index.html` without `--force`, and that file has no `#modals` teleport host — so every
   modal, `FormModalButton` and `ConfirmButton` silently opens nothing.
4. Orient with `get_package_card(id: "regira_modules.vue.entities")`, then read the core sections of
   `entities.instructions` and `entities.setup` (via MCP `get_package`). Troubleshooting/lookup tables are
   symptom-driven — fetch a heading when you hit the symptom, not up front. For one exact signature call
   `get_type`; for a set of them read `entities.signatures` / `ui.signatures` by heading rather than whole.
5. Scaffold the app shell — `node node_modules/@regira/modules/_template/scaffold.mjs --shell` (`--no-auth`
   for a no-auth app) writes the root toolchain (`index.html`, `vite.config.ts`, `tsconfig*`), `main.ts`,
   `App.vue`, router, dashboard/navbar, layout, views, `config.json` + `app-config.ts` (full source:
   `entities.shell.template`), skipping files that already exist. `vite.config.ts` serves on port 5173 and proxies to
   `https://localhost:7001`: point the proxy at the API, and set `server.port` (with `strictPort: true`) when the
   ports are prescribed.
6. Scaffold each entity slice with `node node_modules/@regira/modules/_template/scaffold.mjs <Entity>`
   (add `--no-auth` for a no-auth app), then customize the `(c)` files; consult `entities.namespaces` / `entities.signatures` for exact
   imports/signatures and `entities.patterns` for recipes. Re-running the scaffold over an existing slice
   needs `--overwrite-slice` (`--force` deliberately excludes slices). For an entity that owns files/pictures,
   `scaffold.mjs <Entity> --attachments` also writes the shared file slice and wires it into the model and
   service; you add the tab.
7. Close every scaffold `TODO` — `grep -rn TODO src` comes back empty. Each marks what the scaffold could not
   guess (model and form fields, list and selector columns, filter fields, the config's icon); fill it in or
   delete it, along with the hint comment around it.
8. Verify with `npm run build` (`vue-tsc -b && vite build`; `vue-tsc` alone can pass while Vite fails), then
   **drive the app in a browser** — a green build proves
   compilation only. Any browser you can drive will do: one your environment provides as a tool, or a short
   headless script with Playwright (`npm i -D playwright`, `npx playwright install chromium`); read its console
   as well as the page. Judge the console after sign-in: a first load signed out logs a `401` per view, and a
   reload of a role-gated page the user may not open logs `403`s before the guard redirects to `forbidden`: both
   expected (`auth.instructions` → _What a first load shows_). Walk the runtime checklist in `entities.instructions` (save twice, filter + reopen,
   empty/new-row paths) and check the main views at a mobile viewport before calling anything responsive.
