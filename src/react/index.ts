// The React layer over the core's controllers: a hook per Vue composable whose logic lives in `src/core`, the app-wide
// state a provider hands down, and the React Router glue. Experimental: its API may change in a minor release.

// the app: its state, the provider, and the hooks that read it
export {
    createRegira,
    authView,
    type Regira,
    type RegiraOptions,
    type RegiraAuthOptions,
    type RegiraLangOptions,
    type AuthView,
    type DataRouter,
    type OnAuthenticatedOptions,
} from "./regira"
export {
    RegiraProvider,
    useRegira,
    useLang,
    useAuth,
    useAppFeedback,
    useOnAuthenticated,
    useNavigateByName,
    type RegiraProviderProps,
    type LangView,
    type NavigateByName,
} from "./provider"

// routing
export {
    entityRoutes,
    routeAllows,
    routeNames,
    pathByName,
    pageOf,
    type RouteHandle,
    type AuthCheck,
    type Match,
    type NamedRoute,
    type EntityRouteComponents,
} from "./route"

// boxes: how the hooks hear the controllers
export { createBoxStore, reactBox, storeOf, useBox, useBoxStore, useController, useEvent, useLatest, type BoxStore } from "./box"
export type { Box, BoxFactory } from "../core/box"

// feedback
export { useFeedback, feedbackView, type FeedbackView } from "./feedback"
export { FeedbackStatus } from "../core/feedback/feedback"

// entities
export {
    useOverviewCore,
    useSearchView,
    useListView,
    useRouteOverview,
    toQuery,
    toSearch,
    type OverviewCoreIn,
    type OverviewCoreOut,
    type SearchViewIn,
    type SearchViewOut,
    type ListViewIn,
    type ListViewOut,
    type RouteOverviewIn,
    type RouteOverviewOut,
} from "./overview"
export { useDetails, useDetailsRoute, type DetailsOut, type DetailsRouteOut } from "./details"
export { useForm, type FormIn, type FormOut } from "./form"
export { FormStates, type FormFailure } from "../core/entities/form/form"
export { useFilter, type FilterIn, type FilterOut } from "./filter"
export { useModalForm, useOwnedModal, type ModalFormIn, type ModalFormOut, type OwnedModalIn, type OwnedModalOut } from "./modal"
export type { ModalItemDefaults } from "../core/entities/form/modal"
export {
    useOwnedCollection,
    useListInput,
    useListItemInput,
    type OwnedCollectionIn,
    type OwnedCollectionOut,
    type ListInputOut,
    type ListItemInputIn,
    type ListItemInputOut,
} from "./collections"
export { PoolCache, defaultPoolCache, createStore, defineEntityStore, usePooledEntity } from "./pooling"
export type { IPoolHandler } from "../core/entities/pooling/pool"
export { preload, whenPreloaded, type PreloadOptions } from "./preloading"
export type { PreloadResult } from "../core/entities/preloading/preloader"
export type { IPoolCache, PoolCacheOptions } from "../core/entities/pooling/PoolCache"

// the screen and paging
export { useScreen, type ScreenOut } from "./screen"
export { SCREEN_SIZES, type IScreen, type IScreenSize } from "../core/screen/screen"
export { usePaging, type PagingIn, type PagingOut } from "./paging"

// online
export { useOnline, type OnlineOut } from "./online"

// auth forms
export {
    useLoginForm,
    useChangePasswordForm,
    useForgotPasswordForm,
    useResetPasswordForm,
    type LoginFormIn,
    type LoginFormOut,
    type ChangePasswordFormIn,
    type ChangePasswordFormOut,
    type ForgotPasswordFormIn,
    type ForgotPasswordFormOut,
    type ResetPasswordFormIn,
    type ResetPasswordFormOut,
} from "./auth-forms"
export type { ForgotPasswordOptions } from "../core/auth/forms"
export type { RouteAccess } from "../core/auth/route-allows"

// ui: the logic of a component, without the component
export { useAutocomplete, type AutocompleteIn, type AutocompleteCallbacks, type AutocompleteOut } from "./autocomplete"
export type { ResultStyle, Autocomplete as AutocompleteController } from "../core/ui/autocomplete"
