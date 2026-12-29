# Regira UI — API Signatures Reference

Verbatim TypeScript signatures for `@regira/modules/vue/ui`. Do not guess — look up here first. For any
component prop not listed, use the MCP source map (`get_type` on `regira_modules.vue.ui`).

**Where each export lives** — headings group by _category_, so searching for a component name finds nothing.
Look the name up here, then fetch its heading, e.g.
`get_package(id: "regira_modules.vue.ui", section: "ui.signatures", heading: "Buttons & input components")`:

| Heading                      | Exports                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Plugins`                    | `feedbackPlugin`, `iconPlugin`, `loadingPlugin`, `pagingPlugin`, `modalPlugin`, `screenPlugin`                                                                                                                           |
| `Feedback`                   | `useFeedback`, `useAppFeedback`, `toFeedbackError`, `fieldMessages`, `fieldLabel`, `setErrorTranslator`, `Feedback`, `ErrorSummary`, `FeedbackStatus`, `FeedbackError`, `FeedbackOut`                                    |
| `Paging`                     | `Paging`, `usePaging`, `ButtonType`, `ResultSummary`, `LoadMore`                                                                                                                                                         |
| `Loading`                    | `Loading`, `LoadingButton`, `LoadingContainer`, `injectLoading`                                                                                                                                                          |
| `Modal`                      | `DefaultModal`, `ModalType`, `injectModal`                                                                                                                                                                               |
| `Tabs`                       | `TabContainer`, `TabNavigation`, `Tab`, `ITab`                                                                                                                                                                           |
| `Icons`                      | `Icon`, `BsIcon`, `FaIcon`, `IconButton`, `loadIcons`                                                                                                                                                                    |
| `Screen`                     | `useScreen` (`SCREEN_SIZES` / `IScreen` are documented there but not importable)                                                                                                                                         |
| `Autocomplete`               | `Autocomplete`, `useAutocomplete`                                                                                                                                                                                        |
| `Buttons & input components` | `ConfirmButton`, `DateInput`, `DescriptionInput`, `FormButtonsRow`, `NullableCheckBox`, `NullableLabel`, `FileDropZone`, `Anchor`, `FormLabel`, `FormSection`, `CopyToClipboardButton`, `GMap`, `GMapLink`, `GMapButton` |

The table indexes **components, composables and plugins**. Their contract types (`XxxProps` / `XxxEmits` /
`XxxSlots`) and defaults (`xxxDefaults`) live under the same heading as the thing they belong to — or ask
`get_type(id: "regira_modules.vue.ui", typeName: "ConfirmButton")`, which resolves a component name straight to them.

**Contract convention.** Every skinnable component exports its contract from the barrel:
`XxxProps` / `XxxEmits` / `XxxSlots` (+ `xxxDefaults` where props have defaults), with behavior in an
exported `useXxx` composable where one exists. A replacement skin declares
`defineProps<XxxProps>` / `defineEmits<XxxEmits>` / `defineSlots<XxxSlots>` and is compile-checked by
`vue-tsc`. See [ui.customize.md](ui.customize.md) for the full customization ladder.

## Plugins

```ts
import { feedbackPlugin, iconPlugin, loadingPlugin, pagingPlugin, modalPlugin, screenPlugin } from "@regira/modules/vue/ui"

