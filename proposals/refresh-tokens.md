# Proposal: Refresh tokens in the kit

As of 2026-12-30. Sources: Regira-Modules `main` (`377ccfe`) and `feature/http-client-types` (`1e57ce6`), Regira-Packages `main` (`7e2e515`), read; the offline start, run against the kit's code; and the session code of a consuming app (ShopMate). Companion: [replace-axios.md](replace-axios.md), which makes a `fetch` client the default in 7.0.0 and keeps axios as an option.

**Status: the three questions were decided on 2026-12-30 (see *Decisions*). Nothing is built.**

## Summary

The API can issue rotating refresh tokens; the kit keeps one token and never calls `auth/refresh-token`. An app on both chooses between frequent sign-ins and a long-lived token.

The kit gets a **small, opt-in core**: store the refresh token, exchange it safely, retry the refused request. Everything that is a matter of taste stays with the app, through one replaceable service and two rules it can override. An app that does not opt in sees no change.

## What the kit does, and what the app decides

| The kit | The app |
|---|---|
| Stores the refresh token next to the access token | Where: its own `ITokenManager` |
| Exchanges it once, however many requests or tabs ask | When else to renew: it can call `renew()` at any time |
| Renews after a 401 and sends the request again | How long tokens live: the API's options |
| Ends the session when the API refuses the refresh token | What to show when the API cannot be reached |
| | What counts as the same session |

There is no timer, no expiry margin and no retry policy in the kit. A renewal after a 401 needs no clock, and an app that wants to renew earlier has `renew()`.

## The extension points

Names are open.

<!-- a sketch, not compiled -->
```ts
type IAuthOptions = {
    // …
    /** opt in: exchange the refresh token at `auth/refresh-token` */
    useRefreshToken?: boolean
    /** the auth service itself; by default the kit's AuthService, which an app can subclass */
    createService?(http: HttpClient, tokenManager: ITokenManager, options: IAuthOptions): IAuthService
    /** is the stored token still of the session a request was sent in? By default: the same user */
    isSameSession?(sent: IAuthData, stored: IAuthData): boolean
    /** the API gave no verdict on the session (no connection, a 5xx): keep the user signed in? By default: no, as today */
    keepSession?(error: unknown, stored: IAuthData): boolean
}
```

- **`createService` is the main one.** `createAuth` always builds the kit's own `AuthService` today, so an app that wants another exchange has to work through interceptors. With this option it overrides one method.
- **`isSameSession`** ships in 6.8.0, where it keeps a late renewal from undoing a sign-out. This proposal reuses it.
- **`keepSession`** is useful without refresh tokens too.
- `ITokenManager` gets an *optional* `refreshToken`, so an app's own token manager keeps compiling. The three built-in ones implement it.

## One implementation for both clients

An app uses the `fetch` client or axios. The exchange and the retry are written once, in `src/core/auth`, against the shared `HttpClient` type, and import neither client.

- **The exchange** is a `post` on the `HttpClient` the auth service was given.
- **The retry** is a response interceptor that sends the refused request again with `http.request(error.config)`. The bearer interceptor runs again and sets the new token.
- **One retry per request.** The mark that a request was already retried has to survive the copy a client makes of its config, so it is a field on the config and not the object's identity.
- **The same origins as the token.** Only a 401 from the API's own origin or one of `tokenOrigins` leads to an exchange.
- **The app's own request interceptors run again** on the retry. The guide says so, since one that appends to a value would do it twice.

## The two cases that must work

### Two tabs renewing at the same moment

The API rotates: each refresh token works once. Presented a second time, it counts as stolen, and the API ends the whole session (`RefreshTokenService.Refresh`). So two tabs that both renew sign the user out.

- **Within a tab,** all requests wait for one exchange.
- **Across tabs,** the exchange runs inside `navigator.locks.request`. Once a tab has the lock, it reads the stored refresh token again. If another tab has replaced it, this tab uses the new pair and sends nothing.
- **Web Locks** is in all major browsers since March 2022, on HTTPS only ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)). Without it, only the guard within a tab remains; the guide says so.

### Starting without a connection

Today a start without a connection, or with a 503, shows the user as signed out, although the stored token is kept (run). ShopMate works around this with an interceptor that fakes an answer.

With short access tokens this is more common: the access token has usually expired by then, and only the refresh token still counts.

- **Only a refusal ends a session:** a 401 from `auth/refresh-token`. No answer, or a 5xx, never deletes a token.
- **Whether the user looks signed in meanwhile** is `keepSession`. With `true`, the store is filled from the stored token, expired or not. The next request that reaches the API renews it.

## What else changes for an app that opts in

- **`onAuthenticated` runs on every new token,** so with a 15-minute token its screens would reload every 15 minutes. ShopMate already built its own version for this reason. A renewal through the refresh token should therefore not run it, unless the user changed. `refresh({ tenantId })` still does.
- **`refresh()` keeps working** for a tenant switch. Its answer carries no refresh token, so the stored one stays.
- **A tenant chosen that way is lost at the next exchange:** `auth/refresh-token` takes only the refresh token and rebuilds the user's default claims. See decision 2.
- **A realtime connection** needs a valid token when it reconnects. It awaits `renew()` first.

## What the API needs

Both are small additions to Regira-Packages, and neither changes a default.

1. **A sign-out endpoint** that revokes the refresh token. `IRefreshTokenService.Revoke` exists, but no route calls it. Without one, a refresh token outlives the sign-out, by 14 days by default.
2. **A short grace period for a token that was just rotated,** opt-in. When the answer to an exchange is lost, as on a phone losing its connection, the client still holds the old token. Its next try looks like theft and ends the session. The lock between tabs does not help there. See decision 1.

## Considered and left out

- **The refresh token in an `HttpOnly` cookie.** Safer against injected scripts, but the API hands it out in the body only, and a cookie brings CSRF and cross-origin questions. `createService` and an own `ITokenManager` leave room for it.
- **A timer that renews ahead of expiry.** That depends on the app, and on a device clock that may be wrong.
- **Synchronising the store between tabs.** Requests read the stored token each time, so they already use the newest one.

**The trade-off to name in the guide:** in `localStorage`, a refresh token is as readable to an injected script as the access token is today. What an app gains is a short access token and a session the server can end.

## Order

1. `isSameSession`, in 6.8.0.
2. The two API additions, before the kit's part.
3. `createService`, `keepSession`, the exchange and the retry, in 7.0.0, against `HttpClient` and tested with both clients. An app then changes its session code once, whether it stays on axios or not.

## Done when

- Without `useRefreshToken`, every request, stored value and export-visible behaviour is as before.
- Ten requests refused at once lead to one exchange, and each is answered.
- A refused request with a JSON body, and an upload, arrive unchanged on the retry. A second 401 is not retried.
- Two tabs renewing at the same moment both stay signed in, tested in a real browser against an API that rotates.
- A start without a connection keeps the session when the app says so, and the first request with a connection renews it.
- A sign-out during an exchange stays a sign-out.
- A test app replaces the exchange through `createService` without an interceptor.
- Vue and React share the scenarios in `__tests__/contract/`, which run with the `fetch` client and with axios.

## Decisions

Taken on 2026-12-30:

1. **The API gets the grace period, opt-in** and a few seconds long. It weakens the detection of a stolen token for that long, so the default stays strict.
2. **A chosen tenant is the app's to keep across an exchange,** with a guide recipe that overrides the `RefreshToken` action. A seam follows when an app needs one.
3. **6.8.0 gets `isSameSession` only.** `createService` and `keepSession` come with 7.0.0.
