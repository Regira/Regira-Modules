# Regira — App Shell Template (scaffold)

The **one-time app shell** that hosts your entity slices: bootstrap (`main.ts`, `App.vue`), runtime config,
router, the config-driven **dashboard + navbar**, layout chrome, the account/password-recovery UI (auth
builds), error views, and infrastructure. It ships as
a **copy-on-disk template** in the package — scaffold it once per app, then scaffold entity slices into it
with [entities.template.md](entities.template.md).

## Default implementations, not requirements

Every component the shell generates — `Dashboard`, `NavBar`, `NavSearch`, `TheHeader`, `TheFooter`, `Main`,
`HomeView`, the error views — is **one working implementation** of a piece of functionality, written into
your app as **app-owned source**. Designing your own is expected, not a deviation: **replace any of them
outright** with a component of your own — a sidebar instead of a navbar, a landing page instead of a tile
grid, a command palette instead of the search box — and restructure/restyle the layout freely. Reach for
the generated ones as the **fallback when no stronger design is called for**: a working baseline, never a
ceiling. Load-bearing is the _wiring_ (plugin install order in `main.ts`, the config-driven
`useNavigation`, the router / `app-config` contract) and the functionality below — not the markup.

**What any redesign must keep available** — the shell's share of the
[functionality contract](entities.instructions.md) → _Functionality contract_ (that table also covers the
slice-level capabilities: relation buttons, pooling, paging, confirmed delete):

- **Every entity reachable _and_ manageable, driven by the config map** — render `useNavigation()`'s trees
  (`$configs` + `config.json → navigation`) in whatever chrome you design: a sidebar, a launcher, a search
  palette, in-context links. A hand-written link list forfeits the config-driven shell — newly scaffolded
  slices then stop appearing on their own.
- **The search entry**, whenever `config.json → navigation.search` names an entity — any control that routes
  to that overview with `q` qualifies.
- **Feedback + loading around the router view** (`Feedback`, `LoadingContainer` in `App.vue`) — where every
  save, error and busy state surfaces.
