# Proposal: Replace axios with a native fetch client

As of 2026-12-09. Sources: `Regira-Modules`, branch `wip` at `ad0fb2d` (6.7.0, unreleased): `src/core/http`, `src/core/auth`,
`src/core/entities`, `src/react/regira.ts`, `src/vue/{http,auth}`, `src/io/file-helper.ts`, `_template/**`, `__tests__/**`,
`package.json`, `package-lock.json`, `vite.config.ts`; the security sources listed under *Sources*; and the companion proposals
[file-manager.md](file-manager.md), which builds on `getFile`/`upload`, and [bootstrap-6.md](bootstrap-6.md), which also
targets 7.0.0.

**Status: the preparatory minor release is implemented in 6.8.0 (see *Migration plan*); the client itself is planned for
7.0.0. Four questions are open (see *Risks and open questions*).**

## Summary

`@regira/modules` 7.0.0 drops axios and ships its own HTTP client on native `fetch`, in `src/core/http`. The client keeps
the parts of the axios interface the library and its apps use: `get/post/put/patch/delete`, `interceptors.use/eject`,
`{ data, status, headers }` responses, `error.response.{status,data}`, and the file helpers `getFile` and `upload` that
entity attachments rely on.

The gain is 27 fewer packages in every consumer install, no exposure to axios releases through a peer range, and a bearer
token that only goes to the API's own origin. The cost is a major version: apps that use axios-only features on the shared
instance must change. A non-breaking minor release can prepare the ground first.

**Decision asked:** adopt this design as the plan for 7.0.0, and approve the preparatory minor release.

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

The library uses a small part of axios: one shared instance, two interceptors, five HTTP verbs, and the error's `response`.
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
| Attachments template | `_template/entity-attachments/data/functions.ts` | `useAxios().upload(...)`, `useAxios().getFile(...)` |
| Entity slice template | `_template/entity-slice/setup.ts`, `data/EntityService.ts`, `_template/app-shell/src/main.ts` | `import type { AxiosInstance } from "axios"`; the IoC key `"axios"` (`sp.get("axios")`) |
| Packaging | `package.json`, `vite.config.ts` | `axios` peer dependency, Rollup `external`, the `./vue/http/axios` subpath |

`AxiosInstance` is part of the public signatures of `EntityServiceBase`, `JSONService`, `createAuth`, the Vue auth plugin
options and React `createRegira`. The guides mention axios about 400 times across 49 Markdown files;
`AxiosWithFilesInstance` alone appears 33 times.

The library never uses `params`, `timeout`, `CancelToken`, `transformRequest`/`transformResponse` or progress callbacks.
Only one test replaces the axios adapter (`__tests__/vue/http/axios-blob-error.test.js`).

## Options considered

An own `fetch` client is the only option that removes the dependency without changing the error shape every app's `catch`
blocks read.