feedbackPlugin.install(app, options?: { autoHideDelay?: number })
iconPlugin.install(app, options?: { icons?: Record<string, string>; clearFirst?: boolean; source?: "bs" | "fa"; Icon?: IconComponent; IconButton?: IconButtonComponent })
loadingPlugin.install(app, options?: { img?: string; Loading?: LoadingComponent; LoadingButton?: LoadingButtonComponent; LoadingContainer?: LoadingContainerComponent })
// loadingPlugin's Loading swaps the indicator app-wide — incl. inside LoadingContainer/LoadingButton, which resolve it via injectLoading()
pagingPlugin.install(app, options?: { defaultPageSize?: number; Paging?: PagingComponent })
modalPlugin.install(app, options?: { Modal?: ModalComponent }) // provides the app-wide modal — swaps EVERY modal, incl. the ones inside library components
screenPlugin.install(app, options?: { sizes?: Record<string, number> }) // sizes overrides the SCREEN_SIZES breakpoints (known keys only)
```

Components are imported locally by default. When `registerComponentsGlobally` is on (set via
`configureGlobals` from `@regira/modules/vue/ioc` before install), these plugins also register their
components app-wide: `iconPlugin` → `Icon`/`IconButton`, `loadingPlugin` →
`Loading`/`LoadingButton`/`LoadingContainer`, `pagingPlugin` → `Paging`, `modalPlugin` → `MyModal`.
The `Xxx?` component options swap what gets registered (each is compile-checked against the matching
props contract), so replacement skins also reach the global-registration path. Note the asymmetry:
`modalPlugin { Modal }` and `loadingPlugin { Loading }` additionally swap library-internal call sites
(via `injectModal()` / `injectLoading()`); `iconPlugin { Icon }` does not — library components keep the
library `Icon`, whose glyphs you re-map via `icons`/`source` and restyle via the `rg-icon` hook.

## Feedback

```ts
import {
    useFeedback,
    useAppFeedback,
    toFeedbackError,
    fieldMessages,
    fieldLabel,
    setErrorTranslator,
    FeedbackStatus,
    Feedback,
    type ErrorTranslator,
    type FeedbackError,
    type FeedbackIn,
    type FeedbackOut,
    type FeedbackProps,
    type FeedbackSlots,
} from "@regira/modules/vue/ui"

export enum FeedbackStatus {
    none = "",
    pending = "Pending",
    success = "Success",
    failed = "Failed",
}
export type FeedbackIn = { autoHideDelay?: number } // ms before a success() resets itself (default 1500; 0 = never)
// ⚠️ A FIELD-ERROR MAP (the server sends { title: ["Required"] }; a client-side map may use plain strings),
// or a plain string. NOT an Error: log the exception yourself and pass toFeedbackError(ex).
export type FeedbackError = string | Record<string, string | Array<string>>
// A failed request's field map, else the server's detail/message (or plain-text 400) text, else undefined.
// Reads the ProblemDetails of a 400 ({ title, status, errors }) and a bare field map ({ CategoryId: [...] }), and
// starts each segment of a key's path lower-case to match the model's field name ("CategoryId" → "categoryId",
// "Lines[0].Quantity" → "lines[0].quantity"). "" = an error that belongs to no field.
// A message that is a key in useLang's messages — or that the translator setErrorTranslator set translates — shows its
// translation, {name} filled from the args in the body's errorDetails ([{ key, message, args? }]); any other message
// shows as sent.
export function toFeedbackError(ex: unknown): FeedbackError | undefined
// One field's messages in a field map (feedback.error, or a client-side map), by the model's field name ("categoryId":
// toFeedbackError starts each segment of the server's keys lower-case, "CategoryId" → "categoryId", and only its first
// letter: "VATNumber" → "vATNumber"): [] when it has none, or when error is text or unset. Own keys only — a field
// named "constructor" never reads the inherited member; an empty message counts as none.
export function fieldMessages(error: FeedbackError | null | undefined, name: string): Array<string>
// The heading <Feedback> shows over a field's messages: the key translated as the messages are (the translator
// setErrorTranslator set, else useLang), else the key in words — "dueDate" → "Due date", "categoryId" → "Category";
// a path ("lines[0].unitPrice") as sent; "" (no one field) → "", shown without a heading.
export function fieldLabel(name: string): string
// One validation message and its args as the server sent them → the translation, or undefined to show the message.
export type ErrorTranslator = (message: string, args: Record<string, unknown>) => string | undefined
// Replaces the useLang default for every toFeedbackError call (vue-i18n: (key, args) => (te(key) ? t(key, args) : undefined));
// undefined restores it. A translator that throws is logged and the message shown. It also translates the entity
// views' own feedback texts: the English text as the key ("Saving {title} failed"), { title } / { id } as args.
export function setErrorTranslator(translator: ErrorTranslator | undefined): void
// reactive(), not a bag of refs: read the fields directly in script and template — :disabled="f.isPending".
// Destructuring it snapshots the values, as with any reactive object — pass the object, or toRefs() it.
export interface FeedbackOut {
    status: FeedbackStatus
    message: string
    error: FeedbackError | undefined
    readonly isPending: boolean // busy flag = status === FeedbackStatus.pending; gate buttons on this
    pending(msg: string): void // every setter REQUIRES a message — there is no no-arg form
    success(msg: string): void // the only state that hides itself — pending()/fail()/reset() cancel that hide
    fail(msg: string, errors?: FeedbackError): void // second arg is the FIELD-ERROR MAP above, never an Error
    reset(): void
}
export function useFeedback(input?: FeedbackIn): FeedbackOut
// the app-wide panel the feedback plugin installs, for a handler that owns no panel of its own. Call it during
// setup (in a component, or a composable a component calls) and keep the result: outside setup, and without the
// plugin, it throws
export function useAppFeedback(): FeedbackOut

