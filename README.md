# Regira Modules

[![npm](https://img.shields.io/npm/v/@regira/modules.svg)](https://www.npmjs.com/package/@regira/modules)
[![license](https://img.shields.io/npm/l/@regira/modules.svg)](https://github.com/Regira/Regira-Modules/blob/main/LICENSE)
[![docs](https://img.shields.io/badge/docs-regira.github.io-blue.svg)](https://regira.github.io/Regira-Modules/)

**The Regira front-end library.** TypeScript building blocks for single-page apps that run against a
Regira.Entities API: an entity/CRUD client, HTTP, dependency injection, JWT authentication, i18n, formatters and a
UI kit. Use them from **Vue 3**, from **React 19** (experimental), or from plain TypeScript.

- **Entities / CRUD** — describe an entity once (model, service, config) and get a searchable overview, a details
  page, a create/edit form and a filter, backed by a shared HTTP client and a pooled entity cache.
- **One core, two frameworks** — the behaviour lives in a framework-free core; the Vue composables and the React
  hooks are thin wrappers over the same controllers, so both get the same rules from one implementation.
- **App scaffolding (Vue)** — one command writes a type-checked app shell, one more per entity writes a complete CRUD
  slice.
- **Typed, per-module entries** — every module is its own ESM entry with full type declarations.
- **Agent-ready** — the hosted Regira MCP server serves the same guides to coding agents.

📖 **Documentation: [regira.github.io/Regira-Modules](https://regira.github.io/Regira-Modules/)**

## Installation

```bash
npm install @regira/modules
```

This writes a caret range of the latest published version to `package.json`; don't pin a specific version by
hand.

`axios` and `date-fns` are required peers. The framework peers are optional — install those of the layer you use:

| Your app                     | Install alongside                                                      |
| ---------------------------- | ---------------------------------------------------------------------- |
| Vue 3                        | `vue@^3.5` `vue-router@^5` `pinia@^3` `axios@^1` `date-fns@^4`         |
| React 19 (experimental)      | `react@^19` `react-dom@^19` `react-router@^8` `axios@^1` `date-fns@^4` |
| Plain TypeScript (core only) | `axios@^1` `date-fns@^4`                                               |

Each module is imported through its own subpath; no alias or path mapping is needed:

```ts
import { EntityServiceBase } from "@regira/modules/vue/entities"
import { useAxios } from "@regira/modules/vue/http"
```

## Getting started

### Vue

The package ships its reference app as a template. Scaffold the app shell once, then one slice per entity:

```bash
node node_modules/@regira/modules/_template/scaffold.mjs --shell     # app shell (--no-auth for apps without login)
node node_modules/@regira/modules/_template/scaffold.mjs Product     # a complete CRUD slice for Product
```

The scaffolded views define behaviour, not appearance — restyle them freely. The UI kit and formatters also work
à la carte in any Vue 3 app. Start with the [Getting started guide](https://regira.github.io/Regira-Modules/guide/getting-started)
and the [Entities reference](https://regira.github.io/Regira-Modules/reference/vue-entities/); the public sample app
[Regira-PIM-Admin](https://github.com/Regira/Regira-PIM-Admin) shows a complete app.

### React (experimental)

`@regira/modules/react` provides hooks over the same controllers, an app-wide `createRegira` / `RegiraProvider`,
and React Router glue. It requires React Router 8 with a data router and has no UI kit: the hooks return state and
actions, and the app renders them. The API may change in a minor release.

```ts
import { createRegira, RegiraProvider, entityRoutes } from "@regira/modules/react"
import { initAxios } from "@regira/modules/core"
```

See the [React reference](https://regira.github.io/Regira-Modules/reference/react/).

### Without a framework

`@regira/modules/core` holds the framework-free half: the entity model and services, the shared axios instance, the
service container, formatters, the auth service and token stores, translations, and the mapping of a failed request
to form errors. See the [Core reference](https://regira.github.io/Regira-Modules/reference/core/).

### Styling

```ts
import "@regira/modules/style.css" // the styles the components rely on
import "@regira/modules/theme.css" // optional: the library's finished look over Bootstrap 5
```

The Vue UI kit and the scaffolded views use Bootstrap 5 markup; Bootstrap is not a peer dependency, so the app
installs `bootstrap@^5.3` itself.

## Modules

### Vue

| Module                                                                          | Import                           | Purpose                                                                             |
| ------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------- |
| [Entities](https://regira.github.io/Regira-Modules/reference/vue-entities/)     | `@regira/modules/vue/entities`   | CRUD client: services, Pinia stores, overview / details / form / filter composables |
| [HTTP](https://regira.github.io/Regira-Modules/reference/vue-http/)             | `@regira/modules/vue/http`       | Shared axios instance and request helpers                                           |
| [IoC](https://regira.github.io/Regira-Modules/reference/vue-ioc/)               | `@regira/modules/vue/ioc`        | Service container                                                                   |
| [Auth](https://regira.github.io/Regira-Modules/reference/vue-auth/)             | `@regira/modules/vue/auth`       | JWT bearer authentication, login and account forms                                  |
| [UI](https://regira.github.io/Regira-Modules/reference/vue-ui/)                 | `@regira/modules/vue/ui`         | Components and plugins: modal, feedback, paging, loading, autocomplete, tabs, icons |
| [App](https://regira.github.io/Regira-Modules/reference/vue-app/)               | `@regira/modules/vue/app`        | App lifecycle and culture                                                           |
| [Lang](https://regira.github.io/Regira-Modules/reference/vue-lang/)             | `@regira/modules/vue/lang`       | Translations (i18n)                                                                 |
| [Formatters](https://regira.github.io/Regira-Modules/reference/vue-formatters/) | `@regira/modules/vue/formatters` | Date, number, currency and percentage formatting                                    |
| [Directives](https://regira.github.io/Regira-Modules/reference/vue-directives/) | `@regira/modules/vue/directives` | Custom directives                                                                   |
| [Online](https://regira.github.io/Regira-Modules/reference/vue-online/)         | `@regira/modules/vue/online`     | Connectivity state                                                                  |
| [Debug](https://regira.github.io/Regira-Modules/reference/vue-debug/)           | `@regira/modules/vue/debug`      | Debug helpers                                                                       |
| [Vue Helper](https://regira.github.io/Regira-Modules/reference/vue-helper/)     | `@regira/modules/vue/vue-helper` | Composition helpers                                                                 |

### React (experimental)

| Module                                                            | Import                  | Purpose                                                            |
| ----------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------ |
| [React](https://regira.github.io/Regira-Modules/reference/react/) | `@regira/modules/react` | Hooks over the core controllers, app-wide state, React Router glue |

### Core (framework-free)

| Module                                                                      | Import                       | Purpose                                                                      |
| --------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| [Core](https://regira.github.io/Regira-Modules/reference/core/)             | `@regira/modules/core`       | Entity model and services, HTTP, IoC, formatters, auth service, translations |
| [Utilities](https://regira.github.io/Regira-Modules/reference/utilities/)   | `@regira/modules/utilities`  | Array, string, file and promise helpers                                      |
| [Extensions](https://regira.github.io/Regira-Modules/reference/extensions/) | `@regira/modules/extensions` | Prototype extensions (e.g. dates)                                            |
| [TreeList](https://regira.github.io/Regira-Modules/reference/treelist/)     | `@regira/modules/treelist`   | Tree data structure and traversal                                            |
| [Events](https://regira.github.io/Regira-Modules/reference/events/)         | `@regira/modules/events`     | Lightweight event mixin                                                      |
| [IO](https://regira.github.io/Regira-Modules/reference/io/)                 | `@regira/modules/io`         | File and image helpers                                                       |

<details>
<summary>Dormant modules — kept for existing apps, not for new code</summary>

| Module                                                                               | Import                     | Notes                                                              |
| ------------------------------------------------------------------------------------ | -------------------------- | ------------------------------------------------------------------ |
| [Entities (legacy)](https://github.com/Regira/Regira-Modules/tree/main/src/entities) | `@regira/modules/entities` | Exports nothing; use `@regira/modules/vue/entities`                |
| [Firebase](https://github.com/Regira/Regira-Modules/tree/main/src/firebase)          | `@regira/modules/firebase` | Realtime Database REST `EntityService` and `AuthenticationService` |
| [Identity](https://github.com/Regira/Regira-Modules/tree/main/src/identity)          | `@regira/modules/identity` | `IdentityManager`: login/refresh state with auto-refresh           |

</details>

## AI agents (MCP)

The hosted Regira MCP server serves these modules' guides, alongside the Regira back-end packages, so a coding agent
can look them up on demand:

```json
{ "mcpServers": { "regira": { "type": "http", "url": "https://mcp.regira.com/mcp" } } }
```

## Changelog

Release notes for every version are in [CHANGELOG.md](https://github.com/Regira/Regira-Modules/blob/main/CHANGELOG.md).

## Contributing

Development setup, the release flow and repository conventions are in
[CONTRIBUTING.md](https://github.com/Regira/Regira-Modules/blob/main/CONTRIBUTING.md).

## License

Apache License 2.0 — see [LICENSE](https://github.com/Regira/Regira-Modules/blob/main/LICENSE). This library
contains no license validation. The Regira back-end packages are licensed separately — see
[Regira-Packages licensing](https://github.com/Regira/Regira-Packages/blob/main/licensing.md).
