# Proposal: A native fetch client by default, axios optional

As of 2026-12-09. Sources: `Regira-Modules`, branch `wip` at `ad0fb2d` (6.7.0, unreleased): `src/core/http`, `src/core/auth`,
`src/core/entities`, `src/react/regira.ts`, `src/vue/{http,auth}`, `src/io/file-helper.ts`, `_template/**`, `__tests__/**`,
`package.json`, `package-lock.json`, `vite.config.ts`; the security sources listed under *Sources*; and the companion proposals
[file-manager.md](file-manager.md), which builds on `getFile`/`upload`, and [bootstrap-6.md](bootstrap-6.md), which also
targets 7.0.0.

**Status: the preparatory minor release is implemented in 6.8.0 (see *Migration plan*); the client itself is planned for
7.0.0, with axios as an optional choice beside it. Four questions are open (see *Risks and open questions*).**

## Summary

`@regira/modules` 7.0.0 ships its own HTTP client on native `fetch`, in `src/core/http`, and makes it the default. axios
stays supported as an optional peer dependency behind an entry of its own. Both clients fit the `HttpClient` interface the
library works with: `get/post/put/patch/delete`, `interceptors.use/eject`, `{ data, status, headers }` responses and
`error.response.{status,data}`. Both carry the file helpers `getFile` and `upload` that entity attachments rely on.

An app that does not choose axios installs 27 fewer packages and has no exposure to axios releases. An app that has
customized its axios instance keeps that instance and everything on it: it changes an import and lists axios in its own
`package.json`. The cost is a major version, and a second client to test and document.

**Decision:** axios stays supported in 7.x without an end date. 8.0.0 can look at it again, by how many apps still use it.

## Motivation

axios is the library's largest outside dependency and its main supply-chain exposure, while a browser SPA uses little of
what it ships.

- **Footprint.** axios 1.20.0 installs 27 packages into every consumer: `follow-redirects`, `form-data`,
  `https-proxy-agent`, `proxy-from-env`, `debug`, `mime-types` and their sub-dependencies. All are Node-only and never run
  in the browser build, but each is a package that can be compromised.