// Feedback component contract:
// hideFieldErrors: the summary leaves out the named fields — for a form that shows each at its input with
// fieldMessages. A text error and the "" key's messages still show; a field without an input then shows nowhere.
export type FeedbackProps = { feedback: FeedbackOut; hideCloseButton?: boolean; enableErrorPopup?: boolean; hideFieldErrors?: boolean }
export const feedbackDefaults: { hideCloseButton: false; enableErrorPopup: false; hideFieldErrors: false }
export interface FeedbackEmits {
    (e: "close", arg: { status: FeedbackStatus; error?: FeedbackError }): void
}
export type FeedbackSlots = { "close-button"?(): any; pending?(): any; success?(): any; error?(): any }

// ErrorSummary: renders one FeedbackError on its own, for a form showing field errors without a full
// Feedback panel. Props and slots are declared in the SFC — there are no exported types to import.
// props: { msg: string; error: FeedbackError | undefined; enablePopup?: boolean; hideFieldErrors?: boolean }
//   hideFieldErrors leaves the named fields out (the form shows them at its inputs); text and ""-keyed errors still show.
//   msg and error are declared required but carry withDefaults values — msg falls back to
//   "Unfortunately, an error has occurred." and error to {}, so both can be omitted in practice.
// slots: { message?(): any; summary?(): any }
```

## Paging

```ts
import { Paging, ButtonType, usePaging, pagingDefaults, type PagingProps, type PagingEmits, type PagingSlots, type PagingComponent } from "@regira/modules/vue/ui"
// anchor (default): each page is a RouterLink to the current route with ?page=n, for an overview whose search
// follows the route; button: emits update:modelValue and change only, for a view that keeps the URL itself
export enum ButtonType {
    anchor = "Anchor",
    button = "Button",
}
export const pagingDefaults: { maxPages: number; buttonType: ButtonType }

// Paging component contract:
export type PagingProps = { modelValue: IPagingInfo; count: number; maxPages?: number; buttonType?: ButtonType }
export type PagingEmits = { (e: "update:modelValue", args: any): void; (e: "change", args: any): void }
export type PagingSlots = {
    firstPage?(props: { page: number }): any
    default?(props: { page: number; route: string; handleChange: (page: number) => void }): any
    lastPage?(props: { page: number }): any
}
export type PagingComponent // any component implementing PagingProps — pagingPlugin's Paging option type (compile-checked)
// behavior for replacement skins (page window, routes, change handling):
export function usePaging(input: { pagingInfo: Ref<IPagingInfo>; count: Ref<number>; maxPages: number; emit: PagingEmits }): {
    pagedRoute(p: number): string
    page: ComputedRef<number>
    totalPages: ComputedRef<number>
    totalVisiblePages: ComputedRef<number>
    firstPage: ComputedRef<number>
    lastPage: ComputedRef<number>
    pages: ComputedRef<Array<number>>
    visibleMaxPages: ComputedRef<number> // effective button budget — half of maxPages below the sm breakpoint
    handleChangePage(newPage: number): void
}
```

```ts
import { ResultSummary, type ResultSummaryProps, type ResultSummarySlots } from "@regira/modules/vue/ui"
export type ResultSummaryProps = { visibleCount?: number; totalCount?: number } // renders "visible / total"
export type ResultSummarySlots = { default?(props: { visibleCount?: number; totalCount?: number }): any }
```

```ts
import { LoadMore, loadMoreDefaults, type LoadMoreProps, type LoadMoreSlots } from "@regira/modules/vue/ui"
// An append list's "Show more" button that is also its infinite-scroll sentinel: scrolled within rootMargin of the
// viewport, it loads the next page; clicked, the same. Renders nothing while hasMore is false. Awaits load and ignores
// both triggers until it settles; a page that leaves it in view is followed by the next one. A load that adds
// nothing (a failure, or a search still in flight) leaves it waiting for a scroll or a click. Without
// IntersectionObserver (server rendering) the button alone loads. The observer disconnects on unmount.
export type LoadMoreProps = {
    hasMore: boolean // useSearchView({ append: true }).hasMore
    load: () => unknown // useSearchView({ append: true }).loadMore
    label?: string // the button's text, default "Show more"
    rootMargin?: string // IntersectionObserver rootMargin, default "200px"
}
export type LoadMoreSlots = { default?(): any } // the button's content
export const loadMoreDefaults: { label: string; rootMargin: string }
```

## Loading

```ts
import { Loading, LoadingButton, LoadingContainer, injectLoading, LOADING_COMPONENT_KEY } from "@regira/modules/vue/ui"
import { type LoadingComponent, type LoadingContainerProps, type LoadingContainerSlots, type LoadingButtonProps, type LoadingButtonSlots, type LoadingInput } from "@regira/modules/vue/ui"
// Loading: no props — renders the img provided by loadingPlugin ({ img }); without one it falls back to a
// built-in Bootstrap spinner labelled by the injectable `loadingLabel` (default "Loading…")
export type LoadingContainerProps = { isLoading: boolean } // dims the default slot under the indicator; the slot stays mounted, so a child still mounts and runs its own loads — hold one back with v-if
export type LoadingContainerSlots = { loading?(): any; default?(): any }
export type LoadingButtonProps = { isLoading: boolean; disabled?: boolean }
export type LoadingButtonSlots = { loading?(): any; default?(): any }
export type LoadingComponent // any component usable as the loading indicator — loadingPlugin's Loading option type (compile-checked)

