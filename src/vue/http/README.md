# Regira HTTP (front-end)

`@regira/modules/vue/http` — the app's single axios instance plus file and query-string helpers. The
[entities client](../entities/README.md) and the auth plugin are both built on this instance. An app without Vue
imports the same exports from [`@regira/modules/core`](../../core/README.md).

## What it provides

| Export                                   | Purpose                                                                                                                                                                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initAxios({ api, includeCredentials })` | Create the shared instance once at startup (`baseURL`, credentials, file helpers, blob-error interceptor).                                                                                                           |
| `useAxios()`                             | Get that singleton anywhere (throws if not yet initialized).                                                                                                                                                         |
| `getFile(url, …)`                        | Download a `Blob`; resolves filename/type from response headers.                                                                                                                                                     |
| `upload(url, files, options?)`           | `multipart/form-data` upload (field name defaults to `file`); `options.data` is flattened and each value stringified.                                                                                                |
| `createQueryString(obj)`                 | Build `URLSearchParams`; arrays → repeated keys, `Date` → ISO-8601 + local offset (invalid → omitted). `null`/`undefined` are sent as text: clean the object with `cleanQueryParams` (`@regira/modules/core`) first. |
| `AxiosWithFilesInstance`                 | The augmented axios type (plain axios + `getFile`/`upload`).                                                                                                                                                         |
| `HttpClient`                             | The type the entity services and auth take: the part of an axios instance they use. An axios instance is one. With `HttpRequestConfig`, `HttpResponse` and `HttpInterceptorManager`.                                 |

## How it fits

```
initAxios({ api, includeCredentials })  →  one AxiosWithFilesInstance
   ├─ registered in IoC as "axios"      (@regira/modules/vue/ioc)
   ├─ bearer interceptor added by       (@regira/modules/vue/auth)
   └─ injected into every EntityService (@regira/modules/vue/entities)
```

Create exactly one instance and reuse it so credentials and auth apply uniformly. Entity `IConfig.*Url`
values are relative paths resolved against the `baseURL` set here.

`getFile` reads the file name from `Content-Disposition`; cross-origin (no dev proxy) the API must expose that header
(`.WithExposedHeaders("Content-Disposition")` on its CORS policy), or `blob.name` stays unset. It sends no body: a
POST export uses `useAxios().post(url, body, { responseType: "blob" })`.

With [auth](../auth/README.md) installed, the bearer token goes to the `baseURL`'s origin only: a file at an absolute URL
elsewhere is fetched without it, unless its origin is listed in the auth option `tokenOrigins`.
