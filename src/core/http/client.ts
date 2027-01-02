/** what a request is made with */
export interface HttpRequestConfig {
    url?: string
    /** default `"GET"` */
    method?: string
    baseURL?: string
    headers?: Record<string, any>
    params?: any
    /** an object is sent as JSON; `FormData`, a `Blob`, `URLSearchParams` and a string as they are */
    data?: any
    responseType?: "json" | "text" | "blob" | "arraybuffer"
    withCredentials?: boolean
    signal?: AbortSignal
    /** in ms */
    timeout?: number
}

export interface HttpResponse<T = any> {
    data: T
    status: number
    statusText: string
    /** by lower-case name */
    headers: Record<string, any>
    config: HttpRequestConfig
}

/** `any`, as the config and response an interceptor gets and hands back are the client's own, with more on them than ours */
export interface HttpInterceptorManager {
    /** returns the id `eject` takes */
    use(onFulfilled?: (value: any) => any, onRejected?: (error: any) => any): number
    eject(id: number): void
}

/**
 * The HTTP client the entity services and auth work with: the part of an axios instance they use. An `AxiosInstance`
 * is one, so what `initAxios` returns goes wherever an `HttpClient` is asked for.
 */
export interface HttpClient {
    defaults: { baseURL?: string }
    interceptors: {
        request: HttpInterceptorManager
        response: HttpInterceptorManager
    }
    request<T = any>(config: HttpRequestConfig): Promise<HttpResponse<T>>
    get<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    delete<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    post<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    put<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
    patch<T = any>(url: string, data?: unknown, config?: HttpRequestConfig): Promise<HttpResponse<T>>
}