export type LoadingInput = {
    img?: string // custom loading image; the built-in spinner is used when omitted
    Loading?: LoadingComponent // swaps the indicator app-wide, incl. inside LoadingContainer/LoadingButton
    LoadingButton?: LoadingButtonComponent
    LoadingContainer?: LoadingContainerComponent
} // loadingPlugin.install(app, options?: LoadingInput)

// resolves the app-wide loading indicator (the loadingPlugin swap-in, Loading otherwise); call in setup:
export function injectLoading(): LoadingComponent
// LoadingContainer/LoadingButton render their indicator through it, so a swapped Loading propagates
export const LOADING_COMPONENT_KEY: InjectionKey<LoadingComponent>
// the key injectLoading() reads and loadingPlugin provides. Prefer injectLoading() — it falls back to
// Loading when the plugin was never installed, where a bare inject(LOADING_COMPONENT_KEY) yields undefined.
```

## Modal

```ts
import { DefaultModal, ModalType, injectModal, modalDefaults, MODAL_COMPONENT_KEY } from "@regira/modules/vue/ui"
import { type ModalProps, type ModalEmits, type ModalSlots, type ModalComponent } from "@regira/modules/vue/ui"
export enum ModalType {
    normal = "Normal",
    success = "Success",
    warning = "Warning",
    danger = "Danger",
}

// modal contract — DefaultModal implements it; a branded replacement declares the same types:
export type ModalProps = {
    title?: string
    isVisible: boolean
    showHeader?: boolean
    showFooter?: boolean
    fullWidth?: boolean
    size?: "sm" | "md" | "lg" | "xl"
    type?: ModalType
    labels?: { cancel?: string; submit?: string } // footer button labels (i18n); defaults "Cancel" / "Submit"
}
export type ModalEmits = { (e: "submit"): void; (e: "cancel"): void; (e: "close"): void }
export type ModalSlots = {
    title?(props: { titleId: string }): any // titleId: the id that names the dialog (aria-labelledby) — put it on the slot's heading
    "header-close-button"?(props: { handleClose: () => void }): any
    default?(): any
    buttons?(): any
    "footer-close-button"?(props: { handleCancel: () => void }): any
    "footer-submit-button"?(props: { handleSubmit: () => void; handleClose: () => void }): any // handleSubmit emits "submit";
    //   handleClose is a @deprecated alias of handleSubmit (it submits, it does not close), removed in the next major version — use handleSubmit
}
export const modalDefaults: { showHeader: true; showFooter: true; type: ModalType.normal }
// DefaultModal renders in place (no Teleport): FormModalButton, ConfirmButton and the slice's other dialogs wrap it
// in <Teleport to="#modals">, and a modal of your own does the same. Its body renders only while isVisible (v-if).
// On open it focuses its dialog (unless an element inside already has focus), so Esc closes it without a click first;
// on close it gives focus back to the element that had it. The dialog is role="dialog" aria-modal="true", named by its
// title (aria-labelledby; with showHeader false, aria-label from title). Tab and Shift+Tab stay inside it, and the
// page's scroll is held while any modal is open (counted on <body>, so nested modals release it once).
export type ModalComponent // any component implementing ModalProps — modalPlugin's option type (compile-checked)

