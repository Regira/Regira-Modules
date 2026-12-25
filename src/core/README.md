# Regira Core (front-end, framework-free)

`@regira/modules/core` — the part of the Vue modules that needs no framework: the entity model and its HTTP
services, the shared axios instance, the service container, the formatters, the auth service and token stores,
the translation helpers, and the mapping of a failed request to the errors a form shows. An app without Vue — a
React or plain TypeScript app — imports these from here and installs no Vue package.

A Vue app imports them from the `vue/*` entries (`vue/entities`, `vue/http`, …), which re-export the same
modules. Both entries share one container and one axios instance — a factory registered on
`defaultServiceProvider` here is the one `$services` runs (on every `get`, so a `new …()` factory gives a new
instance each time), and the axios instance `initAxios` creates here is the one `useAxios()` returns from `vue/http`.

## What it provides

| Area                          | Exports                                                                                                                                                                                                                                                                                    | Documented in                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Entity model and services     | `IEntity`, `isNewEntity`, `EntityBase`, `EntityServiceBase`, `JSONService`, `IEntityService` and its result types, `IConfig`, `NavTypes`, `ISearchObject`, `ArchivedFilter`, `SearchObjectBase`, `DefaultSearchObject`, `PagingInfo`, `DEFAULT_PAGESIZE`, `SortByInfo`, `EntityDescriptor` | [Entities](../vue/entities/README.md)     |
| Navigation                    | `NavItem`, `NavGroup`, `createNavItem`, `createNavGroup`, `importDashboard`, `importNavbar`, `buildNavigationTree`, `isNavItem`                                                                                                                                                            | [Entities](../vue/entities/README.md)     |
| Query and date helpers        | `cleanQueryParams`, `parseQueryParams`, `liftDates`                                                                                                                                                                                                                                        | [Entities](../vue/entities/README.md)     |
| HTTP                          | `initAxios`, `useAxios`, `getFile`, `upload`, `createQueryString`, `AxiosWithFilesInstance`                                                                                                                                                                                                | [HTTP](../vue/http/README.md)             |
| Service container             | `ServiceProvider`, `defaultServiceProvider`, `get`, `IServiceProvider`                                                                                                                                                                                                                     | [IoC](../vue/ioc/README.md)               |
| Formatters                    | `formatDate`, `formatShortDate`, `formatDateTime`, `formatNumber`, `formatCurrency`, `formatPercentage`, …                                                                                                                                                                                 | [Formatters](../vue/formatters/README.md) |
| Auth service and token stores | `AuthService`, `IAuthOptions`, `CookieTokenManager`, `MemoryTokenManager`, `LocalStorageTokenManager`, `registerCredentialUrls`                                                                                                                                                            | [Auth](../vue/auth/README.md)             |
| Translations                  | `translate`, `translateMessage`, `formatText`                                                                                                                                                                                                                                              | [Lang](../vue/lang/README.md)             |
| Errors of a failed request    | `toFeedbackError`, `fieldMessages`, `fieldLabel`, `setErrorTranslator`, `FeedbackError`, `ErrorTranslator`                                                                                                                                                                                 | [UI](../vue/ui/README.md)                 |

Each export behaves as its module's docs describe; this entry adds no API of its own except `defaultServiceProvider`,
the container `vue/ioc` exports as its default.

Its stylesheet sits beside it: `@regira/modules/theme.css`, compiled from `src/core/ui/theme/`, is the library's
opt-in finished look over Bootstrap 5. It holds no framework code, so a Vue app, a React app and plain markup import
the same file, after Bootstrap and before the app's own theme. Its tokens and class contract are in the
[UI customize guide](../vue/ui/ai/ui.customize.md).

## Translating validation messages without Vue

`toFeedbackError` pairs each validation message with the app's translations, and starts each segment of a field key
lower-case (`CategoryId` → `categoryId`), so the keys match the model's field names. In a Vue app the default is the
`useLang` messages, and in a React app the messages of its `createRegira({ lang })`. Without a framework layer there
is no default: a message shows as the server sent it until the
app sets its own translator, once at startup.

```ts
import { setErrorTranslator, translate, formatText, type ITranslationMessages } from "@regira/modules/core"

const messages: ITranslationMessages = {
    Required: { en: "This field is required", nl: "Dit veld is verplicht" },
    MaxLength: { en: "At most {MaxLength} characters", nl: "Hoogstens {MaxLength} tekens" },
}
setErrorTranslator((key, args) =>
    messages[key] == null
        ? undefined
        : translate(key, messages, "en", (text) => formatText(text, args as Record<string, string>, { ignoreCase: true }))
)
```

The server may name an arg `maxLength` for a `{MaxLength}` placeholder, so match names with `ignoreCase`, as the Vue
default does. An app's translator wins over the default whichever of the two is set first;
`setErrorTranslator(undefined)` restores the default. It also translates the entity controllers' own feedback texts
("Saved", "Saving {title} failed", …), the English text as the key and `{ title }` / `{ id }` as args; the
[entities views guide](../vue/entities/docs/views.md) lists them.

## What the framework layers add

The composables (`useSearchView`, `useDetails`, `useForm`, `useModal`, `usePaging`, `useScreen`, …), the stores, the plugins, the route guard and every
component import Vue. They live in the `vue/*` modules, and this entry has no equivalent for them. A React app gets
the same logic as hooks, with an app-wide provider and React Router glue, from
[`@regira/modules/react`](../react/README.md) (experimental); it has no UI kit.
