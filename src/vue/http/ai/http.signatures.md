# Regira HTTP — API Signatures Reference

Verbatim TypeScript signatures for `@regira/modules/vue/http`. Do not guess — look up here first.

```ts
import { initAxios, useAxios, getFile, upload, createQueryString, type AxiosWithFilesInstance, type HttpClient } from "@regira/modules/vue/http"
```

## Axios instance

```ts
export interface AxiosWithFilesInstance extends AxiosInstance {
    getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>
    upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<AxiosResponse>
}

export function initAxios(config: { api: string; includeCredentials?: boolean }): AxiosWithFilesInstance
export function useAxios(): AxiosWithFilesInstance // throws if initAxios has not been called
```

## The client type

What the entity services and auth ask for: the part of an axios instance they use. An `AxiosInstance` is an `HttpClient`,
so what `initAxios` returns fits wherever one is asked for; an `HttpClient` is not an `AxiosInstance`.

```ts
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
export interface HttpRequestConfig {
    url?: string
    method?: string // default "GET"
    baseURL?: string
    headers?: Record<string, any>
    params?: any
    data?: any // an object is sent as JSON; FormData, a Blob, URLSearchParams and a string as they are
    responseType?: "json" | "text" | "blob" | "arraybuffer"
    withCredentials?: boolean
    signal?: AbortSignal
    timeout?: number // ms
}
export interface HttpResponse<T = any> {
    data: T
    status: number
    statusText: string
    headers: Record<string, any> // by lower-case name
    config: HttpRequestConfig
}
export interface HttpInterceptorManager {
    use(onFulfilled?: (value: any) => any, onRejected?: (error: any) => any): number // the id `eject` takes
    eject(id: number): void
}
```

## File helpers

```ts
export function getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>

// UploadOptions is not exported; this is its shape:
type UploadOptions = Record<string, unknown> & {
    method?: string // default "POST"
    headers?: Record<string, string>
    data?: Record<string, unknown> // extra multipart fields
    filesParameterName?: string // default "file"
}
export function upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<AxiosResponse>
```

## Query string

```ts
export function createQueryString(o: object): URLSearchParams // array values → repeated keys; Date → ISO-8601 + local offset; invalid Date → key omitted; null/undefined → the text "null"/"undefined"
```

## See also

- [http.instructions.md](http.instructions.md) · [http.examples.md](http.examples.md)