// resolves the app-wide modal (the modalPlugin swap-in, DefaultModal otherwise); call in setup:
export function injectModal(): ModalComponent
export const MODAL_COMPONENT_KEY: InjectionKey<ModalComponent>
// the key injectModal() reads and modalPlugin provides. Prefer injectModal() — it falls back to
// DefaultModal when the plugin was never installed, where a bare inject(MODAL_COMPONENT_KEY) yields undefined.
// usage in a component:  const Modal = injectModal()  →  <component :is="Modal" :is-visible="..." @close="...">
```

## Tabs

```ts
import { TabContainer, TabNavigation, Tab, type ITab, type TabContainerProps, type TabsEmits, type TabNavigationProps } from "@regira/modules/vue/ui"
export interface ITab {
    key: string
    icon?: string
    title: string
    isDefault: boolean
    isDisabled: boolean
    isVisible: boolean | (() => boolean)
}
export class Tab implements ITab {
    constructor(title: string, key?: string, isDefault?: boolean, isDisabled?: boolean, isVisible?: boolean)
    static create(key: string, values?: Partial<Omit<ITab, "key">>): Tab
}
// USAGE: create(key, { title, icon, isDefault?, isDisabled? }). The first positional arg is the tab KEY —
// it seeds both `key` and `title`, then `values.title` overrides the label. Pass a slug-safe key that
// matches the `<template #key>` slot and the route hash: Tab.create("form", { title: translate("form"),
// icon: "form", isDefault: true }). Never Tab.create("My Products", …) — a spaced/cased key breaks both.
// TabNavigation renders `tab.title` VERBATIM — it does not run `$t()`. Omitting `values.title` shows the
// raw key in the tab strip; translate eagerly (useLang().translate(...)) when building the tabs array.
// With an `icon`, the title is hidden below `lg` (`d-none d-lg-inline`): ui.customize → L1 → *Built-ins that hide their own text below a breakpoint*.
export type TabContainerProps = { tabs: Array<ITab | string | undefined>; useRouteNav?: boolean; active?: string }
export type TabsEmits = { (e: "select", tab: string): void }
export type TabNavigationProps = { tabs: Array<ITab>; activeTab: string }
// TabContainer renders one named slot per tab key and mounts only the active tab's (`v-if`): a ref into another tab is
// `null` and its local state resets on a switch, so keep shared state on the item. `useRouteNav` (off by default — tabContainerDefaults) syncs the
// active tab with the route hash (deep-linkable, back-button friendly) — keep it off inside popups (`:use-route-nav="!isPopup"`).
// The tab shown is the first of these that names a visible, enabled tab, else the default tab — with route nav:
// the hash, then `active` (so Back to a hash-less URL shows `active` again); without: the last selection, then
// `active`. `active` is read once, at setup: changing it later has no effect. A click on a disabled tab is
// ignored. With route nav a click writes the hash and mounting never navigates, so a container mounted while a
// navigation is pending (useForm's post-insert replace) leaves it alone. `select` fires on mount and whenever
// the tab shown changes: a click, Back/Forward, a tab turning enabled or hidden.
```

## Icons

```ts
import { Icon, BsIcon, FaIcon, IconButton, loadIcons, iconPlugin, iconDefaults, iconButtonDefaults } from "@regira/modules/vue/ui"
import { type IIconProvider, type IconProps, type IconSize, type IconButtonProps, type IconButtonSlots, type IconsConfig } from "@regira/modules/vue/ui"
export type IconSize = "sm" | "md" | "lg" | "xl"
export type IconProps = { name: string; size?: IconSize }
export const iconDefaults: { size: IconSize } // "md"
export type IconButtonProps = { icon: string; size?: IconSize; type?: "button" | "submit" | "reset" }
export const iconButtonDefaults: { type: "button" }
export type IconButtonSlots = { default?(): any }
export type IconComponent // any component implementing IconProps — iconPlugin's Icon option type (compile-checked); IconButtonComponent likewise
export type IIconProvider = { add: (key: string, icon: string) => void; source: "bs" | "fa"; map: Map<string, string> }
export type IconsConfig = { source: string; icons: Map<string, string> }
// what iconPlugin provides under the "icons.config" injection key and Icon reads to resolve a glyph.
// A replacement Icon that must resolve names the same way injects it: inject<IconsConfig | undefined>("icons.config", undefined)
export function load(icons: Record<string, string> | Array<Array<string>>): void // exported as loadIcons
// BsIcon / FaIcon props: IconProps
// Every icon-typed input (Icon name, IconButton icon, Tab.create({ icon }), config.icon) takes a registered key
// or a raw class ("bi bi-rocket", rendered as given). An unregistered key renders NOTHING (a console warning).
// Each entity slice registers its config.key as a key for its config.icon (setup.ts → addIcons), so
// <Icon :name="config.key" /> and Tab.create({ icon: "Intervention" }) name an entity's icon.
// Registered keys, source "bs" (the default; "fa" defines a smaller subset):
//   address, admin, alert, attachment, ban, bank, birthday, box, boxes, building, calendar, cancel, car, chat,
//   chatLeft, chatRight, check, checked, clear, client, clone, close, closeSq, code, collapse, collection, columns,
//   connect, contact, copy, country, csv, dashboard, date, delete, details, docTable, docx, down, download, edit,
//   email, error, euro, exit, expand, export, fiche, file, filter, folder, folderNew, folderOpen, form, from, git,
//   globe, home, import, info, internet, invoice, ip, key, language, list, locked, look, mail, manage, map,
//   markdown, maximize, message, minimize, minus, mobilePhone, move, multiline, new, notes, noUser, pay, pdf,
//   people, peppol, phone, popOut, question, receipt, report, restore, save, search, security, select, selected,
//   settings, sidebarLeft, sidebarRight, singleline, statistics, submit, tag, tenant, times, timespan, title, to,
//   today, tools, transport, tree, truck, unchecked, unlocked, up, upload, user, vCard, warning, website, wrench,
//   xlsx, xml, zip
```

## Screen

```ts
import { useScreen, screenPlugin } from "@regira/modules/vue/ui" // SCREEN_SIZES / IScreen are not re-exported from the barrel
export const SCREEN_SIZES: Record<string, number>
export interface IScreen {
    get size(): number[]
    get isExtraSmall(): boolean
    get isSmall(): boolean
    get isMedium(): boolean
    get isLarge(): boolean
    get isExtraLarge(): boolean
    get isExtraExtraLarge(): boolean
    get layout(): string
    updateSize(newSize: IScreenSize): void
    isSize(size: string): boolean
}
// module-level shared instance; it owns the debounced resize/orientationchange subscription, so it is
// reactive with or without screenPlugin (the plugin only exposes the same instance as $screen)
export function useScreen(): { size: Ref<number[]>; screen: IScreen }
```

## Autocomplete

The suggestions render as `role="listbox"` with one `role="option"` per visible result — what an end-to-end test
picks from.

```ts
import { useAutocomplete, autocompleteDefaults, Autocomplete } from "@regira/modules/vue/ui"
import { type AutocompleteProps, type AutocompleteEmits, type AutocompleteSlots, type AutocompleteOut } from "@regira/modules/vue/ui"
// AutocompleteProps<T>: { idValue?, modelValue?, data?, maxResults?, debounceTime?, enableDblClick?, autoSelect?, allowFreeInput?,
//                         confirmSelection?, resultClass?, itemsClass?, itemClass?,
//                         search?(term?): Promise<Array<T>>, idSelector?(item?): TKey|undefined,
//                         displayItemFormatter?(item?): string }
//   confirmSelection: the arrow keys only highlight a result, and Enter or a click selects it; Down or Up on a closed
//   panel searches and opens it. Once the results are in, a result's exact text, typed, is selected by Enter or by a
//   click outside the control, not by Tab, and Enter with nothing to select leaves the panel open. On a closed panel
//   handleSelect keeps the current selection: select in code through modelValue. Without confirmSelection the arrow
//   keys select as they move; on a closed panel with nothing selected they search and open it instead.
//   Only the newest search fills the results and clears isLoading: an older one answering later is ignored, and so
//   is one in flight when the panel closes (Escape, a selection, a click outside) or the component unmounts.
// AutocompleteEmits<T>: "update:modelValue" | "update:idValue" | "select" | "qInput"
// AutocompleteSlots<T>: { default?({ item: T; q: string; parts: Array<{ text: string; match: boolean }> }): any;
//                        footer?({ q: string; items: Array<T> | undefined; close: () => void }): any }
//   the scoped default slot is THE result-item rendering seam; the fallback renders
//   displayItemFormatter(item) with the matched term in bold (safe text — no innerHTML). `parts` is that display
//   string split around the first case-insensitive match of `q`, for a custom rendering that keeps the highlight.
//   footer: a row under the results, kept in view at the panel's foot (`.rg-autocomplete__footer`); `close` closes the panel
export const autocompleteDefaults: { data: () => []; maxResults: 10; debounceTime: 250; autoSelect: false }
export function useAutocomplete<T = any, TKey = number | string | T>(props, { emit }): AutocompleteOut<T, TKey>
// AutocompleteOut carries the two bindings the result panel needs: `resultStyle` (:style) and `resultEl`
// (ref) — the element it measures to place the panel below the control or flip it above, and to cap its
// height to the room there. `resultStyle` is `position: fixed` in viewport coordinates, so render the panel
// in <Teleport to="body"> (Autocomplete does). Autocomplete exposes both elements: { inputEl, resultEl, q,
// selectedItem, search(term?), reset(), resetQ() }
// AutocompleteOut.listboxId: string — the results listbox's id, unique on the page across every skin (the
// input's aria-controls); AutocompleteOut.optionId(index): string — that result's id (aria-activedescendant)
// AutocompleteOut.handleEscape(e: KeyboardEvent): void — bind to @keydown.esc: closes an open panel, clears text
// that selected nothing, drops a pending closeGently, and stops the key and its default action there, so a modal
// around the control stays open until the next Escape
// AutocompleteOut.moveSelection(step): void — bind to @keydown.down (1) / @keydown.up (-1); ↓ past the last result
// (or with none) focuses the first action in the `.rg-autocomplete__footer` inside resultEl
// AutocompleteOut.handleFooterKeydown(e: KeyboardEvent): void — bind to @keydown on that footer: →/↓, ←, Home, End
// move between its actions, ↑ focuses the input, Escape closes the panel, Tab / Shift+Tab close it with the focus
// on the input; Enter and Space are left to the action. AutocompleteOut.footerIndex: Ref<number> — the footer
// action that has the focus, -1 while the input has it
// AutocompleteOut.resultOffset is @deprecated — always { top: 0, left: 0 }; read the placement from resultStyle; removed in the next major version
```

## Buttons & input components

```ts
import {
    ConfirmButton,
    DateInput,
    DescriptionInput,
    FormButtonsRow,
    NullableCheckBox,
    FileDropZone,
    Anchor,
    FormLabel, // a <small class="form-text text-body-secondary"> caption below its input, not a <label> above it: ui.instructions → Gotchas
    FormSection,
    NullableLabel,
    CopyToClipboardButton,
} from "@regira/modules/vue/ui"
// ConfirmButton contract (ConfirmButtonProps/Emits/Slots + confirmButtonDefaults):
//   props: { icon?: string; buttonLabel?: string; modalTitle?: string; modalType?: ModalType;
//            modalLabels?: { cancel?: string; submit?: string } }   (modal title/labels default to English "Sure?" / "Cancel" / "Submit")
//   icon-only by default (no buttonLabel): pass aria-label, which falls through to the root <button>, as disabled does
//   emits: confirm | cancel | open | close ; slots: button-content, modal, default (confirm-modal body)
//   exposes: open() / close() — `open` is BOTH an emit (fired on click) and an exposed method. To raise the
//   same confirmation from another affordance (a swipe, a context menu, a shortcut), keep the button in the
//   tree and call it through a ref: <ConfirmButton ref="confirm" … /> + confirm.value?.open()
// DateInput contract (DateInputProps/Emits): { modelValue?: string | Date; culture?: string; readonly?: boolean;
//   showTime?: boolean } (v-model; it reads a string or a Date and emits `Date | undefined`; `readonly` also refuses
//   the emit — a native picker cannot write through it).
//   showTime renders <input type="datetime-local"> and keeps the time on the emitted Date; without it the
//   control picks a date only but still emits a Date — for a C# DateOnly field, which must stay a "yyyy-MM-dd"
//   string, bind a native <input type="date"> instead. The matching formatters are dateInputString / dateTimeInputString.
//   Clearing the field emits `undefined` — so a search-object field bound to it goes back to inactive
//   (`value != null` is what marks a filter active), and an unparseable value emits nothing at all.
// NullableCheckBox contract (NullableCheckBoxProps/Emits): { modelValue?: boolean | string | number; label?: string }
//   emits: "update:modelValue" (modelValue?: boolean) | "change" ({ target: HTMLInputElement })
//   (v-model: true → false → undefined, rendered indeterminate). `modelValue` is a live binding, normalised on
//   the way in (`"true"`/`"false"` and numbers included): a parent-driven change after mount — a filter's Clear,
//   a programmatic reset, a form re-filled from the server — moves the box. Bound without a listener it keeps
//   its own state, since it syncs on a prop change. `label` renders a clickable <label> beside the
//   box — pass `id` too and it is associated via `for`:
//     <NullableCheckBox v-model="so.isActive" id="isActive" :label="$t('isActive')" />
//   Omit `label` and the component renders as the bare <input> (fallthrough attrs land on it either way), for a
//   custom layout: <NullableCheckBox v-model="so.isActive" /> beside your own markup or a `NullableLabel`.
//   ⚠️ Inside a Bootstrap `.form-check` keep the bare form: `label` emits `rg-nullable-checkbox-label`, not
//   `form-check-label`, so it does not pick up Bootstrap's check alignment. Pair the bare input with your own
//   <label class="form-check-label" for> there, and use the `label` prop everywhere else.
// DescriptionInput contract (DescriptionInputProps): { label?: string; readonly?: boolean }   (v-model: string)
// FileDropZone contract (FileDropZoneEmits/Slots): emits "drop-files" (files: Array<Blob>, only for a drag carrying files) ; default slot scoped { isDropping } (true while files are dragged over the zone)
//   It renders no <input> or browse button: pair it with browse() from @regira/modules/utilities/file-utility for
//   click and keyboard users.
// FormButtonsRow contract (FormButtonsRowProps/Emits/Slots): { item?: unknown; readonly?: boolean; feedback?: FeedbackOut; showDelete?: boolean; labels?: { save?: string; cancel?: string; delete?: string; restore?: string }; modalTitle?: string } (reads item.isArchived — truthy, 0/1 ok — to gate Restore, item.$title for the delete prompt; feedback busy-gates Save/Delete/Restore against double-submits; labels/modalTitle override the English defaults for i18n — `labels.cancel`/`labels.delete` also label the confirm dialog's buttons; `readonly` renders NO buttons — nothing to save, delete or restore, and no edits for Cancel to discard; the way back is the page's navigation or the modal's close button) ; emits: cancel | remove | restore ; slots: delete (delete-confirm body; defaults to "Delete {$title}?")
```

The remaining input widgets export contract types too (`FormLabelProps` + `formLabelDefaults`,
`FormSectionProps`/`FormSectionEmits`/`FormSectionSlots`, `NullableCheckBoxProps`/`NullableCheckBoxEmits`,
`NullableLabelProps`/`NullableLabelSlots`, `AnchorProps`/`AnchorSlots`, `CopyToClipboardButtonProps` +
`copyToClipboardButtonDefaults`) — inspect exact shapes with `get_type` on `regira_modules.vue.ui`. The
gis components are contract-typed too: `GMapProps` `{ modelValue: GMapAddressInput; zoom?: number }`,
`GMapLinkProps`/`GMapLinkSlots`, `GMapButtonProps`/`GMapButtonSlots` (`GMapAddressInput` = address parts
array or a single string; `GMapButton`'s map modal resolves via `injectModal()`).

## See also

- [ui.instructions.md](ui.instructions.md) · [ui.examples.md](ui.examples.md)
