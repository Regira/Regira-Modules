# Regira HTTP — AI Agent Instructions

The front-end HTTP layer (`@regira/modules/vue/http`): one shared axios instance plus file and
query-string helpers. The [entities client](../../entities/ai/entities.instructions.md) and the auth
plugin are both built on this single instance. An app without Vue imports the same exports from
`@regira/modules/core` ([core guide](../../../core/ai/core.instructions.md)).

> **Never guess** a signature — verify in [http.signatures.md](http.signatures.md). Examples:
> [http.examples.md](http.examples.md).

## Import

```ts
import { initAxios, useAxios, getFile, upload, createQueryString, type AxiosWithFilesInstance } from "@regira/modules/vue/http"
```

## The shared instance

Call **`initAxios({ api, includeCredentials })` once** at app startup (after loading runtime config). It
`axios.create`s an instance with `baseURL = api` and `withCredentials = includeCredentials`, attaches
the `getFile`/`upload` helpers, installs a blob-error interceptor (see gotchas), stores it in a
module-level singleton, and returns it (`AxiosWithFilesInstance`). Everything else in the app uses that
one instance — register it in the IoC container and let the auth plugin layer the bearer interceptor onto it:

```ts
const axios = initAxios({ api: appConfig.api, includeCredentials: appConfig.includeCredentials })
app.use(servicesPlugin, { configure: (sp) => sp.add("axios", () => axios) }) // see regira_modules.vue.ioc
```

`useAxios()` returns the singleton from anywhere; it **throws if `initAxios` has not run yet**, so only
call it after startup.

`HttpClient` is the type the entity services and auth take: the verbs, `interceptors` and `defaults.baseURL` of an axios
instance. The shared instance is one. Type your own helper with it when it needs no more than that.

## File download / upload

Both are attached to the instance _and_ exported as functions:

- **`getFile(url, method?, filename?, type?)`** → `Promise<Blob>`. Requests with `responseType: "blob"`.
  If `type`/`filename` are omitted it reads them from the `content-type` / `content-disposition` headers,
  and sets `blob.name` to the resolved filename. `getFile` returns the Blob; `saveAs(blob)` from
  `@regira/modules/utilities/file-utility` downloads it under that name
  ([utilities](../../../utilities/ai/utilities.examples.md)). Cross-origin (no dev proxy), the API must expose
  the header — `.WithExposedHeaders("Content-Disposition")` on its CORS policy — or `blob.name` stays unset.
  `getFile` sends no body: for a POST export use `useAxios().post(url, body, { responseType: "blob" })` and
  name the file from `Content-Disposition` yourself.
- **`upload(url, files, options?)`** → `Promise<AxiosResponse>`. Sends `multipart/form-data`; the files
  field name defaults to `"file"` (`options.filesParameterName`); `options.data` adds extra form fields;
  `options.method` defaults to `"POST"`. `data` is flattened (`a.b`, `a[0]`) and each value goes through
  `FormData.append`, which stringifies it (a `Blob` excepted): leave `undefined` and `null` out, and send a date
  as an ISO string.

⚠️ With auth installed, the bearer token goes to the `baseURL`'s origin only. A `getFile` of an absolute URL elsewhere
(an attachment's `uri` on blob storage) is sent without it; an origin that checks the API's tokens is listed in the
auth option `tokenOrigins` ([auth guide](../../auth/ai/auth.instructions.md#interceptors)).

## Query strings

`createQueryString(obj)` → `URLSearchParams`, appending **array values as repeated keys**
(`includes=A&includes=B`). The entities service uses it to build list/search URLs. `null` and `undefined` are sent
as the strings `null` / `undefined`: pass a search object through `cleanQueryParams` (`@regira/modules/core`) first,
as the entity services do — it drops `null` and `undefined` keys, `$`-prefixed ones and `page` 1.

⚠️ **A `Date` serializes as ISO-8601 with the local offset** (`2026-07-29T07:00:00.000+02:00`) — the same
wall-clock convention `dateExtensions.use()` gives request bodies, and what ASP.NET Core's `DateTime` binder
expects. This has to happen here: a body goes through `JSON.stringify` (so `Date.prototype.toJSON` applies),
a query string never does, so the default coercion would emit `"Wed Jul 29 2026 07:00:00 GMT+0200 (…)"` and
the request would 400 at model binding. An **invalid** `Date` omits its key rather than sending `?from=`,
which the server would bind to `default`.

## Gotchas

- **Init before use.** `useAxios()` throws when uninitialized — its error text mistakenly says
  `initApiAxios`; the real function is `initAxios`.
- **Blob errors.** When a request uses `responseType: "blob"` and the server returns a JSON error, the
  response interceptor parses the blob back to JSON so error handlers see the real payload (not a Blob).
  A JSON-typed body that does not parse (an empty `application/problem+json`) stays a Blob, and the request
  still rejects.
- **One instance.** Do not `axios.create` your own — register and reuse the `initAxios` instance so auth
  and credentials apply uniformly.

## See also

- [http.signatures.md](http.signatures.md) · [http.examples.md](http.examples.md)
- [regira_modules.vue.ioc](../../ioc/ai/ioc.instructions.md) — where the instance is registered
- [Entities](../../entities/ai/entities.instructions.md) — the main consumer