- **The full account surface** on auth builds — sign in, forgot password, reset password, change password,
  sign out — plus the login modal shown to anonymous users on protected routes rather than a dashboard they
  can't act on. The generated shell wires all five (`App.vue` login + recovery modals,
  `components/users/ForgotPasswordForm`, `views/ResetPasswordView` on `/reset-password`, `AccountView`
  change-password, header sign-out); sign-up, for an app whose visitors create their own account, is the app's to add
  (`auth.instructions` → _Sign-up_); a redesign keeps every one of them reachable
  (see the auth module's `auth.instructions` → _Account UI_).
- **The 401 / 403 / 404 views** on their routes.
- **A visible language selector** when the app is multilanguage (`LangSelector`, `vue/lang`).

**And the behaviours that live in the shell components, not their CSS** — reuse the component, or
re-implement the behaviour in your own:

- **Navbar dropdowns are a self-contained Vue toggle** (`NavBar.vue`: an `openId` ref + `v-click-outside`),
  not Bootstrap's JS — the shell imports Bootstrap **CSS only** (see [Bootstrap](#bootstrap) below). If you
  re-author them with `data-bs-toggle="dropdown"` you must also `import "bootstrap/dist/js/bootstrap.bundle.min.js"`;
  the CSS alone never opens a dropdown. Simplest: keep `NavBar.vue` and restyle around it. Without Bootstrap's JS,
  `.dropdown-menu-end` alone does not right-align a menu either: its CSS keys on the `data-bs-popper` attribute
  that JS sets, so add `data-bs-popper="static"` to the menu, or use `end-0`.
- **Nav/dashboard entries are `router-link`s to `{ name: routeName, query: initialQuery }`** — keep the
  `initialQuery` (an entry can carry a preset filter; vue-router's active class ignores the query, so entries of one
  route that differ only in it all show active: compare `route.query` yourself or give each its own route), and when you render a link as a tile/card keep
  `text-decoration-none`, or the nav collapses to bare underlined `<a>`s.
- **Modals teleport into `#modals`** — keep that host `<div>` in `index.html`, or every popup silently fails
  to mount. `--shell` won't overwrite an existing `index.html` without `--force`, so verify the host is
  present after scaffolding.

## How to use

```bash
# from your app root, with regira installed + the toolchain from entities.setup.md → Install:
node node_modules/@regira/modules/_template/scaffold.mjs --shell            # auth-on app shell
node node_modules/@regira/modules/_template/scaffold.mjs --shell --no-auth  # no-auth app shell
```

`--shell` writes the root toolchain (`index.html`, `vite.config.ts`, `tsconfig*`, `env.d.ts`) + `src/**` +
`public/config.json` + `public/data/translations.json` + `public/favicon.svg` into the current app, **skipping any file that
already exists** (pass `--force` to overwrite — e.g. to replace the `npm create vue` files). Only
`package.json` is yours to author — copy the known-good dependency set from
[entities.setup.md → Install](entities.setup.md#install). Then scaffold entities: `scaffold.mjs <Entity>` registers
each slice in `src/entities/index.ts`.

> **`--no-auth`** strips the auth wiring (lines tagged `@auth:only` / blocks between `@auth:block-start` and
> `@auth:block-end`, the `#loginModal` host in `index.html` among them) and omits the auth-only files
> (`infrastructure/user-plugin.ts`, `infrastructure/permissions.ts`, `shims.d.ts`, `views/AccountView.vue`,
> `views/ResetPasswordView.vue`, `views/Unauthorized.vue` with its `/401` route, `components/users/ForgotPasswordForm.vue`). JSON has no comments to carry a marker, so it drops the auth-only
> keys by name: `clientApp` from `config.json`, and the account and sign-in texts from
> `translations.json`. The default build strips the inverse `@noauth:*` markers. Both variants build green. See
> [entities.setup.md → Running without authentication](entities.setup.md#running-without-authentication).

Every library import uses the **plain npm specifier** (`@regira/modules/…`); app-local imports use the `@ → src`
alias. Verify any API in [entities.signatures.md](entities.signatures.md) / [entities.namespaces.md](entities.namespaces.md).

---

# Toolchain

The root-level build tooling — a known-good Vite + `vue-tsc` setup that builds green with the generated
shell and slices. Styles come from the npm `bootstrap` / `bootstrap-icons` packages (imported in
`main.ts`), so no CDN links are needed.

## `index.html`

```html
<!doctype html>
<html lang="en">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <title>My App</title>
    </head>
    <body>
        <div id="app"></div>
        <div id="modals" class="fixed-top"></div>
        <!-- @auth:block-start -->
        <div id="loginModal" class="fixed-top"></div>
        <!-- @auth:block-end -->
        <script type="module" src="/src/main.ts"></script>
    </body>
</html>
```

## `vite.config.ts`

```ts
import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"

export default defineConfig({
    plugins: [vue()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version) },
    server: {
        port: Number(process.env.PORT) || 5173, // honor a harness/preview-assigned PORT (Vite ignores it by default)
        strictPort: false, // true when the port is prescribed: fail rather than move to the next free one, and when it is
        // listed in the API's AccountEmails:AllowedOrigins: a moved port is another origin, and password recovery answers 400
        // config.json → api is "/api": the SPA calls its own origin, in development as in production, and this
        // forwards /api to the API. Set the target to the API's launch URL (launchSettings.json → applicationUrl): its HTTPS
        // one, or its http:// one for an API that serves HTTP only in development. The API serves its routes under the
        // "api" prefix. See entities.setup.md → The URL contract
        proxy: { "/api": { target: "https://localhost:7001", changeOrigin: true, secure: false, xfwd: true } },
    },
})
```

## `env.d.ts`

```ts
/// <reference types="vite/client" />

declare const __APP_VERSION__: string
```

## `tsconfig.json`

```json
{
    "files": [],
    "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.app.json" }]
}
```

## `tsconfig.app.json`

```json
{
    "compilerOptions": {
        "composite": true,
        "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",

        "target": "ESNext",
        "module": "ESNext",
        "moduleResolution": "Bundler",
        "lib": ["ESNext", "DOM", "DOM.Iterable"],
        "types": ["vite/client"],

        "jsx": "preserve",
        "jsxImportSource": "vue",

        "strict": true,
        "noUnusedLocals": false,
        "noUnusedParameters": false,
        "noFallthroughCasesInSwitch": true,

        "verbatimModuleSyntax": true,
        "isolatedModules": true,
        "skipLibCheck": true,
        "esModuleInterop": true,
        "resolveJsonModule": true,
        "useDefineForClassFields": true,
        "noEmit": true,

        "paths": { "@/*": ["./src/*"] }
    },
    "include": ["env.d.ts", "src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"]
}
```

## `tsconfig.node.json`

```json
{
    "compilerOptions": {
        "composite": true,
        "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",

        "target": "ESNext",
        "module": "ESNext",
        "moduleResolution": "Bundler",
        "lib": ["ESNext"],
        "types": ["node"],

        "strict": true,
        "verbatimModuleSyntax": true,
        "isolatedModules": true,
        "skipLibCheck": true,
        "noEmit": true
    },
    "include": ["vite.config.ts"]
}
```

---

# Bootstrap

## `src/main.ts`

```ts
import { createApp } from "vue"
import { createPinia } from "pinia"
import type { RouteRecordRaw } from "vue-router"
import { initAxios } from "@regira/modules/vue/http"
import { plugin as servicesPlugin, type IServiceProvider } from "@regira/modules/vue/ioc"
import { plugin as appPlugin, AppStatus, whenAppReady } from "@regira/modules/vue/app"
import { plugin as langPlugin } from "@regira/modules/vue/lang"
import { useLang } from "@regira/modules/vue/lang" // document.title, and (auth) the signed-in account's culture
import { iconPlugin, screenPlugin, loadingPlugin, feedbackPlugin } from "@regira/modules/vue/ui"
import { focus, grow, clickOutside } from "@regira/modules/vue/directives"
import "bootstrap/dist/css/bootstrap.min.css"
import "bootstrap-icons/font/bootstrap-icons.css"
import "@regira/modules/style.css"
import "@regira/modules/theme.css" // the professional look (surfaces, one-field selectors, chips, modals) — opt-in, drop it for plain Bootstrap
import "@/assets/theme.scss" // the app theme — MUST come after bootstrap + regira styles so its overrides win
import { plugin as authPlugin, LocalStorageTokenManager } from "@regira/modules/vue/auth" // @auth:only
import { plugin as userPlugin } from "@/infrastructure/user-plugin" // @auth:only
import { plugin as langStoragePlugin } from "@/infrastructure/lang-plugin"
import { preloaderPlugin, defaultPoolCache, PoolCache } from "@regira/modules/vue/entities"
import { plugin as debugPlugin } from "@regira/modules/vue/debug"
import dateExtensions from "@regira/modules/extensions/date-extensions"
import entityPlugins from "@/entities"
import { routerFactory } from "@/router"
import appConfig, { createConfig } from "@/app-config"
import App from "@/App.vue"

dateExtensions.use() // serialize Dates to JSON as local time with their UTC offset

fetch(`${appConfig.baseUrl}/config.json`)
    .then((r) => r.json())
    .then(async (raw) => {
        const config = createConfig(raw)
        const axios = initAxios({ api: config.api, includeCredentials: config.includeCredentials })
        const translations = await fetch(`${appConfig.baseUrl}/data/translations.json`).then((r) => r.json())

        const app = createApp(App)
        app.use(createPinia())
        app.use(appPlugin, { culture: config.culture })
        app.use(servicesPlugin, {
            configure: (sp: IServiceProvider) => sp.add("axios", () => axios).add(PoolCache.name, () => defaultPoolCache),
        })

        app.use(iconPlugin, { source: "bs" })
        app.use(screenPlugin)
        app.use(loadingPlugin) // the built-in spinner; pass { img } to show your own image instead
        app.use(feedbackPlugin, { autoHideDelay: 2500 })
        app.use(langPlugin, { defaultLang: "en", messages: translations })
        app.use(langStoragePlugin) // restores the language picked on an earlier visit and saves every change

        document.title = useLang().translateMessage(config.title) || document.title // browser-tab title from config.title (culture-keyed); re-set on culture change if you localize it

        app.use(focus)
        app.use(grow)
        app.use(clickOutside)

        const entityRoutes: Array<RouteRecordRaw> = []
        app.use(entityPlugins, { routes: entityRoutes })
        app.use(routerFactory([...entityRoutes]))
        app.use(preloaderPlugin)
        app.use(debugPlugin, { isDebug: config.isDebug })

        // @auth:block-start
        const { setLangCode } = useLang()
        app.use(authPlugin, {
            axios,
            tokenManager: new LocalStorageTokenManager(),
            clientApp: config.clientApp,
            loginUrl: config.loginUrl, // unset: login() posts to "auth" under the axios base — set only for another endpoint
            onAuthenticationChange: (auth) => {
                app.config.globalProperties.$setAppStatus(auth.isAuthenticated ? AppStatus.Ready : AppStatus.Init)
                if (auth.isAuthenticated && auth.culture) setLangCode(auth.culture.split("-")[0])
                // the pool is per tab: the next account must not see the previous one's rows
                if (!auth.isAuthenticated) defaultPoolCache.clear()
            },
        })
        app.use(userPlugin)
        // @auth:block-end

        app.config.globalProperties.$setAppStatus(AppStatus.Mounting)
        app.mount("#app")
        app.config.globalProperties.$setAppStatus(AppStatus.Ready) // @noauth:only — no auth → advance to Ready manually
        await whenAppReady()
    })
```

## `src/assets/theme.scss`

The app's theme lives here — never in forked library css. Override Bootstrap's **component-level** vars
(precompiled Bootstrap 5.3 bakes colors into per-component vars — `:root { --bs-primary }` alone recolors
almost nothing) plus the library's `--rg-*` tokens and `rg-*`/`is-*` class hooks. See the ui module's
customize guide for the full ladder.

```scss
// App theme — loaded after bootstrap.min.css + @regira/modules/style.css + @regira/modules/theme.css, so everything here wins.
:root {
    // library tokens (see ui.customize.md for the full list); theme.css derives the rest from --rg-accent
    // --rg-accent: #0d6efd;
    // --rg-radius: 0.5rem;                        // controls and buttons
    // --rg-surface-radius: 0.75rem;               // cards, lists, modals
    // --rg-page-bg: var(--bs-tertiary-bg);         // the page behind the surfaces
    // --rg-deleted-bg: rgba(220, 53, 69, 0.25);   // pending-delete rows/chips
    // global bootstrap knobs
    // --bs-link-color-rgb: 13, 110, 253;
}

// Accent swap — theme.css already points .btn-primary, the outline buttons, pagination and the focus ring at
// --rg-accent. Without theme.css, precompiled Bootstrap reads component-level vars:
// .btn-primary {
//     --bs-btn-bg: var(--rg-accent);
//     --bs-btn-border-color: var(--rg-accent);
// }
// .pagination {
//     --bs-pagination-active-bg: var(--rg-accent);
//     --bs-pagination-active-border-color: var(--rg-accent);
// }

// The page's own vertical rhythm — without it the first slice control (the inline filter's .input-group)
// sits flush against the header. .form-toolbar's `position: sticky; top: 0` below assumes this gap exists.
.page > main {
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
}

// App-level conventions the entity slices use:
.striped > *:nth-child(even) {
    background-color: var(--bs-secondary-bg, #e9ecef);
}

// `.entity-list` containment (zeroed .row gutter margins + min-width:0 on the cells, so text-truncate can
// clip and the row never drags the page sideways) ships in @regira/modules/style.css — do NOT redeclare it.
// It sets no `overflow`, by design. Opt a single list into sideways scrolling with .entity-list--scroll-x.

// The app-owned wrapper around FormButtonsRow. Deliberately NOT `.form-buttons` — that class is the
// library component's own root, and a rule on it would apply to both the wrapper and the component
// inside it (doubled padding, a second border, a nested sticky context).
// Raising `top` to clear a fixed navbar also applies inside modals, where there is no navbar —
// reset it with `.modal & { top: 0 }` if you do.
.form-toolbar {
    position: sticky;
    top: 0;
    z-index: 100;
    background-color: var(--bs-body-bg, #fff);
}
```

⚠️ **Never zero the container padding to "fix" horizontal overflow** —
`@media (max-width: 576px) { .page > .container-fluid { padding: 0 } }` makes it worse, not better: that
padding is exactly what cancels Bootstrap's negative `.row` margins, so removing it turns a 0px page
overflow into ~12px. Overflow comes from a row that cannot shrink; fix it in the row's columns.

## `src/App.vue`

```vue
<script setup lang="ts">
import { computed, ref, watch } from "vue" // @auth:only
import { Feedback, LoadingContainer } from "@regira/modules/vue/ui"
import { LoginModal, LoginForm, ForgotPasswordModal, useAuthStore } from "@regira/modules/vue/auth" // @auth:only
import ForgotPasswordForm from "@/components/users/ForgotPasswordForm.vue" // @auth:only
import { AppStatus } from "@regira/modules/vue/app"
import TheHeader from "@/components/layout/TheHeader.vue"
import TheFooter from "@/components/layout/TheFooter.vue"
import Main from "@/components/layout/Main.vue"

// @auth:block-start
const authStore = useAuthStore()
// isRequired is route-driven (auth enabled + no allowAnonymous meta), so on any protected route — home
// included — an unauthenticated visitor gets the sign-in modal immediately, before any 401.
const showLogin = computed(() => authStore.isRequired && !authStore.isAuthenticated)

// LoginForm's "Forgot password?" button only EMITS — without this it does nothing. Swap the login modal
// for the recovery one (never both at once) and swap back when the user returns to sign-in.
const forgotUsername = ref<string>()
const showForgot = ref(false)
function handleForgotPassword(username?: string) {
    forgotUsername.value = username
    showForgot.value = true
}
// Clear the recovery step whenever the login gate closes — the v-if alone only HIDES it, so leaving to an
// anonymous route (or signing in elsewhere) and coming back would reopen recovery instead of sign-in.
watch(showLogin, (gateOpen) => {
    if (!gateOpen) showForgot.value = false
})
// @auth:block-end
</script>

<template>
    <div class="page">
        <header class="container-fluid bg-body-tertiary"><TheHeader /></header>
        <section class="container-fluid position-relative overflow-hidden">
            <Feedback :feedback="$feedback" :enable-error-popup="true" />
        </section>
        <main class="container-fluid">
            <!-- @auth:block-start -->
            <LoadingContainer :is-loading="$appStatus !== AppStatus.Ready && (!$auth.enabled || $auth.isAuthenticated)">
            <!-- @auth:block-end -->
            <!-- @noauth:block-start -->
            <LoadingContainer :is-loading="$appStatus !== AppStatus.Ready">
            <!-- @noauth:block-end -->
                <Main />
            </LoadingContainer>
        </main>
        <footer class="container-fluid bg-body-tertiary"><TheFooter /></footer>

        <!-- @auth:block-start -->
        <Teleport to="#loginModal">
            <!-- v-if (not :is-visible): unmounting removes mask + dialog atomically — no stranded overlay.
                 No X while sign-in is required: closing would leave a page that needs it. A gate widened to an
                 on-demand sign-in (a loginRequested ref) shows the X there; clear the request on @close. -->
            <LoginModal v-if="showLogin && !showForgot" :title="$t('signIn')" :show-close="!authStore.isRequired">
                <!-- the form's texts are English until they get labels: these follow the app's language -->
                <LoginForm
                    :labels="{
                        username: $t('username'),
                        password: $t('password'),
                        signIn: $t('signIn'),
                        signingIn: $t('signingIn'),
                        forgotPassword: $t('forgotPassword'),
                        failed: $t('signInFailed'),
                        lockedOut: $t('lockedOut'),
                        notConfirmed: $t('notConfirmed'),
                    }"
                    @forgot-password="handleForgotPassword"
                />
            </LoginModal>
            <!-- the library ships the recovery MODAL, not the form — slot in the app's own (users/).
                 `showLogin &&` matters: without it, authenticating by another path (token refresh, a sign-in
                 in a second tab) leaves this modal stranded over an authenticated app.
                 @close is the modal's header X or Esc, which would otherwise do nothing. -->
            <ForgotPasswordModal
                v-if="showLogin && showForgot"
                :username="forgotUsername"
                :title="$t('forgotPasswordTitle')"
                @close="showForgot = false"
                v-slot="{ username }"
            >
                <ForgotPasswordForm :username="username" @login="showForgot = false" />
            </ForgotPasswordModal>
        </Teleport>
        <!-- @auth:block-end -->
    </div>
</template>
```

---

# Runtime config

## `public/config.json`

```json
{
    "clientApp": "my-app",
    "api": "/api",
    "includeCredentials": false,
    "isDebug": false,
    "culture": "en-US",
    "title": { "en": "My App" },
    "navigation": {
        "groups": [{ "id": "Main", "title": "main", "icon": "bi bi-grid" }],
        "dashboard": [["Main", []]],
        "navbar": [],
        "search": ""
    }
}
```

## `public/favicon.svg`

A placeholder icon, so a page load asks for no missing `/favicon.ico` — replace it with the app's own.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <rect width="32" height="32" rx="6" fill="#0d6efd" />
    <path d="M9 16h14M16 9v14" stroke="#fff" stroke-width="3" stroke-linecap="round" />
</svg>
```

## `public/data/translations.json`

```json
{
    "account": { "en": "Account" },
    "addNewFile(s)": { "en": "Add new file(s)" },
    "advancedSearch": { "en": "Advanced search" },
    "backToSignIn": { "en": "Back to sign in" },
    "browseAll": { "en": "Browse all" },
    "cancel": { "en": "Cancel" },
    "changePassword": { "en": "Change password" },
    "changePasswordFailed": { "en": "Unfortunately, changing the password failed." },
    "chooseNewPassword": { "en": "Choose a new password" },
    "clear": { "en": "Clear" },
    "close": { "en": "Close" },
    "confirmPassword": { "en": "Confirm password" },
    "create": { "en": "Create" },
    "created": { "en": "Created" },
    "createItem": { "en": "Create '{title}'" },
    "currentPassword": { "en": "Current password" },
    "delete": { "en": "Delete" },
    "deleteFolder": { "en": "Delete {folder} and the {count} file(s) in it?" },
    "deleteItem": { "en": "Delete {title}?" },
    "description": { "en": "Description" },
    "download": { "en": "Download" },
    "dropFilesHere": { "en": "Drop files here, or click, to add them to {folder}" },
    "edit": { "en": "Edit" },
    "emptyFolder": { "en": "Empty — not saved until it holds a file" },
    "fileCount": { "en": "{count} file(s)" },
    "files": { "en": "Files" },
    "filter": { "en": "Filter" },
    "filtersAreApplied": { "en": "Filters are applied" },
    "forgotPassword": { "en": "Forgot password?" },
    "forgotPasswordTitle": { "en": "Forgot password" },
    "invalidResetLink": { "en": "This recovery link is invalid or incomplete. Request a new one from the sign-in screen." },
    "keywords": { "en": "Keywords" },
    "lockedOut": { "en": "Try again in 5 min." },
    "main": { "en": "Main" },
    "menu": { "en": "Menu" },
    "moveIntoSelf": { "en": "A folder cannot be moved into itself or one of its subfolders." },
    "moveTo": { "en": "Move to" },
    "name": { "en": "Name" },
    "nameInvalid": { "en": "A name cannot be empty, contain / or \\, or be . or .." },
    "new": { "en": "New" },
    "newFolder": { "en": "New folder" },
    "newPassword": { "en": "New password" },
    "noResults": { "en": "No results" },
    "notConfirmed": { "en": "This account is not confirmed yet. Follow the link we mailed you." },
    "notSavedYet": { "en": "Not saved yet" },
    "overview": { "en": "Overview" },
    "password": { "en": "Password" },
    "passwordChanged": { "en": "Password changed." },
    "passwordReset": { "en": "Password reset." },
    "passwordsDontMatch": { "en": "Passwords don't match." },
    "pathTooLong": { "en": "A path cannot be longer than 256 characters, folders included." },
    "popOut": { "en": "Open in new tab" },
    "quantity": { "en": "Quantity" },
    "recoveryMailFailed": { "en": "Sending the recovery link failed. Please try again." },
    "recoveryMailSent": { "en": "If that account exists, a recovery link is on its way." },
    "remove": { "en": "Remove" },
    "rename": { "en": "Rename" },
    "replaceFile": { "en": "Replace file" },
    "resetPassword": { "en": "Reset password" },
    "resetPasswordFailed": { "en": "Unfortunately, resetting the password failed." },
    "restore": { "en": "Restore" },
    "results": { "en": "results" },
    "save": { "en": "Save" },
    "search": { "en": "Search" },
    "searchIn": { "en": "Search {title}" },
    "select": { "en": "Select" },
    "selected": { "en": "Selected" },
    "sendRecoveryLink": { "en": "Send recovery link" },
    "signIn": { "en": "Sign in" },
    "signInFailed": { "en": "Unfortunately, signing in failed." },
    "signingIn": { "en": "Signing in ..." },
    "signOut": { "en": "Sign out" },
    "upload": { "en": "Upload" },
    "username": { "en": "Username" }
}
```

## `src/app-config.ts`

```ts
const { BASE_URL, MODE } = import.meta.env
const appConfig: Record<string, any> = { baseUrl: BASE_URL.replace(/\/$/, ""), env: MODE }

// pick the env-specific value when a key is keyed by Vite MODE, else the value as-is
const pick = (cfg: any, key: string) => cfg[key]?.[appConfig.env] ?? cfg[key]

export function createConfig(raw: Record<string, any>) {
    for (const key of Object.keys(raw)) appConfig[key] = pick(raw, key)
    return appConfig
}
export function useConfig() {
    return appConfig
}
export default appConfig
```

---

# Router

## `src/router/index.ts`

```ts
export { default, default as routerFactory } from "./router"
```

## `src/router/router.ts`

```ts
import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router"
import staticRoutes from "./routes"

export default function routerFactory(entityRoutes: Array<RouteRecordRaw>) {
    return createRouter({
        history: createWebHistory(import.meta.env.BASE_URL),
        routes: [...staticRoutes, ...entityRoutes],
        linkActiveClass: "active",
    })
}
```

## `src/router/routes.ts`

```ts
import type { RouteRecordRaw } from "vue-router"
import HomeView from "@/views/HomeView.vue"
import AccountView from "@/views/AccountView.vue" // @auth:only
import ResetPasswordView from "@/views/ResetPasswordView.vue" // @auth:only
import NotFound from "@/views/NotFound.vue"
import Forbidden from "@/views/Forbidden.vue"
import Unauthorized from "@/views/Unauthorized.vue" // @auth:only

// login is driven by the App.vue modal (auth-on); routes without allowAnonymous are treated as protected // @auth:only
// — home included: an anonymous visitor gets the sign-in modal, not a dashboard they can't act on // @auth:only
const routes: Array<RouteRecordRaw> = [
    { path: "/", name: "home", component: HomeView }, // @auth:only
    { path: "/", name: "home", component: HomeView, meta: { allowAnonymous: true } }, // @noauth:only
    { path: "/account", name: "account", component: AccountView }, // @auth:only
    // the recovery mail links here — allowAnonymous, or the visitor who forgot their password can't reach it // @auth:only
    { path: "/reset-password", name: "resetPassword", component: ResetPasswordView, meta: { allowAnonymous: true } }, // @auth:only
    { path: "/401", name: "unauthorized", component: Unauthorized, props: (to) => ({ url: to.query.url }), meta: { allowAnonymous: true } }, // @auth:only
    { path: "/403", name: "forbidden", component: Forbidden, props: (to) => ({ url: to.query.url }) },
    { path: "/404", name: "notFound", component: NotFound, props: (to) => ({ url: to.query.url }), meta: { allowAnonymous: true } },
    {
        path: "/:pathMatch(.*)*",
        name: "catchAll",
        redirect: (from) => ({ name: "notFound", params: {}, query: { url: from.fullPath } }),
        meta: { allowAnonymous: true },
    },
]

export default routes
```

---

# Entity aggregator

## `src/entities/index.ts`

```ts
import type { App } from "vue"
import type { RouteRecordRaw } from "vue-router"

// node scaffold.mjs <Entity> registers each slice it generates here — its import and its entry in plugins:
//   import { plugin as productPlugin } from "./products"
//   export const plugins = [productPlugin]
export const plugins: any[] = []

export default {
    install(app: App<Element>, { routes }: { routes: Array<RouteRecordRaw> }) {
        plugins.forEach((plugin) => app.use(plugin as any, { routes }))
    },
}
```

---

# App shell — entity-navigation

## `src/components/entity-navigation/functions.ts`

```ts
import { computed, getCurrentInstance } from "vue"
import { useRouter } from "vue-router" // @auth:only
import { type IConfig, importDashboard, importNavbar, buildNavigationTree } from "@regira/modules/vue/entities"
import { routeAllows, useAuthStore } from "@regira/modules/vue/auth" // @auth:only
import { useConfig } from "@/app-config"

// reads config.json → navigation + the collected $configs, builds the dashboard/navbar trees
export function useNavigation() {
    const app = getCurrentInstance()!
    const {
        navigation: { groups, dashboard, navbar, search },
    } = useConfig()

    const configs = Object.values(app.appContext.config.globalProperties.$configs) as Array<IConfig>
    // @auth:block-start
    // an entry shows when the route guard would let this user open its overview: the meta.policy / meta.permissions a
    // slice's setup.ts puts on its routes. Recomputed on sign-in, since the policies read the auth store
    const router = useRouter()
    const authStore = useAuthStore()
    const hasAccess = (config: IConfig) => {
        const name = `${config.key}Overview`
        return !router.hasRoute(name) || routeAllows(router.resolve({ name }), authStore)
    }
    // @auth:block-end
    // gate entries by anything of your own here // @noauth:only
    const hasAccess = (_config: IConfig) => true // @noauth:only

    const dashboardTree = computed(() => buildNavigationTree(importDashboard({ groups, entities: dashboard, configs, hasAccess })))
    const navbarTree = computed(() => buildNavigationTree(importNavbar({ groups, entities: navbar, configs, hasAccess })))
    const searchItemConfig = computed(() => configs.find((c) => c.key === search))

    return { dashboardTree, navbarTree, searchItemConfig }
}
```

## `src/components/entity-navigation/index.ts`

```ts
export * from "./functions"
export { default as Dashboard } from "./Dashboard.vue"
export { default as NavBar } from "./NavBar.vue"
export { default as NavSearch } from "./NavSearch.vue"
```

## `src/components/entity-navigation/Dashboard.vue`

```vue
<script setup lang="ts">
import type { RouteLocationRaw, LocationQueryRaw } from "vue-router"
import { Icon } from "@regira/modules/vue/ui"
import type { INavItem } from "@regira/modules/vue/entities"
import { useNavigation } from "./functions"
const { dashboardTree } = useNavigation()
const to = (v: INavItem): RouteLocationRaw => ({ name: v.routeName, query: (v.initialQuery ?? {}) as LocationQueryRaw })
</script>
<template>
    <div v-if="dashboardTree">
        <template v-for="group in dashboardTree.roots" :key="group.value.id">
            <section v-if="group.children.length" class="mb-4">
                <h3 class="mb-3"><Icon :name="group.value.icon ?? ''" class="me-1" /> {{ $t(group.value.title) }}</h3>
                <div class="row row-cols-2 row-cols-sm-3 row-cols-md-4 row-cols-lg-6 g-3">
                    <div v-for="node in group.children" :key="node.value.id" class="col">
                        <router-link :to="to(node.value as INavItem)" class="dashboard-card card h-100 text-center text-decoration-none py-3">
                            <Icon :name="node.value.icon ?? ''" size="xl" />
                            <div class="mt-2 small">{{ $t(node.value.title) }}</div>
                        </router-link>
                    </div>
                </div>
            </section>
        </template>
    </div>
</template>

<style scoped>
.dashboard-card {
    color: inherit;
    transition:
        box-shadow 0.15s ease,
        transform 0.15s ease;
}
.dashboard-card:hover {
    box-shadow: 0 0.25rem 0.75rem rgba(0, 0, 0, 0.1);
    transform: translateY(-2px);
}
</style>
```

## `src/components/entity-navigation/NavBar.vue`

```vue
<script setup lang="ts">
import { ref } from "vue"
import type { RouteLocationRaw, LocationQueryRaw } from "vue-router"
import { Icon } from "@regira/modules/vue/ui"
import { isNavItem, type INavItem } from "@regira/modules/vue/entities"
import { useNavigation } from "./functions"
const { navbarTree } = useNavigation()
const openId = ref<string>()
const to = (v: INavItem): RouteLocationRaw => ({ name: v.routeName, query: (v.initialQuery ?? {}) as LocationQueryRaw })
</script>
<template>
    <ul v-if="navbarTree" class="navbar-nav me-auto">
        <li
            v-for="node in navbarTree.roots"
            :key="node.value.id"
            class="nav-item"
            :class="{ dropdown: !isNavItem(node.value) }"
            v-click-outside="
                () => {
                    if (openId === node.value.id) openId = undefined
                }
            "
        >
            <router-link v-if="isNavItem(node.value)" class="nav-link" :to="to(node.value as INavItem)" :aria-label="$t(node.value.title)">
                <Icon :name="node.value.icon ?? ''" /><span class="d-sm-none d-lg-inline ms-1">{{ $t(node.value.title) }}</span>
            </router-link>
            <template v-else>
                <a
                    class="nav-link dropdown-toggle"
                    href="#"
                    :aria-label="$t(node.value.title)"
                    @click.prevent="openId = openId === node.value.id ? undefined : node.value.id"
                >
                    <Icon :name="node.value.icon ?? ''" /><span class="d-sm-none d-lg-inline ms-1">{{ $t(node.value.title) }}</span>
                </a>
                <ul class="dropdown-menu" :class="{ show: openId === node.value.id }">
                    <li v-for="child in node.children" :key="child.value.id">
                        <router-link class="dropdown-item" :to="to(child.value as INavItem)">{{ $t(child.value.title) }}</router-link>
                    </li>
                </ul>
            </template>
        </li>
    </ul>
</template>
```

## `src/components/entity-navigation/NavSearch.vue`

The header's search box is a `<form>` with a submit button of its own, so a test or a style addressing "the form's
submit button" reaches it first: scope to `main form`.

```vue
<script setup lang="ts">
import { ref } from "vue"
import { useRouter } from "vue-router"
import { IconButton } from "@regira/modules/vue/ui"
import { useNavigation } from "./functions"
const router = useRouter()
const q = ref("")
const { searchItemConfig } = useNavigation()
function handleSearch() {
    const cfg = searchItemConfig.value
    if (!cfg) return
    router.push({ name: `${cfg.key}Overview`, query: q.value ? { q: q.value } : {} })
    q.value = ""
}
</script>
<template>
    <form v-if="searchItemConfig" class="d-flex" @submit.prevent="handleSearch">
        <!-- overviewTitle is an i18n KEY, not a label — interpolating it raw renders "Search products". -->
        <input
            v-model.trim="q"
            type="search"
            class="form-control me-2"
            :placeholder="$t('searchIn', { title: $t(searchItemConfig.overviewTitle || '') })"
        />
        <IconButton icon="search" class="btn-outline-primary" type="submit" :aria-label="$t('search')" />
    </form>
</template>
```

---

# App shell — layout

## `src/components/layout/Main.vue`

```vue
<script setup lang="ts">
import { RouterView } from "vue-router"
</script>
<template><RouterView /></template>
```

## `src/components/layout/TheHeader.vue`

```vue
<script setup lang="ts">
import { computed, ref } from "vue"
import { useAuthStore, getAccountName } from "@regira/modules/vue/auth" // @auth:only
import { useConfig } from "@/app-config"
import { NavBar, NavSearch } from "@/components/entity-navigation"

const { title } = useConfig()
const open = ref(false)
const closeMenu = () => (open.value = false)
const authStore = useAuthStore() // @auth:only
const logout = () => authStore.logout() // @auth:only
// resolved from $auth (the store the auth plugin was configured with); not every JWT carries a displayName claim // @auth:only
const accountLabel = computed(() => getAccountName()) // @auth:only
</script>
<template>
    <nav class="navbar navbar-expand-sm" v-click-outside="closeMenu">
        <div class="container-fluid">
            <router-link class="navbar-brand" :to="{ name: 'home' }">{{ $tm(title) }}</router-link>
            <button class="navbar-toggler" type="button" :aria-label="$t('menu')" :aria-expanded="open" @click.stop="open = !open">
                <span class="navbar-toggler-icon"></span>
            </button>
            <div class="collapse navbar-collapse" :class="{ show: open }">
                <!-- @auth:block-start -->
                <!-- the menu and the search open pages that read the API: hidden while auth is on and nobody is signed in, so a search from the sign-in or reset page opens no page that answers 401 -->
                <!-- an app with public (allowAnonymous) entity pages drops these two v-ifs. $auth is a union (GlobalAuth): test $auth.enabled first, or read useAuthStore().isAuthenticated (auth.instructions → $auth global) -->
                <NavBar v-if="!$auth.enabled || $auth.isAuthenticated" @select="closeMenu" />
                <!-- @auth:block-end -->
                <!-- @noauth:block-start -->
                <NavBar @select="closeMenu" />
                <!-- @noauth:block-end -->
                <div class="d-flex ms-auto align-items-center gap-2">
                    <!-- @auth:block-start -->
                    <NavSearch v-if="!$auth.enabled || $auth.isAuthenticated" @search="closeMenu" />
                    <!-- @auth:block-end -->
                    <!-- @noauth:block-start -->
                    <NavSearch @search="closeMenu" />
                    <!-- @noauth:block-end -->
                    <!-- @auth:block-start -->
                    <router-link v-if="$auth.enabled && $auth.isAuthenticated" class="nav-link" :to="{ name: 'account' }" @click="closeMenu">
                        <!-- the $t fallback guards a token with no name claims at all — never an empty (invisible) link -->
                        {{ accountLabel ?? $t("account") }}
                    </router-link>
                    <button v-if="$auth.enabled && $auth.isAuthenticated" class="btn btn-outline-secondary btn-sm" @click="logout">
                        {{ $t("signOut") }}
                    </button>
                    <!-- @auth:block-end -->
                </div>
            </div>
        </div>
    </nav>
</template>
```

## `src/components/layout/TheFooter.vue`

```vue
<script setup lang="ts">
import { useConfig } from "@/app-config"

const { title } = useConfig()
const year = new Date().getFullYear()
</script>
<template>
    <div class="d-flex justify-content-between w-100 py-2 text-body-secondary">
        <span>&copy; {{ year }} {{ $tm(title) }}</span>
    </div>
</template>
```

---

# Account UI (auth-only)

The password-recovery flow the library does **not** ship as a ready component: `vue/auth` exports
`ForgotPasswordModal` (chrome + a scoped default slot) and the `useForgotPasswordForm` composable, but no
`ForgotPasswordForm` — the form is app-owned, so it lands here. `App.vue` slots it into the modal; the
reset half is `views/ResetPasswordView.vue` on the `/reset-password` route.

## `src/components/users/ForgotPasswordForm.vue`

```vue
<script setup lang="ts">
import { useRouter } from "vue-router"
import { useForgotPasswordForm, type ForgotPasswordFormProps, type ForgotPasswordFormEmits } from "@regira/modules/vue/auth"

const emit = defineEmits<ForgotPasswordFormEmits>()
const props = defineProps<ForgotPasswordFormProps>()

const router = useRouter()
// The API mails `siteUrl` with "?token=…" as its query string, so it must be the ABSOLUTE url of the reset PAGE.
// Passing location.origin (a tempting shortcut) lands the recovery link on the dashboard, where nothing
// reads the token. router.resolve keeps it correct under a non-root Vite base.
const siteUrl = new URL(router.resolve({ name: "resetPassword" }).href, location.origin).href
const { username, isLoading, isFormValid, isSuccess, handleSubmit } = useForgotPasswordForm(props, emit, { siteUrl })
</script>

<template>
    <form @submit.prevent="handleSubmit">
        <!-- deliberately the same answer whether or not the account exists — do not leak which usernames are real -->
        <div v-if="isSuccess" class="alert alert-success">{{ $t("recoveryMailSent") }}</div>
        <div v-if="isSuccess === false" class="alert alert-danger">{{ $t("recoveryMailFailed") }}</div>
        <div v-if="!isSuccess" class="mb-3">
            <label class="form-label">{{ $t("username") }}</label>
            <input v-model.trim="username" type="text" class="form-control" autocomplete="username" :disabled="isLoading" v-focus />
        </div>
        <div class="d-flex gap-2">
            <button v-if="!isSuccess" type="submit" class="btn btn-primary" :disabled="isLoading || !isFormValid">
                {{ $t("sendRecoveryLink") }}
            </button>
            <button type="button" class="btn btn-link" @click="emit('login', username)">{{ $t("backToSignIn") }}</button>
        </div>
    </form>
</template>
```

---

# Views

## `src/views/HomeView.vue`

```vue
<script setup lang="ts">
import { useConfig } from "@/app-config"
import { Dashboard } from "@/components/entity-navigation"
const { title } = useConfig()
</script>
<template>
    <section>
        <h1 class="text-center my-4">{{ $tm(title) }}</h1>
        <Dashboard />
    </section>
</template>
```

## `src/views/AccountView.vue`

Auth-only (omitted on `--no-auth`): the signed-in user's account page, reached from the header's
displayName link. Hosts `ChangePasswordForm` from the auth module.

```vue
<script setup lang="ts">
import { computed } from "vue"
import { ChangePasswordForm, getAccountName } from "@regira/modules/vue/auth"
import { FormSection } from "@regira/modules/vue/ui"

// resolved from $auth — the store the auth plugin was configured with, NOT necessarily the module's
// default useAuthStore(); not every JWT carries a displayName claim, hence the $t fallback below
const accountName = computed(() => getAccountName())
</script>
<template>
    <section>
        <h1 class="my-4">{{ accountName ?? $t("account") }}</h1>
        <div class="row mb-3">
            <div class="col-md-8 col-lg-6">
                <FormSection :title="$t('changePassword')">
                    <!-- username feeds the hidden password-manager field; labels follow the app's language -->
                    <ChangePasswordForm
                        :username="accountName"
                        :labels="{
                            currentPassword: $t('currentPassword'),
                            newPassword: $t('newPassword'),
                            confirmPassword: $t('confirmPassword'),
                            mismatch: $t('passwordsDontMatch'),
                            submit: $t('changePassword'),
                            succeeded: $t('passwordChanged'),
                            failed: $t('changePasswordFailed'),
                        }"
                    />
                </FormSection>
            </div>
        </div>
    </section>
</template>
```

## `src/views/ResetPasswordView.vue`

Auth-only (omitted on `--no-auth`): the landing page for the recovery mail's link, on `/reset-password`.
Anonymous by design — the visitor cannot sign in yet.

```vue
<script setup lang="ts">
import { computed } from "vue"
import { useRoute, useRouter } from "vue-router"
import { ResetPasswordForm } from "@regira/modules/vue/auth"
import { FormSection } from "@regira/modules/vue/ui"

const route = useRoute()
const router = useRouter()

// ?token=… from the recovery link. A repeated param (?token=a&token=b) parses as an array — anything but
// a single string counts as no token, so a malformed link shows the notice instead of reaching the form.
const token = computed(() => (typeof route.query.token === "string" ? route.query.token : undefined))
// the API base64-encodes { Token, Username } into the link — decode the username for the hidden
// password-manager field so the browser can file the new password under the right account
const username = computed<string | undefined>(() => {
    try {
        return JSON.parse(atob(token.value!))?.Username
    } catch {
        return undefined // malformed/absent token: the form still works, just without the association
    }
})
</script>

<template>
    <section>
        <h1 class="my-4">{{ $t("resetPassword") }}</h1>
        <div class="row">
            <div class="col-md-8 col-lg-6">
                <FormSection v-if="token" :title="$t('chooseNewPassword')">
                    <!-- @login fires from the success message's "Sign in" button: home is protected, so the login modal pops there; with a public home bind requestLogin instead (auth.instructions → Show the login form on time) -->
                    <ResetPasswordForm
                        :token="token"
                        :username="username"
                        :labels="{
                            newPassword: $t('newPassword'),
                            confirmPassword: $t('confirmPassword'),
                            mismatch: $t('passwordsDontMatch'),
                            submit: $t('resetPassword'),
                            succeeded: $t('passwordReset'),
                            signIn: $t('signIn'),
                            failed: $t('resetPasswordFailed'),
                        }"
                        @login="router.push({ name: 'home' })"
                    />
                </FormSection>
                <p v-else class="text-danger">{{ $t("invalidResetLink") }}</p>
            </div>
        </div>
    </section>
</template>
```

## `src/views/NotFound.vue`

```vue
<script setup lang="ts">
defineProps<{ url?: string }>()
</script>
<template>
    <section>
        <h1>404 — page not found</h1>
        <p>
            Page <router-link :to="url ?? '/'">{{ url }}</router-link> was not found.
        </p>
    </section>
</template>
```

## `src/views/Forbidden.vue`

```vue
<script setup lang="ts">
defineProps<{ url?: string }>()
</script>
<template>
    <section>
        <h1>403 — forbidden</h1>
        <p class="text-danger">
            You are not authorized to view <router-link v-if="url" :to="url">{{ url }}</router-link>.
        </p>
    </section>
</template>
```

## `src/views/Unauthorized.vue`

```vue
<script setup lang="ts">
defineProps<{ url?: string }>()
</script>
<template>
    <section>
        <h1>401 — unauthorized</h1>
        <p>
            Please sign in to view <router-link :to="url ?? '/'">{{ url }}</router-link>.
        </p>
    </section>
</template>
```

---

# Infrastructure

## `src/infrastructure/lang-plugin.ts`

```ts
import { watch } from "vue"
import { useLang } from "@regira/modules/vue/lang"

// Remembers the chosen language: restores it on the next visit and saves every change. A signed-in account's
// culture, set in main.ts once the token is validated, still wins over it.
export const plugin = {
    install() {
        const { langCode, setLangCode } = useLang()
        try {
            const last = localStorage.getItem("lang")?.substring(0, 2)
            if (last && last !== langCode.value) setLangCode(last)
        } catch {
            // storage is blocked (a privacy setting): the default language stands
        }
        watch(langCode, (code) => {
            try {
                localStorage.setItem("lang", code)
            } catch {
                // nowhere to keep it: the choice lasts this visit
            }
        })
    },
}

export default plugin
```

## `src/infrastructure/permissions.ts`

```ts
// erasableSyntaxOnly-safe const maps (not enums)
// Roles match the names the API's Identity roles carry; permissions match a "permissions" claim, which a
// standard Identity backend does not mint — see user-plugin.ts.
export const Roles = { ADMIN: "Administrator" } as const
export type Role = (typeof Roles)[keyof typeof Roles]

export const Permissions = { CAN_READ: "can_read", CAN_WRITE: "can_write", ADMIN: "admin" } as const
export type Permission = (typeof Permissions)[keyof typeof Permissions]
```

## `src/infrastructure/user-plugin.ts`

```ts
import type { App } from "vue"
import { useAuthStore } from "@regira/modules/vue/auth"
import { Roles } from "@/infrastructure/permissions"

// $isAdmin from the auth store (auth-only — omitted on --no-auth)
export const plugin = {
    install(app: App) {
        const authStore = useAuthStore()
        Object.defineProperty(app.config.globalProperties, "$isAdmin", {
            // Role-based API (Identity + AddRoles) — the default. On a backend that mints a "permissions"
            // claim instead, import { Permissions } above and use authStore.hasPermission(Permissions.ADMIN).
            get: () => authStore.hasRole(Roles.ADMIN),
            enumerable: true,
            configurable: true,
        })
    },
}

export default plugin
```

## `src/shims.d.ts`

```ts
declare module "@vue/runtime-core" {
    interface ComponentCustomProperties {
        $isAdmin: boolean // provided by infrastructure/user-plugin.ts (auth-only)
    }
}
export {}
```