- **Supply chain.** On 31 March 2026 the lead maintainer's npm account was taken over. The attacker published
  `axios@1.14.1` and `0.30.4` with a `plain-crypto-js` dependency whose postinstall script installed a remote-access trojan
  ([Malwarebytes](https://www.malwarebytes.com/blog/news/2026/03/axios-supply-chain-attack-chops-away-at-npm-trust),
  [SANS](https://sans.org/blog/axios-npm-supply-chain-compromise-malicious-packages-remote-access-trojan)). Our peer range
  `^1.16.1` was not affected, but a caret range picks up any future release automatically.
- **Credential exposure.** [CVE-2025-27152](https://nvd.nist.gov/vuln/detail/CVE-2025-27152): an absolute URL overrides
  `baseURL`, so a request can reach another host. Our bearer interceptor adds the token to every request on the shared
  instance, whatever its host.
- **Workarounds we maintain.** The blob-error interceptor in `src/core/http/axios.ts` exists only because axios returns
  download errors as Blobs (axios issue #815). The `instanceof AxiosError` checks in `EntityServiceBase` and the
  `isAxiosError(response)` checks in `getFile`/`upload` are dead code: axios rejects on errors and never resolves with one.

Native `fetch`, `FormData`, `Blob`, `Headers` and `AbortController` are available in every supported browser and in Node
18+, so the framework-free `src/core` keeps working outside the browser.

## Current use of axios

The library itself uses a small part of axios: one shared instance, two interceptors, five HTTP verbs, and the error's `response`.
Inventory as of 6.7.0:

| Area | Files | What it relies on |
| --- | --- | --- |
| Shared instance | `src/core/http/axios.ts`, `src/vue/http/axios.ts` | `axios.create({ baseURL, withCredentials })`; `initAxios`, `useAxios`, `AxiosWithFilesInstance` (adds `getFile` and `upload`); the blob-error interceptor |
| Auth | `src/core/auth/auth-axios.ts`, `auth.ts`, `auth-service.ts`, `forms.ts`, `src/vue/auth/*` | Request interceptor adding `Authorization: Bearer`; response interceptor asking for sign-in after a 401; `post` and `response.data` |
| React app | `src/react/regira.ts` | The same two interceptors, removed with `interceptors.*.eject(id)` on `dispose` |
| Error masking | `src/core/auth/error-logging.ts` | `maskAxiosError` reads `message`, `code`, `response.status/data`, `config.url/headers/data/params/auth` |
| Entity services | `EntityServiceBase.ts`, `JSONService.ts` | `AxiosInstance` constructor parameter; `get/post/put/patch/delete`; `response.data` |
| Error handling in views | `form.ts`, `details.ts`, `modal.ts` | `ex.response?.status`, `ex.response?.data` |
| io | `src/io/file-helper.ts` (`send`) | The global default `axios` (no `baseURL`, no bearer) for a multipart post |
| Firebase (legacy) | `src/firebase/communicator.ts` | The global default `axios`; the root entry exports this module, and so loads axios |
| Attachments template | `_template/entity-attachments/data/functions.ts` | `useAxios().upload(...)`, `useAxios().getFile(...)` |
| Entity slice template | `_template/entity-slice/setup.ts`, `data/EntityService.ts`, `_template/app-shell/src/main.ts` | `import type { AxiosInstance } from "axios"`; the IoC key `"axios"` (`sp.get("axios")`) |
| Packaging | `package.json`, `vite.config.ts` | `axios` peer dependency, Rollup `external`, the `./vue/http/axios` subpath |

`AxiosInstance` is part of the public signatures of `EntityServiceBase`, `JSONService`, `createAuth`, the Vue auth plugin
options and React `createRegira`. The guides mention axios about 400 times across 49 Markdown files;
`AxiosWithFilesInstance` alone appears 33 times.

The library never uses `params`, `timeout`, `CancelToken`, `transformRequest`/`transformResponse` or progress callbacks.
Only one test replaces the axios adapter (`__tests__/vue/http/axios-blob-error.test.js`). Apps may well use these: many
exist already, and some have extended or customized the instance `initAxios` returns.

## Options considered

An own `fetch` client as the default, with axios optional, is the only option that frees new apps of the dependency without
breaking the apps that build on axios.

| Option | Dependencies added | Fit with our auth interceptors | Error shape | Verdict |
| --- | --- | --- | --- | --- |
| Keep axios only | 27 packages (current) | Native | Native | Rejected: keeps the exposure for every app |
| [ky](https://github.com/sindresorhus/ky) | 1, with no dependencies of its own | Poor: hooks are fixed per instance, `extend` returns a new instance, no `eject` | `HTTPError.response` is a raw `Response`; body not parsed | Rejected: needs the same compatibility layer anyway |
| ofetch | 1 + its runtime dependencies (`destr`, `ufo`, `node-fetch-native`) | Poor: hooks are fixed at `create` | `FetchError.data` parsed, no `response.data` | Rejected |
| Own client on `fetch`, axios removed | 0 | Native: mutable `interceptors` with `use`/`eject` | Same shape as axios (`response.status/data`, `config`, `code`) | Rejected: an app's own axios customizations stop working, some without a compile error |
| Own client on `fetch`, axios optional | 0, or axios where an app chooses it | Native in both | Same shape in both | **Chosen** |

The interceptor fit is the deciding point. Auth adds its interceptors to the shared instance after services already hold a
reference to it, and React removes them again on `dispose`. A client whose hooks are fixed when it is created cannot
support that without a wrapper. The own client is about 200 to 250 lines plus tests.

## Proposed design

`src/core/http` exports the `HttpClient` interface, the `createHttpClient` factory and `useHttpClient`, without importing
axios. Every library signature takes an `HttpClient`, so it accepts either client. `HttpClient` is the interface of 6.8.0,
which a plain axios instance fits; the file helpers are on `HttpClientWithFiles`, which both factories return.

```ts
export interface HttpRequestConfig {
    url?: string
    method?: string                       // default "GET"
    baseURL?: string
    headers?: Record<string, string>
    params?: Record<string, unknown>      // encoded with createQueryString
    data?: unknown                        // object → JSON, FormData/Blob/URLSearchParams/string as-is
    responseType?: "json" | "text" | "blob" | "arraybuffer"
    withCredentials?: boolean             // → credentials: "include"
    signal?: AbortSignal
    timeout?: number                      // ms, via AbortSignal.timeout
}

export interface HttpResponse<T = any> {
    data: T
    status: number
    statusText: string
    headers: Record<string, string>       // lower-case names
    config: HttpRequestConfig
}

export class HttpError<T = any> extends Error {
    code: "ERR_BAD_REQUEST" | "ERR_BAD_RESPONSE" | "ERR_NETWORK" | "ERR_CANCELED" | "ETIMEDOUT"
    config: HttpRequestConfig
    response?: HttpResponse<T>
}
export function isHttpError(value: unknown): value is HttpError

export interface HttpInterceptorManager {
    use(onFulfilled?: (value: any) => any, onRejected?: (error: any) => any): number
    eject(id: number): void
}

export interface HttpClient {
    defaults: { baseURL?: string }
    interceptors: { request: HttpInterceptorManager; response: HttpInterceptorManager }
    request<T = any>(config: HttpRequestConfig): Promise<HttpResponse<T>>
    get<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    delete<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    post<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    put<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    patch<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
}

export interface HttpClientWithFiles extends HttpClient {
    getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>
    upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<HttpResponse>
}

export function createHttpClient(options: {
    api: string
    includeCredentials?: boolean
    fetch?: typeof fetch                  // injection point for tests
    xsrf?: { cookieName: string; headerName: string }   // opt-in
}): HttpClientWithFiles
/** the app's shared client: the one `createHttpClient` or `initAxios` made last */
export function useHttpClient(): HttpClientWithFiles
```

Design rules:

1. **Interceptors run in axios order.** Request interceptors run last-added first; response interceptors run first-added
   first. `eject` removes one by id. The auth module and React `dispose` keep working unchanged.
2. **Non-2xx rejects with `HttpError`.** The error body is always read by its content type (JSON parsed, otherwise text),
   whatever `responseType` was asked for. `error.response.data` therefore holds a `problem+json` object even for a
   download.
3. **Responses are parsed like axios.** For `responseType: "json"` the body is read as text and parsed when possible; a
   204 or empty body gives `""`.
4. **URLs resolve like axios.** A relative URL is joined to `baseURL` with exactly one slash; an absolute URL is used as
   given.
5. **`HttpClient` is a structural subset of `AxiosInstance`.** The library uses nothing beyond it, and a new library feature
   may not either. What only axios has keeps working in the app's own code.
6. **Only `src/core/http` calls `fetch`.** Services, auth and templates go through the client, so tests mock one function.

### axios as an option

An app chooses its client once, where it creates it. Everything after that is the same for both.

```ts
// default
import { createHttpClient } from "@regira/modules/vue/http"
const http = createHttpClient({ api })

// axios, with `axios` in the app's own package.json
import { initAxios } from "@regira/modules/vue/http/axios"
const axios = initAxios({ api })   // a real axios instance, with getFile and upload
```

1. **The names keep their meaning.** `initAxios`, `useAxios` and `AxiosWithFilesInstance` stand for axios and never for the
   `fetch` client. None of them is deprecated.
2. **axios has its own entries:** `@regira/modules/vue/http/axios`, which 6.x has already, and a new
   `@regira/modules/core/http/axios` for React and core apps. No other entry loads axios or names it in its types, apart
   from the legacy `./firebase`.
3. **One shared client.** `initAxios` and `createHttpClient` register what they make in the same place, so `useHttpClient()`
   returns whichever the app chose, and library code and templates call only that. `useAxios()` throws when the shared
   client is not axios.
4. **The file helpers are written once,** over `HttpClient`, and both factories attach them.

## Entity attachments

Attachments keep their exact contract with either client: `upload` and `getFile` keep their names, signatures and results.
The template calls `useHttpClient()`. Apps hold ejected copies of `_template/entity-attachments/data/functions.ts`, which
call `useAxios()` and keep working in an app that stays on axios:

```ts
useAxios().upload(`${api}/${id}/files`, [file])                         // POST, form field "file"
useAxios().upload(`${api}/${id}/files/${linkId}`, [file], { method: "PUT" })
useAxios().getFile(item.uri!)                                           // Blob carrying .name
```

The upload result must still destructure as `{ data: { item } }`. The `fetch` client handles six points so that these calls
behave as they do with axios:

1. **Multipart boundary.** `upload` and `FileHelper.send` set `Content-Type: multipart/form-data` themselves. axios drops
   that header for a `FormData` body; `fetch` would send it without a boundary, and the API would reject every upload. The
   client removes any `content-type` header, including one passed in `options.headers`, whenever the body is `FormData`,
   so the browser sets it with the boundary.
2. **Error bodies on downloads.** A failed `getFile` rejects with `error.response.data` holding the parsed `problem+json`
   object, read by content type as in the design rules. The FileReader interceptor stays in the axios entry only.
3. **File name.** `getFile` reads `response.blob()`, takes the type from `content-type`, and the name from
   `Content-Disposition`. The parser prefers `filename*=UTF-8''…` (RFC 6266/5987, percent-decoded) and falls back to
   `filename=`. Reading that header cross-origin still needs `Access-Control-Expose-Headers` on the API, as it does with
   XHR today.
4. **Absolute `uri`.** `item.uri` comes from the API and may be absolute, so `getFile` uses an absolute URL as given.
5. **Bearer scoping** (in 6.8.0, for both clients). The bearer interceptor adds `Authorization` only when the request's origin equals the `baseURL`
   origin, or one listed in the `auth.tokenOrigins` option. A `uri` that points at blob storage or a CDN then gets no
   token. This closes the CVE-2025-27152 class of leak for the token.
6. **Progress.** `upload` drops every option except `method`, `headers`, `data` and `filesParameterName`, so no app gets
   progress events from it today and none is lost. `fetch` cannot report upload progress portably. If progress is wanted later,
   `upload` can take an `onUploadProgress` option served by an XHR path inside the client.

The sequential uploads (`enqueue`) and the insert-then-upload order of `insertWithAttachments` do not depend on axios and
stay as they are. `FileHelper.send` in `src/io` moves to plain `fetch` with the same multipart rule; it keeps sending no
bearer token and no `baseURL`.

## Behaviour parity with axios

Each row is an axios behaviour the library or its apps rely on, and what the `fetch` client does instead. The
implementation is done when every row has a test. An app that stays on axios sees none of these differences.

| Behaviour | axios | `fetch` client |
| --- | --- | --- |
| Status handling | Rejects outside 200–299 | Same; `code` is `ERR_BAD_REQUEST` for 4xx, `ERR_BAD_RESPONSE` for 5xx |
| Network failure | Rejects, `code: "ERR_NETWORK"`, no `response` | Same, from a `fetch` `TypeError` |
| Abort / timeout | `ERR_CANCELED` / `ECONNABORTED` | `ERR_CANCELED` from `signal`; `ETIMEDOUT` from `timeout` |
| JSON request body | Object → `JSON.stringify`, `application/json` | Same; an explicit header wins (PATCH keeps `application/merge-patch+json`) |
| Empty POST | `auth/validate`, `auth/refresh` send no body | No body, no `content-type` |
| JSON response | Parsed if possible, else the string | Same; 204 or empty body gives `""` |
| Response headers | `AxiosHeaders`, lower-case keys | Plain object, lower-case keys; `headers["content-type"]` keeps working |
| Credentials | `withCredentials` | `credentials: "include"`, else `"same-origin"` |
| Query params | `params` option | Encoded with `createQueryString` from `src/core/http/query` |
| XSRF cookie | Sends `X-XSRF-TOKEN` from the `XSRF-TOKEN` cookie on same-origin requests | Opt-in `xsrf` option; off by default |
| Absolute URL | Bypasses `baseURL` | Same; the bearer token is scoped by origin (see *Entity attachments*) |
| Error logging | `maskAxiosError` reads `config.headers/data/params/auth/url` | `HttpError.config` has the same fields; one mask, `maskHttpError`, reads both |

The XSRF row needs a note in the release notes: an app on a server cookie session (described in `auth.instructions.md`)
that moves to the `fetch` client may depend on that header without knowing it.

## What changes for an app

An existing app has two ways to upgrade. Staying on axios is the smaller step and keeps every customization; moving to the
`fetch` client drops the dependency, and can be done later.

**Staying on axios:**

- Add `axios` to the app's own `dependencies`. As an optional peer, npm no longer installs it along with the library.
- Import `initAxios`, `useAxios` and `AxiosWithFilesInstance` from `@regira/modules/vue/http/axios` (Vue) or
  `@regira/modules/core/http/axios` (React, core), no longer from `vue/http` or `core`. A Vue app can do this in 6.x already.
- A service that uses axios-only options on `this.axios` declares the field's type, since the base class types it as an
  `HttpClient`: `declare protected axios: AxiosInstance`.

Interceptors, `axios.defaults`, `transformRequest`, `isAxiosError` and ejected slices that import `type AxiosInstance`
keep working.

**Moving to the `fetch` client:** replace `initAxios` with `createHttpClient` and `useAxios` with `useHttpClient`, and
change code that uses axios-only features on the shared instance:

- `CancelToken` (use `signal`)
- `onUploadProgress` / `onDownloadProgress`
- `transformRequest`, `transformResponse`, `paramsSerializer`, `validateStatus`
- `responseType: "stream"` or `"document"`
- `axios.defaults.*` settings beyond `baseURL`
- `axios.isAxiosError` or `instanceof AxiosError` on errors from the shared instance (use `isHttpError`)
- `import type { AxiosInstance } from "axios"` in ejected slices (use `HttpClient`)

| 6.x | 7.0.0 |
| --- | --- |
| `initAxios`, `useAxios`, `AxiosWithFilesInstance` from `vue/http` or `core` | Same names, from `vue/http/axios` or `core/http/axios` |
| none | `createHttpClient`, `useHttpClient`, `HttpClientWithFiles`, `HttpError`, `isHttpError` from `vue/http` and `core` |
| `axios` option of `createAuth`, the Vue auth plugin, `createRegira` | `http`; `axios` stays accepted |
| `maskAxiosError` | `maskHttpError`; the old name stays as an alias |
| `axios` peer dependency | Optional peer dependency |
| `firebase` in the root entry | Only from the `./firebase` subpath, which needs axios |

The IoC key `"axios"` that slices resolve with `sp.get("axios")` stays the same, whichever client is behind it.

## Migration plan

The work splits into a non-breaking minor release that can ship any time, and the 7.0.0 work done when the major starts.

**Now (optional, patch release): reduce exposure while axios stays.**

- Narrow the `axios` peer range to the tested minor line, and recommend `npm ci --ignore-scripts` in the consumer docs.

**Minor release before the major (6.x, non-breaking): implemented in 6.8.0.** Three points differ from the steps below:

- `EntityServiceBase` takes an `HttpClient`, but its protected `axios` field stays an `AxiosInstance` until 7.0.0: an app's
  service may use axios-only options on `this.axios`, and would no longer compile without declaring the field itself.
- The checks of step 4 were not dead: an app's response interceptor that returns the error makes the call resolve with it.
  They stay: `EntityServiceBase` tests `instanceof Error` now, which needs no axios import, and `getFile`/`upload` keep
  `isAxiosError` as long as their file imports axios. Shared by both clients in 7.0.0, they need the same check without it.
- `HttpInterceptorManager` types its callbacks with `any`: axios' own config and response types do not fit narrower ones.

1. Add the `HttpClient`, `HttpResponse` and `HttpRequestConfig` interfaces to `src/core/http`. Shape them so an
   `AxiosInstance` fits them structurally.
2. Type `EntityServiceBase`, `JSONService`, `createAuth`, the Vue auth plugin and React `createRegira` with `HttpClient`.
   Existing apps still pass an axios instance and compile unchanged.
3. Scope the bearer interceptor to the `baseURL` origin and add `auth.tokenOrigins`. This is a security fix in its own
   right; note it in the changelog.
4. Delete the dead `instanceof AxiosError` and `isAxiosError(response)` checks.

**7.0.0:**

1. Implement `createHttpClient`, `useHttpClient` and the shared-client registration in `src/core/http`, with the design
   rules, the attachment rules and the parity table above. Move `getFile` and `upload` there, over `HttpClient`.
2. Keep `initAxios` and `useAxios` in `src/core/http/axios.ts`, reduced to creating, registering and the blob-error
   interceptor. Take it out of the `core` and `vue/http` barrels, and add the `./core/http/axios` subpath to the
   `package.json` exports and the build entries.
3. Type `EntityServiceBase`'s `axios` field as an `HttpClient`; add the `http` option beside `axios`, and `maskHttpError`.
4. Move `FileHelper.send` (`src/io`) to `fetch` with the multipart rule, and take `firebase` out of the root entry.
5. Mark `axios` optional in `peerDependenciesMeta`. It stays in the Rollup `external` list in `vite.config.ts`, and goes
   from `__tests__/fixtures/consumer-no-vue/package.json`.
6. Update `_template/**` (attachments template, `entity-slice/setup.ts` and `data/EntityService.ts`,
   `app-shell/src/main.ts`, the messages in `scaffold.mjs`), keeping the IoC key `"axios"`, to
   `useHttpClient`/`createHttpClient`, then run `npm run build` so the ejectable copies match.
7. Rewrite every doc layer in its final state, per AGENTS.md §1: each module's `README.md`, `docs/*.md` and `ai/*.md`,
   `ai/module.json` descriptions, and the root `README.md`. The guides use the `fetch` client; one section in `vue/http`
   and one in the React docs cover axios. Reconcile `*.signatures.md` with the built `.d.ts`.
8. Bump `package.json` to 7.0.0, add the CHANGELOG entry with both upgrade routes and the XSRF note, and refresh the
   `exports.test.js` snapshots.

## Testing plan

The `fetch` client gets unit tests against an injected `fetch`. Existing behaviour stays covered by the current contract
and consumer tests, which must pass with both clients, unchanged apart from imports.

- **Client unit tests** (`__tests__/core/http/`), one per row of the parity table, plus:
    - `upload` sends `FormData` with no caller-set `content-type`, even when `options.headers` sets one; the field name
      defaults to `"file"`; `method: "PUT"` is honoured.
    - `getFile` returns a `Blob` with `type` from `content-type` and `name` from `Content-Disposition`, covering
      `filename=`, quoted `filename="a b.pdf"`, and `filename*=UTF-8''%E2%82%AC.pdf`.
    - A failed `getFile` with a `problem+json` body rejects with the object in `error.response.data`; an empty or
      malformed JSON body still rejects (`axios-blob-error.test.js` keeps covering this for axios).
    - Interceptors run in axios order, `eject` removes one, and an async response interceptor that rejects reaches the
      caller.
    - The bearer interceptor adds the token for the `baseURL` origin and for `tokenOrigins`, and not for any other
      absolute URL.
- **Contract tests** (`__tests__/contract/`): the auth, pool and preload scenarios run unchanged on the core, Vue and React
  drivers, once with each client.
- **Attachments template test** (`__tests__/template/entity-attachments.test.js`): insert-then-upload, replace on PUT and
  download, with each client.
- **Packaging tests:** `exports.test.js` snapshots show the new exports; `boundaries.test.js` checks that no built entry
  reaches `axios`, in code or types, except `vue/http/axios`, `core/http/axios` and `firebase`.
- **Consumers:** `npm run test:consumers` builds one fixture without axios installed, and one with it: a customized
  `initAxios` instance, a service with its own `axios` field type, and an ejected slice that imports `type AxiosInstance`.

## Risks and open questions

The main risk is a silent behaviour difference when an app moves its own calls to the `fetch` client; the parity table and
its tests are the guard, and staying on axios is the way around it.

| Risk | Mitigation |
| --- | --- |
| An app relies on an axios feature not listed in the parity table | It stays on axios; the release notes list the unsupported features |
| Cookie-session apps that move lose the automatic `X-XSRF-TOKEN` header | Opt-in `xsrf` option, named in the release notes |
| Bearer scoping stops sending the token to a second API origin an app uses | `auth.tokenOrigins`, named in the changelog of the minor release |
| An app upgrades without adding axios to its own `package.json` | The build fails on the missing import; the upgrade note names it first |
| The two clients drift apart | The shared tests run on both, and the library uses only what is in `HttpClient` |
| Apps on axios keep its supply-chain exposure | Their own choice and version; the docs recommend a lockfile and `npm ci --ignore-scripts` |
| The client becomes a second axios over time | Scope limited to the interface above; an app that needs more uses axios |

Open questions:

- [ ] Should the `fetch` client's `upload` offer `onUploadProgress` (XHR path) in 7.0.0, or wait for a request?
- [ ] Do any Regira APIs rely on the axios XSRF header today?
- [ ] Does any API serve attachment `uri`s on another origin that does need the token? If so, list it in `tokenOrigins` by
      default.
- [ ] Rename the IoC key `"axios"` to `"http"` in 8.0.0, or keep it?

**Effort:** about 2 days for the client and its tests, 1 day for the library, templates and contract tests, and 1 to 2 days
for the 49 doc files. The axios entry, and running the shared tests on both clients, come on top and are not estimated. The
minor release is about half a day.

## Sources

- [Malwarebytes: Axios supply chain attack chops away at npm trust](https://www.malwarebytes.com/blog/news/2026/03/axios-supply-chain-attack-chops-away-at-npm-trust)
- [SANS: axios npm supply chain compromise](https://sans.org/blog/axios-npm-supply-chain-compromise-malicious-packages-remote-access-trojan)
- [CSA Singapore advisory AD-2026-002](https://www.csa.gov.sg/alerts-and-advisories/advisories/ad-2026-002/)
- [NVD: CVE-2025-27152](https://nvd.nist.gov/vuln/detail/CVE-2025-27152)
- [ky](https://github.com/sindresorhus/ky)
- Dependency count and usage inventory: the repository at `ad0fb2d` (`package-lock.json`, `src/**`, `_template/**`)
