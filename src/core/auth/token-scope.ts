import type { HttpClient, HttpRequestConfig } from "../http/client"

/** what a relative URL is read against: the page, or a made-up one where there is none (Node, a worker made from a blob) */
function pageUrl(): string {
    try {
        return new URL("/", globalThis.document?.baseURI ?? globalThis.location?.href).href
    } catch {
        return "http://page.invalid/"
    }
}

/** `scheme://host[:port]` of a URL; `undefined` for one that does not parse */
function originOf(url: string): string | undefined {
    try {
        const { protocol, host } = new URL(url, pageUrl())
        // not `URL.origin`: that is "null" for every custom scheme (`capacitor://localhost`), which would make them all equal
        return `${protocol}//${host}`
    } catch {
        return undefined
    }
}

/**
 * the URL a request goes to, put together as axios does: `scheme://` and `//` leave the `baseURL` out, unless axios'
 * `allowAbsoluteUrls: false` has it put before every URL
 */
function fullUrl(baseURL: string | undefined, url = "", allowAbsoluteUrls?: boolean): string {
    if (!baseURL || (allowAbsoluteUrls !== false && /^([a-z][a-z\d+\-.]*:)?\/\//i.test(url))) return url
    return url ? `${baseURL.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}` : baseURL
}

/** the origins of `auth.tokenOrigins`; throws for an entry that is none */
export function parseTokenOrigins(tokenOrigins: Array<string> = []): Array<string> {
    return tokenOrigins.map((value) => {
        // without a scheme it would read as a path of the page, and hand the token to the page's own origin
        const origin = /^[a-z][a-z\d+\-.]*:\/\/[^/]/i.test(value) ? originOf(value) : undefined
        if (origin == null) {
            throw new Error(`auth.tokenOrigins: "${value}" is not an origin. Write it with its scheme, as in "https://files.example.com".`)
        }
        return origin
    })
}

/**
 * Tells whether a request may carry the bearer token: it goes to the origin of the client's own `baseURL` (the page's
 * origin without one), or to one of `tokenOrigins`. An absolute URL, or a `baseURL` given with the request, can lead
 * anywhere else, and the token is not that host's to read.
 */
export function createTokenScope(http: HttpClient, tokenOrigins?: Array<string>) {
    const listed = parseTokenOrigins(tokenOrigins)
    return (config: HttpRequestConfig): boolean => {
        // read per request: an app may set `defaults.baseURL` after auth is installed
        const apiBase = http.defaults?.baseURL
        const baseURL = config.baseURL === undefined ? apiBase : config.baseURL
        const origin = originOf(fullUrl(baseURL, config.url, (config as { allowAbsoluteUrls?: boolean }).allowAbsoluteUrls))
        return origin != null && (origin === originOf(apiBase ?? "") || listed.includes(origin))
    }
}