| Option | Dependencies added | Fit with our auth interceptors | Error shape | Verdict |
| --- | --- | --- | --- | --- |
| Keep axios | 27 packages (current) | Native | Native | Rejected: keeps the exposure |
| [ky](https://github.com/sindresorhus/ky) | 1, with no dependencies of its own | Poor: hooks are fixed per instance, `extend` returns a new instance, no `eject` | `HTTPError.response` is a raw `Response`; body not parsed | Rejected: needs the same compatibility layer anyway |
| ofetch | 1 + its runtime dependencies (`destr`, `ufo`, `node-fetch-native`) | Poor: hooks are fixed at `create` | `FetchError.data` parsed, no `response.data` | Rejected |
| Own client on `fetch` | 0 | Native: mutable `interceptors` with `use`/`eject` | Same shape as axios (`response.status/data`, `config`, `code`) | **Chosen** |

The interceptor fit is the deciding point. Auth adds its interceptors to the shared instance after services already hold a
reference to it, and React removes them again on `dispose`. A client whose hooks are fixed when it is created cannot
support that without a wrapper. The own client is about 200 to 250 lines plus tests.

## Proposed design

One framework-free module, `src/core/http/client.ts`, exports an `HttpClient` interface and a `createHttpClient` factory.
Every library signature that takes an `AxiosInstance` today takes an `HttpClient` instead.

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

interface InterceptorManager<V> {
    use(onFulfilled?: (value: V) => V | Promise<V>, onRejected?: (error: any) => any): number
    eject(id: number): void
}

export interface HttpClient {
    defaults: { baseURL?: string; headers: Record<string, string>; withCredentials?: boolean }
    interceptors: { request: InterceptorManager<HttpRequestConfig>; response: InterceptorManager<HttpResponse> }
    request<T = any>(config: HttpRequestConfig): Promise<HttpResponse<T>>
    get<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    delete<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    post<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    put<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    patch<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>
    upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<HttpResponse>
}

export function createHttpClient(options: {
    api: string
    includeCredentials?: boolean
    fetch?: typeof fetch                  // injection point for tests
    xsrf?: { cookieName: string; headerName: string }   // opt-in
}): HttpClient
export function useHttpClient(): HttpClient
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
5. **`HttpClient` is a structural subset of `AxiosInstance`,** apart from `getFile` and `upload`. An app may still pass its
   own axios instance where only the verbs and interceptors are needed.
6. **Only `src/core/http` calls `fetch`.** Services, auth and templates go through the client, so tests mock one function.

## Entity attachments

Attachments keep their exact contract: `upload` and `getFile` keep their names, signatures and results, and `useAxios`
stays as an alias through 7.x. Apps hold ejected copies of `_template/entity-attachments/data/functions.ts`, which call:

```ts
useAxios().upload(`${api}/${id}/files`, [file])                         // POST, form field "file"
useAxios().upload(`${api}/${id}/files/${linkId}`, [file], { method: "PUT" })
useAxios().getFile(item.uri!)                                           // Blob carrying .name
```

The upload result must still destructure as `{ data: { item } }`. The client handles six points so these calls behave as
they do today:

1. **Multipart boundary.** `upload` and `FileHelper.send` set `Content-Type: multipart/form-data` themselves. axios drops
   that header for a `FormData` body; `fetch` would send it without a boundary, and the API would reject every upload. The
   client removes any `content-type` header, including one passed in `options.headers`, whenever the body is `FormData`,
   so the browser sets it with the boundary.
2. **Error bodies on downloads.** A failed `getFile` rejects with `error.response.data` holding the parsed `problem+json`
   object, read by content type as in the design rules. The FileReader interceptor is deleted.
3. **File name.** `getFile` reads `response.blob()`, takes the type from `content-type`, and the name from
   `Content-Disposition`. The parser prefers `filename*=UTF-8''…` (RFC 6266/5987, percent-decoded) and falls back to
   `filename=`. Reading that header cross-origin still needs `Access-Control-Expose-Headers` on the API, as it does with
   XHR today.
4. **Absolute `uri`.** `item.uri` comes from the API and may be absolute, so `getFile` uses an absolute URL as given.
5. **Bearer scoping.** The bearer interceptor adds `Authorization` only when the request's origin equals the `baseURL`
   origin, or one listed in a new `auth.tokenOrigins` option. A `uri` that points at blob storage or a CDN then gets no
   token. This closes the CVE-2025-27152 class of leak for the token.
6. **Progress.** `upload` drops every option except `method`, `headers`, `data` and `filesParameterName`, so no app gets
   progress events today and none is lost. `fetch` cannot report upload progress portably. If progress is wanted later,
   `upload` can take an `onUploadProgress` option served by an XHR path inside the client.

The sequential uploads (`enqueue`) and the insert-then-upload order of `insertWithAttachments` do not depend on axios and
stay as they are. `FileHelper.send` in `src/io` moves to plain `fetch` with the same multipart rule; it keeps sending no
bearer token and no `baseURL`.

## Behaviour parity with axios

Each row is an axios behaviour the library or its apps rely on, and what the client does instead. The implementation is
done when every row has a test.

| Behaviour | axios today | Client |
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
| Error logging | `maskAxiosError` reads `config.headers/data/params/auth/url` | `HttpError.config` has the same fields; `maskAxiosError` keeps working and gains the alias `maskHttpError` |

The XSRF row needs a note in the release notes: apps on a server cookie session (described in `auth.instructions.md`) may
depend on that header without knowing it.

## Breaking changes and aliases

Most apps upgrade without code changes, because the old names stay as deprecated aliases through 7.x and are removed in
8.0.0.

| 6.x name | 7.0.0 name | 7.x |
| --- | --- | --- |
| `initAxios({ api, includeCredentials })` | `createHttpClient({ api, includeCredentials })` | Alias, deprecated |
| `useAxios()` | `useHttpClient()` | Alias, deprecated |
| `AxiosWithFilesInstance` | `HttpClient` | Type alias, deprecated |
| `AxiosInstance` parameters (`EntityServiceBase`, `JSONService`, auth) | `HttpClient` | Replaced |
| `@regira/modules/vue/http/axios` subpath | `@regira/modules/vue/http` | Kept, re-exports the client |
| `axios` option of `createAuth`, the Vue auth plugin, `createRegira` | `http` | `axios` accepted as an alias |
| `maskAxiosError` | `maskHttpError` | Alias |
| `axios` peer dependency | none | Removed |

Apps must change code when they use axios-only features on the shared instance:

- `CancelToken` (use `signal`)
- `onUploadProgress` / `onDownloadProgress`
- `transformRequest`, `transformResponse`, `paramsSerializer`, `validateStatus`
- `responseType: "stream"` or `"document"`
- `axios.defaults.*` settings beyond `baseURL`, `headers` and `withCredentials`
- `axios.isAxiosError` or `instanceof AxiosError` on errors from the shared instance (use `isHttpError`)

Ejected entity slices also change: their `setup.ts` and `EntityService.ts` import `type AxiosInstance from "axios"`, which
fails to compile once axios is not installed. The library exports a deprecated type alias `AxiosInstance = HttpClient` from
`@regira/modules/vue/http`, and the release notes give the one-line import change. The IoC key `"axios"` that slices
resolve with `sp.get("axios")` stays the same.

Apps that need these features can keep axios as their own dependency for their own calls. The library no longer requires
it.

## Migration plan

The work splits into a non-breaking minor release that can ship any time, and the 7.0.0 work done when the major starts.

**Now (optional, patch release): reduce exposure while axios stays.**

- Narrow the `axios` peer range to the tested minor line, and recommend `npm ci --ignore-scripts` in the consumer docs.

**Minor release before the major (6.x, non-breaking): implemented in 6.8.0.** Three points differ from the steps below:

- `EntityServiceBase` takes an `HttpClient`, but its protected `axios` field stays an `AxiosInstance` until 7.0.0: an app's
  service may use axios-only options on `this.axios`, and would no longer compile.
- The checks of step 4 were not dead: an app's response interceptor that returns the error makes the call resolve with it.
  They stay: `EntityServiceBase` tests `instanceof Error` now, which needs no axios import, and `getFile`/`upload` keep
  `isAxiosError` as long as their file imports axios. The client of 7.0.0 needs the same check.
- `HttpInterceptorManager` types its callbacks with `any`: axios' own config and response types do not fit narrower ones.

1. Add the `HttpClient`, `HttpResponse` and `HttpRequestConfig` interfaces to `src/core/http`. Shape them so an
   `AxiosInstance` fits them structurally.
2. Type `EntityServiceBase`, `JSONService`, `createAuth`, the Vue auth plugin and React `createRegira` with `HttpClient`.
   Existing apps still pass an axios instance and compile unchanged.
3. Scope the bearer interceptor to the `baseURL` origin and add `auth.tokenOrigins`. This is a security fix in its own
   right; note it in the changelog.
4. Delete the dead `instanceof AxiosError` and `isAxiosError(response)` checks.

**7.0.0:**

1. Implement `createHttpClient` and `useHttpClient` in `src/core/http/client.ts`, with the design rules, the attachment
   rules and the parity table above.
2. Point `initAxios`, `useAxios`, `AxiosWithFilesInstance`, `maskAxiosError` and the `axios` option at the new names; keep
   `./vue/http/axios` as a re-export.
3. Move `FileHelper.send` (`src/io`) to `fetch` with the multipart rule.
4. Remove `axios` from `peerDependencies`, the Rollup `external` list in `vite.config.ts` and
   `__tests__/fixtures/consumer-no-vue/package.json`.
5. Update `_template/**` (attachments template, `entity-slice/setup.ts` and `data/EntityService.ts`,
   `app-shell/src/main.ts`, the messages in `scaffold.mjs`), keeping the IoC key `"axios"`, to
   `useHttpClient`/`createHttpClient`, then run `npm run build` so the ejectable copies match.
6. Rewrite every doc layer in its final state, per AGENTS.md §1: each module's `README.md`, `docs/*.md` and `ai/*.md`,
   `ai/module.json` descriptions, and the root `README.md`. Reconcile `*.signatures.md` with the built `.d.ts`.
7. Bump `package.json` to 7.0.0, add the CHANGELOG entry with the breaking-change list and the XSRF note, and refresh the
   `exports.test.js` snapshots.

## Testing plan

The client gets unit tests against an injected `fetch`. Existing behaviour stays covered by the current contract and
consumer tests, which must pass unchanged apart from imports.

- **Client unit tests** (`__tests__/core/http/`), one per row of the parity table, plus:
    - `upload` sends `FormData` with no caller-set `content-type`, even when `options.headers` sets one; the field name
      defaults to `"file"`; `method: "PUT"` is honoured.
    - `getFile` returns a `Blob` with `type` from `content-type` and `name` from `Content-Disposition`, covering
      `filename=`, quoted `filename="a b.pdf"`, and `filename*=UTF-8''%E2%82%AC.pdf`.
    - A failed `getFile` with a `problem+json` body rejects with the object in `error.response.data`; an empty or
      malformed JSON body still rejects (this replaces `axios-blob-error.test.js`).
    - Interceptors run in axios order, `eject` removes one, and an async response interceptor that rejects reaches the
      caller.
    - The bearer interceptor adds the token for the `baseURL` origin and for `tokenOrigins`, and not for any other
      absolute URL.
- **Contract tests** (`__tests__/contract/`): the core, Vue and React drivers build the new client instead of an axios
  instance; the auth, pool and preload scenarios run unchanged.
- **Attachments template test** (`__tests__/template/entity-attachments.test.js`): insert-then-upload, replace on PUT and
  download, against the injected `fetch`.
- **Packaging tests:** `exports.test.js` snapshots show the new exports and the aliases; `boundaries.test.js` passes with
  no `axios` import anywhere under `src`.
- **Consumers:** `npm run test:consumers` builds the fixtures without axios installed. One fixture keeps an ejected slice
  with `import type { AxiosInstance }` switched to the library alias.

## Risks and open questions

The main risk is a silent behaviour difference in an app's own calls on the shared instance; the parity table and its tests
are the guard.

| Risk | Mitigation |
| --- | --- |
| An app relies on an axios feature not listed in the parity table | Release notes list the unsupported features; the app keeps axios for those calls |
| Cookie-session apps lose the automatic `X-XSRF-TOKEN` header | Opt-in `xsrf` option, named in the release notes |
| Bearer scoping stops sending the token to a second API origin an app uses | `auth.tokenOrigins`, named in the changelog of the minor release |
| Ejected slices still import types from `axios` | Library type alias and a one-line import change in the release notes |
| The client becomes a second axios over time | Scope limited to the interface above; new options need a concrete caller |

Open questions:

- [ ] Should `upload` offer `onUploadProgress` (XHR path) in 7.0.0, or wait for a request?
- [ ] Do any Regira APIs rely on the axios XSRF header today?
- [ ] Does any API serve attachment `uri`s on another origin that does need the token? If so, list it in `tokenOrigins` by
      default.
- [ ] Rename the IoC key `"axios"` to `"http"` in 8.0.0, or keep it?

**Effort:** about 2 days for the client and its tests, 1 day for the library, templates and contract tests, and 1 to 2 days
for the 49 doc files. The minor release is about half a day.

## Sources

- [Malwarebytes: Axios supply chain attack chops away at npm trust](https://www.malwarebytes.com/blog/news/2026/03/axios-supply-chain-attack-chops-away-at-npm-trust)
- [SANS: axios npm supply chain compromise](https://sans.org/blog/axios-npm-supply-chain-compromise-malicious-packages-remote-access-trojan)
- [CSA Singapore advisory AD-2026-002](https://www.csa.gov.sg/alerts-and-advisories/advisories/ad-2026-002/)
- [NVD: CVE-2025-27152](https://nvd.nist.gov/vuln/detail/CVE-2025-27152)
- [ky](https://github.com/sindresorhus/ky)
- Dependency count and usage inventory: the repository at `ad0fb2d` (`package-lock.json`, `src/**`, `_template/**`)
