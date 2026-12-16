# Regira Modules

`@regira/modules` — the Regira front-end library: TypeScript and Vue 3 building blocks (entities/CRUD,
http, ioc, auth, ui, formatters, …) that pair with the Regira back-end packages.

## Documentation

**[regira.github.io/Regira-Modules](https://regira.github.io/Regira-Modules/)** publishes all of the
below as a searchable site — the same markdown, cross-linked, with a module sidebar.

Each module ships a developer README (linked below) with deeper guides under its `docs/` folder where
present. Building a Vue 3 SPA against a Regira.Entities API? Start with the
[entities client](src/vue/entities/README.md); otherwise pick a module from the tables.

**Vue modules**

| Module                           | Developer docs                                     |
| -------------------------------- | -------------------------------------------------- |
| Entities (Vue CRUD client)       | [src/vue/entities](src/vue/entities/README.md)     |
| HTTP (shared axios + helpers)    | [src/vue/http](src/vue/http/README.md)             |
| IoC (service container)          | [src/vue/ioc](src/vue/ioc/README.md)               |
| Auth (JWT bearer auth)           | [src/vue/auth](src/vue/auth/README.md)             |
| UI (components & plugins)        | [src/vue/ui](src/vue/ui/README.md)                 |
| App (lifecycle & culture)        | [src/vue/app](src/vue/app/README.md)               |
| Lang (i18n)                      | [src/vue/lang](src/vue/lang/README.md)             |
| Formatters                       | [src/vue/formatters](src/vue/formatters/README.md) |
| Directives                       | [src/vue/directives](src/vue/directives/README.md) |
| Online (connectivity)            | [src/vue/online](src/vue/online/README.md)         |
| Debug                            | [src/vue/debug](src/vue/debug/README.md)           |
| Vue Helper (composition helpers) | [src/vue/vue-helper](src/vue/vue-helper/README.md) |

**React (experimental)**

| Module                                                                             | Developer docs                   |
| ---------------------------------------------------------------------------------- | -------------------------------- |
| React (hooks over the Vue modules' controllers, app-wide state, React Router glue) | [src/react](src/react/README.md) |

**Core (framework-agnostic)**

| Module                                                                                                                    | Developer docs                             |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Core (the framework-free half of the Vue modules, for an app without Vue)                                                 | [src/core](src/core/README.md)             |
| Utilities                                                                                                                 | [src/utilities](src/utilities/README.md)   |
| Extensions                                                                                                                | [src/extensions](src/extensions/README.md) |
| TreeList                                                                                                                  | [src/treelist](src/treelist/README.md)     |
| Events                                                                                                                    | [src/events](src/events/README.md)         |
| IO (file/image helpers)                                                                                                   | [src/io](src/io/README.md)                 |
| Entities (dormant — legacy entity client; the `@regira/modules/entities` subpath exists, but its barrel currently exports nothing) | [src/entities](src/entities)               |
| Firebase (dormant — Realtime Database REST `EntityService` + `AuthenticationService`)                                     | [src/firebase](src/firebase)               |
| Identity (dormant — `IdentityManager`: login/refresh state with auto-refresh, broadcasting via Events)                    | [src/identity](src/identity)               |

> Consuming the library is covered under **Install** below.

## Updating

```bash
npx npm-check-updates
npx npm-check-updates -u

npm install

npm audit fix
```

## Publish

Publishing to the npm registry runs through [`.github/workflows/publish-npm.yml`](.github/workflows/publish-npm.yml). Release flow:

1. Bump the version (or verify it already exceeds the last published release):
    ```bash
    npm version patch --no-git-tag-version
    ```
    (`patch` covers fixes and doc-only changes, `minor` backward-compatible features, `major` breaking
    changes. Published npm versions are immutable, so the new version must exceed the last release —
    if it was already bumped since the last publish, reuse that bump rather than adding another.)
2. In `CHANGELOG.md`, turn the **Unreleased** block into a `## <version> — <date>` heading and consolidate
    it into sections ([AGENTS.md](AGENTS.md) §8).
3. Merge the release into `main`, then tag the merge commit there and push the tag:
    ```bash
    git checkout main && git pull
    git tag v<version> && git push origin v<version>   # <version> = the version in package.json
    ```
    The workflow verifies the tag matches `package.json`, the tagged commit is on `main`, the version is
    not already on npm, and the changelog has the dated release heading; it then type-checks, tests,
    builds (via `prepack`), and publishes with provenance. It can also be run manually from the Actions
    tab, started from the version tag under *Use workflow from*.

The workflow needs the `NPM_TOKEN` repository secret. For the first publish this must be an
all-packages (or org-scoped) npm access token — a granular token cannot be scoped to a package that
does not exist on the registry yet. After the first publish it can be swapped for a granular token
narrowed to read/write on the `@regira/modules` package.

## Install

Published to the npm registry as [`@regira/modules`](https://www.npmjs.com/package/@regira/modules)
(source: https://github.com/Regira/Regira-Modules):

```bash
npm install @regira/modules
```

`npm install` resolves the **latest published version** and writes the caret range to `package.json` —
don't pin a specific version by hand.

`package.json` defines full `exports` subpaths, so consumers import the published specifiers directly — no
Vite alias or tsconfig path required:

```ts
import { EntityBase } from "@regira/modules/vue/entities"
import { useAxios } from "@regira/modules/vue/http"
```

<details><summary>Legacy <code>@/regira</code> alias (opt-in)</summary>

Redundant with the `exports` subpaths above — use it only for an app already written against the
`@/regira/*` specifier.

_vite.config.ts_

```ts
resolve: {
    alias: [
        // order is important!
        { find: "@/regira", replacement: fileURLToPath(new URL("./node_modules/@regira/modules/dist", import.meta.url)) },
        { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
    ]
}
```

_tsconfig.app.json_

```json
  "compilerOptions": {
    "paths": {
      "@/regira/*": ["./node_modules/@regira/modules/dist/*"],
      "@/*": ["./src/*"]
    },
  }
```

</details>

## Symlinks (legacy)

```bash
mkdir "node_modules\@regira"
mklink /J "node_modules\@regira\modules" "C:\Projects\Regira\Regira-Modules\src"
```

> The junction has to sit at the scoped path — a directory name cannot contain `/`, so the `@regira`
> folder must exist before the link is created.

_vite.config.ts_

```ts
  // ...
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
    preserveSymlinks: true
  },
  // ...
  server: {
    fs: {
      allow: [
        "C:/Projects/Regira" // add to enable symlink...
      ]
    }
  }
```

## License

Apache License 2.0 — see [LICENSE](LICENSE). This library contains no license validation. The Regira back-end packages have their own licensing — see [Regira-Packages licensing](https://github.com/Regira/Regira-Packages/blob/main/licensing.md).
