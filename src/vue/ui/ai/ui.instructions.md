# Regira UI — AI Agent Instructions

The front-end UI toolkit (`@regira/modules/vue/ui`): the Vue components, composables, and plugins the
[entity views](../../entities/ai/entities.instructions.md) render with — paging, loading, feedback,
modal, tabs, icons, autocomplete, form inputs, and a reactive screen helper.
An app without Vue imports `toFeedbackError`, `fieldMessages`, `fieldLabel` and `setErrorTranslator` from `@regira/modules/core` ([core guide](../../../core/ai/core.instructions.md)); `useFeedback` and the components are Vue-only.

> **Never guess** a prop, emit, or signature — verify in [ui.signatures.md](ui.signatures.md) (programmatic
> API + key component props) or via the MCP source map (`list_types`/`get_type` on `regira_modules.vue.ui`).
> Worked usage: [ui.examples.md](ui.examples.md).

## Import

**The kit works à la carte.** Every component and composable here imports individually into any Vue 3
app — no entity scaffold, no plugin stack, no other module required. On a lean or headless build, reach
for these before hand-rolling a pager, spinner, toast/feedback banner, modal, tab strip, confirm button,
or autocomplete: the hand-rolled version is the expensive path and a deviation to declare
([frontend bootstrap](../../../bootstrap/ai/frontend.bootstrap.md) → _Pick the build tier first_).

Everything is re-exported from the barrel; three areas also have dedicated sub-paths for their extra
exports:

```ts
import { Paging, LoadingContainer, useFeedback, TabContainer, Tab, BsIcon, useScreen } from "@regira/modules/vue/ui"
import { Pending, Success, ErrorSummary, type FeedbackError } from "@regira/modules/vue/ui/feedback" // all on the barrel too
import { type IIconProvider, type IconProps } from "@regira/modules/vue/ui/icons"
import { DefaultModal } from "@regira/modules/vue/ui/modal" // styles: import "@regira/modules/style.css" once
```

## Plugins (install once at startup)

Plugins configure globals only — **components are imported locally by default**; import every component
from `@regira/modules/vue/ui` (or its sub-path). To opt back into app-wide registration, set
`configureGlobals({ registerComponentsGlobally: true })` (from `@regira/modules/vue/ioc`) before
installing the plugins — see the **Global registration** column.

| Plugin           | Configures                                                                      | Options                                                              | Global registration                            |
| ---------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------- |
| `feedbackPlugin` | `$feedback` (`FeedbackOut`) — app-wide toasts                                   | `{ autoHideDelay? }`                                                 | —                                              |
| `iconPlugin`     | glyph source for `Icon` (`bs`/`fa`) + friendly keys; `$icons` (`IIconProvider`) | `{ icons?, clearFirst?, source?: "bs" \| "fa", Icon?, IconButton? }` | `Icon`, `IconButton`                           |
| `loadingPlugin`  | the image `Loading` renders + the app-wide indicator for `injectLoading()`      | `{ img?, Loading?, LoadingButton?, LoadingContainer? }`              | `Loading`, `LoadingButton`, `LoadingContainer` |
| `pagingPlugin`   | the `Paging` default page size                                                  | `{ defaultPageSize?, Paging? }`                                      | `Paging`                                       |
| `modalPlugin`    | the app-wide modal — provides it for `injectModal()`                            | `{ Modal?: ModalComponent }`                                         | `MyModal`                                      |
| `screenPlugin`   | exposes the shared `useScreen()` instance as `$screen` / `inject("screen")`     | `{ sizes? }` — override `SCREEN_SIZES` breakpoints                   | —                                              |

`loadingPlugin`'s `img` brands the indicator; skip the plugin (or leave the image out) and `Loading`
renders a built-in Bootstrap spinner instead, so the loading state stays visible either way. Its
screen-reader text comes from an injectable `loadingLabel` (`app.provide("loadingLabel", …)`, default
`"Loading…"`) — provide it from your translations to localise.

`$feedback`, `$icons`, `$screen` are typed on Vue's `ComponentCustomProperties`. `Icon` works without
`iconPlugin` (defaults to Bootstrap glyphs). Modals need no plugin either — but installing
`app.use(modalPlugin, { Modal: MyBrandedModal })` swaps **every** modal in the app, including the ones
rendered inside library components (`ConfirmButton`, `ErrorSummary`, `LoginModal`, …), which resolve it
via `injectModal()`. Import `@regira/modules/style.css` once in `main.ts` for the backdrop/overlay styling.

The `Xxx?` component options take a replacement skin (compile-checked against the matching props
contract) and swap what the plugin registers globally — so custom variants also reach apps that use
`registerComponentsGlobally` instead of local imports. `loadingPlugin { Loading }` goes further, like
the modal: `LoadingContainer`/`LoadingButton` resolve their indicator via `injectLoading()`, so the
swap propagates inside library components too. `iconPlugin { Icon }` does not — library-internal call
sites keep the library `Icon` (re-map glyphs via `icons`/`source`, restyle via `rg-icon`).

## Areas

| Area         | Key components                                                                                                                                                        | Programmatic                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| paging       | `Paging`, `ResultSummary`, `LoadMore`                                                                                                                                 | `usePaging`, `pagingDefaults`, `loadMoreDefaults`, `ButtonType`, `pagingPlugin`                                                             |
| loading      | `Loading`, `LoadingContainer`, `LoadingButton`                                                                                                                        | `loadingPlugin`                                                                                                                             |
| feedback     | `Feedback`, `Pending`, `Success`, `ErrorSummary`                                                                                                                      | `useFeedback`, `toFeedbackError`, `fieldMessages`, `setErrorTranslator`, `FeedbackStatus`, `feedbackPlugin`, `FeedbackOut`, `FeedbackError` |
| modal        | `DefaultModal`                                                                                                                                                        | `ModalType`, `modalPlugin`, `injectModal`                                                                                                   |
| tabs         | `TabContainer`, `TabNavigation`                                                                                                                                       | `Tab` / `ITab`                                                                                                                              |
| icons        | `BsIcon`, `FaIcon`, `IconButton`                                                                                                                                      | `iconPlugin`, `loadIcons`, `IIconProvider`                                                                                                  |
| screen       | —                                                                                                                                                                     | `useScreen`, `screenPlugin`                                                                                                                 |
| autocomplete | `Autocomplete`                                                                                                                                                        | `useAutocomplete`, `autocompleteDefaults`                                                                                                   |
| buttons      | `ConfirmButton`                                                                                                                                                       | —                                                                                                                                           |
| input        | `Anchor`, `DateInput`, `DescriptionInput`, `FormButtonsRow`, `FormLabel`, `FormSection`, `NullableCheckBox`, `NullableLabel`, `FileDropZone`, `CopyToClipboardButton` | —                                                                                                                                           |
| gis          | `GMap`, `GMapLink`, `GMapButton` (Google Maps)                                                                                                                        | —                                                                                                                                           |

## What the entity views use

- **`Paging`** — `v-model="pagingInfo"` (`IPagingInfo`) + `:count="itemsCount"`; emits `change`. Pair with
  the overview composables (see entities).
- **`LoadMore`** — under a list that grows (`useSearchView({ append: true })`):
  `<LoadMore :has-more="hasMore" :load="loadMore" />`, in place of `Paging`. It loads the next page as the reader
  scrolls near it, and stays a "Show more" button (`label`) for a reader who gets there first or a browser without
  `IntersectionObserver`.
- **`LoadingContainer`** — wraps content; `:is-loading="isLoading"`.
- **`LoadingButton`** — `:is-loading` disables the button and shows the indicator in place of its content. To keep the
  label, fill the `loading` slot: `<template #loading><span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>{{ $t("save") }}</template>`.
- **`Feedback`** — `:feedback="feedback"` (the `FeedbackOut` returned by the overview/form composables);
  or use the global `$feedback` / `useFeedback()` for app-wide messages.
- **`TabContainer`** + `Tab.create(...)` — multi-tab forms.
- **`Icon`** (= `BsIcon`/`FaIcon`) — give it a registered friendly key (`config.icon` per entity) or a raw
  icon class; seed friendly keys via `iconPlugin`.
- **`useScreen()`** — responsive layout (`screen.isLarge`, …) to switch form layouts.

## Composables

- `useFeedback({ autoHideDelay? })` → `FeedbackOut` (`status`, `message`, `error`, `isPending`,
  `pending(msg)` / `success(msg)` / `fail(msg, err?)` / `reset()`). `isPending` is the busy flag to disable
  buttons against double-submits; the message argument is **required** — `pending()` does not compile.
  The result is `reactive()`, so bind the fields straight (`:disabled="feedback.isPending"`) — and, as with
  any reactive object, destructuring it snapshots the values. Only `success()` hides itself, `autoHideDelay` ms
  later (default 1500; `0` keeps it up); `pending()`, `fail()` and `reset()` cancel a hide still waiting, so a
  failure shown right after a success stays up.
- `toFeedbackError(ex)` → what `fail()` should show for a failed request: its field map, else the server's
  `detail`/`message` text (or a plain-text 400 body), else `undefined`. It reads the ProblemDetails `errors` an
  Entities API answers a 400 with, and a bare field map too, and starts each segment of a key's path lower-case to
  match the model's field names (`CategoryId` → `categoryId`, `Lines[0].Quantity` → `lines[0].quantity`); keys alike once lower-cased share their messages. A field `errors` lists that the body's
  `errorDetails` does not name shows too.
  **It translates validation errors.** A server validator returns, per error, a text or a translation key
  (`ValueTooLarge`). Every message is looked up in the app's translation messages (`useLang`,
  [lang](../../lang/ai/lang.instructions.md)): a key found there shows its translation, `{name}` placeholders filled
  from the error's `args` — listed in the body's `errorDetails`, `{ key, message, args? }` — whatever their case; any
  other message shows as the server sent it. Nothing to wire: add the keys the API returns to the messages. The text
  is fixed when the request fails — switching language re-translates on the next failure.

    ```json
    {
        "ValueTooLarge": { "en": "At most {max}", "nl": "Maximaal {max}" },
        "Required": { "en": "Required", "nl": "Verplicht" }
    }
    ```

- `fieldMessages(error, name)` → the messages of one field in a field map, `feedback.error` or a client-side one, as
  an array: empty when the field has none, or when the error is text or unset. Read a field through it rather than
  `feedback.error[name]`: it reads the map's own keys only, so a field named like an object member (`constructor`)
  never finds the inherited one. A field may hold several messages — `fieldMessages(feedback.error, "title").join(" ")`.
- **`<Feedback>` lists a failure's field map under its message**, each field headed by `fieldLabel(name)`: the field's
  key translated as the messages are, so the `dueDate` an app labels "Deadline" heads its errors as "Deadline", else
  the key in words ("Due date"; a foreign key `categoryId` reads "Category"). The messages under the key `""`, which
  belong to no one field, show without a heading. A form that shows each field's messages at its input passes
  `:hide-field-errors="true"`, so they show once: the summary then keeps the message, a text error and the `""`
  messages. A field the form has no input for then shows nowhere, so leave the list on where the server can name one.
- `setErrorTranslator(translator)` → for an app whose translations live in another i18n library, such as vue-i18n.
  Call it once at startup and `toFeedbackError` — so every entity form — translates through it instead of `useLang`:
  the translator receives each message and its args as the server sent them, and answers the translation, or
  `undefined` to show the message as is. A translator that throws is logged, and the message shown. `undefined`
  restores the `useLang` default. The entity views' own feedback texts ("Saved", "Saving {title} failed", …) reach
  it too, the English text as the key and `{ title }` / `{ id }` as args — the key list is in
  [entities.patterns.md](../../entities/ai/entities.patterns.md) → _Translating the views' own feedback texts_.

    ```ts
    import { setErrorTranslator } from "@regira/modules/vue/ui"
    const { t, te } = i18n.global
    // te() first: vue-i18n warns on a missing key, and a message that is plain text is one
    setErrorTranslator((key, args) => (te(key) ? t(key, args) : undefined))
    ```

    vue-i18n reads a dotted key as a path into nested messages (`order.notOpen` → `{ order: { notOpen } }`), and
    matches placeholder names by case.

- `useAppFeedback()` → the **app-wide** `FeedbackOut` the feedback plugin installs — the panel the shell
  renders, as opposed to the per-form instance `useFeedback()` mints. Call it during setup and keep the result:
  it resolves through `inject()`, so a call inside an event handler or after an `await` throws. Use the result to
  report from a handler that owns no panel of its own (an add-to-cart button); it throws if the plugin was never
  installed.
- `useScreen()` → `{ size, screen }` where `screen` exposes `isSmall`…`isExtraExtraLarge`, `layout`,
  `isSize`. It is a **module-level shared instance** that owns a single debounced
  `resize`/`orientationchange` subscription, so it tracks the viewport with or without `screenPlugin`
  installed. Every caller gets that same instance — `updateSize()` moves the breakpoints app-wide.
- `useAutocomplete(props, { emit })` → search/select state for building a custom autocomplete (the
  `Autocomplete` component already wraps it).
- `usePaging({ pagingInfo, count, maxPages, emit })` → page window/routes/change handling for a custom
  pager skin (the `Paging` component already wraps it).

## Customizing the look

The kit's default styling is deliberately plain Bootstrap 5 — restyling is encouraged and expected.
[ui.customize.md](ui.customize.md) is the canonical guide: a 5-layer ladder from theme tokens
(`--rg-*` CSS variables) and stable `rg-*`/`is-*` class hooks, over slots, to contract-typed
replacement skins and `scaffold.mjs --ui <Component>` ejects. Reach for a built-in and restyle or eject
it before writing a new component.

## Gotchas

- **Icon name resolution.** `Icon` renders a registered friendly key (`new`, `search`, …) via
  the seeded map, and renders a raw class (`bi bi-grid`, `fa-solid fa-user`) directly when given one;
  `source` (`"bs"`/`"fa"`) selects which glyph set `iconPlugin` seeds. The glyph **font CSS** is separate —
  import it (`bootstrap-icons`/Font Awesome) or every glyph stays blank. The same resolution applies to every
  `icon`-typed prop in the kit (`IconButton`, `Tab.create({ icon })`, the nav config), so the rules below hold
  everywhere one is accepted.
- **The registered keys are a fixed list — an unregistered one renders nothing** (with a console warning,
  easily lost in a busy log). Every `bs` key is listed in `ui.signatures` → _Icons_; the installed type
  declarations carry both sets (`node_modules/@regira/modules/dist/vue/ui/icons/bootstrap-icons.d.ts`, 126, and
  `fontawesome-icons.d.ts`, 67) — pick from a list rather than guessing a plausible name, or pass the raw
  class. The `fa` set is a **subset with different coverage**, not a mirror — `admin`, `calendar`, `settings`,
  `tag`, `list` and 54 more exist only under `bs`, and `iconPlugin({ source: "fa" })` re-seeds the shared map,
  so switching source silently blanks every key the `fa` set does not define. Register your own with
  `iconPlugin`'s `icons` option instead of adding a raw class per call site.
- **An icon-only button has no name of its own.** The glyph is `aria-hidden`, so an `IconButton`, a
  `ConfirmButton` or a `<button>` holding only an `Icon` reads as a bare "button" to screen readers and browser
  automation. Give it `aria-label` (it falls through to the root `<button>`). A label hidden below a breakpoint
  (`d-none d-md-inline`) is hidden from assistive tech too, so such a button keeps the same text in `aria-label`
  — as `FormButtonsRow` and the scaffolded slices do.
- **`FormLabel` renders BELOW its input** — it is a `<small class="form-text text-body-secondary">` caption, not a
  `<label>` above the field, and the scaffolded forms follow that order. Two consequences for rows you write
  yourself: a row mixing labelled fields with buttons aligns **`flex-start`**, never `flex-end` (which lines
  the button up with the caption's baseline, ~20px below the input it belongs to), and a labelled field group
  is taller than a bare `.form-control`, so match top edges rather than heights. Same trap on checkboxes:
  Bootstrap's `.form-check` floats the box and baseline-aligns the label, which only looks right for plain
  text — a label that is a badge, chip or any taller element needs the `.form-check` laid out as a centred flex
  line instead.
- **Modal is a component, not a composable.** There is no `openModal()` here — use `DefaultModal` with
  `:is-visible` (one-way; it has no `update:isVisible` emit) plus `@close`/`@cancel` to flip your own state
  (its backdrop/overlay CSS ships in `@regira/modules/style.css`). For entity edit-in-modal, use `useModal` from
  the [entities](../../entities/ai/entities.signatures.md) module. It renders in place, so put it inside
  `<Teleport to="#modals">`. It focuses its dialog when it opens, so Esc closes it, and gives focus back to the element that had it when it closes; the `footer-submit-button` slot's
  `handleSubmit` prop submits (`handleClose` there is a deprecated alias of it, removed in the next major version). The dialog is a `role="dialog"` with
  `aria-modal="true"`, named by its title (`aria-labelledby`; without a header, `aria-label` from `title`) — a `title`
  slot gets the id as `titleId`: `<template #title="{ titleId }"><h3 :id="titleId">…</h3></template>`. Tab and
  Shift+Tab stay inside the dialog, and the page behind does not scroll while any modal is open; nested modals give
  the scroll back once, when the last one closes.
- **`FileDropZone` takes drops only.** It renders no `<input>` or browse button: pair it with `browse()` from
  `@regira/modules/utilities/file-utility` for click and keyboard users. Its `isDropping` is `true` while a drag
  that carries files is over the zone, children included, and `false` again once it leaves or drops, even when a
  child handles the drop and stops it. Other drags, such as a row dragged inside the zone, neither set it nor emit
  `drop-files`. Every drop on the zone is cancelled, so the browser never opens a dropped file in place of the page.
- **`Feedback` needs a `FeedbackOut`** — pass the one from a composable (`useFeedback()` or an
  overview/form composable), not a string.
- **`Autocomplete`'s result panel places itself.** It is teleported to `<body>` and `position: fixed`, so a
  scrollable modal body or an `overflow: hidden` card never clips it — don't add `overflow: visible`
  workarounds. It opens below the control, flips **above** it when the results do not fit below and there is
  more room above (a field at the foot of a modal), and clamps its height to the room on the side it opens
  to — `--rg-dropdown-max-height` is the ceiling, not the height. It follows the control while open (scroll,
  resize, a layout shift) and hides while the control is scrolled out of its scroll container.
  Style it with `resultClass`/`itemsClass`/`itemClass` or a global `.autocomplete-items` rule: a selector
  scoped to an ancestor of the input does not reach a panel that lives on `<body>`, and neither does anything
  inherited from one — set `--rg-dropdown-max-height`/`--rg-dropdown-z` on `:root` or `.autocomplete-items`,
  not on a container, and give the panel a `resultClass` of its own when the form sits in a region with its
  own font size, colour or `data-bs-theme`.
  A replacement skin gets this from `useAutocomplete` only if it binds **both** `:style="resultStyle"` and
  `ref="resultEl"` on the panel, and renders it in `<Teleport to="body">`; without the element ref the panel
  cannot be measured and always opens down, and without the teleport a `transform`ed ancestor would become
  the fixed panel's containing block. It should also keep the ARIA wiring `Autocomplete` renders — the input
  as `role="combobox"` with `aria-expanded` (`isOpen`), `aria-controls` (`listboxId`) and
  `aria-activedescendant` (`optionId(selectedIndex)` while open), the list as `role="listbox"` with
  `:id="listboxId"`, each result as `role="option"` with `:id="optionId(i)"` — because the teleported panel
  is otherwise unrelated to the input in DOM order. Take both ids from `useAutocomplete`: they are unique
  across every skin on the page, so an ejected copy and the library's own never share one. `moveSelection` scrolls
  the option with that id into view.
- **`Autocomplete`'s arrow keys select as they move**, so each press fires `select`. Where a selection acts at
  once — a search, a row added to a list — set `confirmSelection`: the arrow keys then only highlight a result, and
  Enter or a click selects it. Once the results are in, a result's exact text, typed, is selected by Enter or by a
  click outside the control, not by Tab. Enter with nothing to select leaves the panel open.
- **Escape closes `Autocomplete`'s result panel** and clears text that selected nothing, without selecting. A modal
  around the control stays open until the next Escape. With nothing selected, an arrow key then searches and opens it
  again.
- **`Autocomplete` shows the newest search only.** `debounceTime` collapses the keystrokes inside it into one
  search; a search that answers after a newer one has started changes neither `items` nor `isLoading`, whichever
  answers first. Closing the panel (Escape, a selection, a click outside) and unmounting drop the search in flight
  the same way. A custom skin over `useAutocomplete` gets this without code of its own.
- **`Autocomplete`'s slots.** The default slot renders each result and gets `{ item, q, parts }`: `parts` is the
  display text split around the match (`{ text, match }[]`), so a custom result (two lines, an avatar) keeps the
  highlight. The `footer` slot, given `{ q, items, close }`, adds a row under the results that stays in view: actions
  on the typed text, such as "Create '…'" or "Browse all". Call `close()` before acting; the panel stays open on a
  search that found nothing, so the footer is reachable then too. The panel is on `<body>`, out of Tab's reach (a
  modal keeps Tab inside the dialog), so the arrow keys reach the footer: ↓ past the last result (or with none)
  focuses its first enabled button, link or input, ←/→ (and ↓), Home and End move between them, ↑ goes back to the
  input, Enter and Space act, Escape closes the panel, and Tab or Shift+Tab closes it with the focus back on the
  input. A custom skin over `useAutocomplete` binds `handleFooterKeydown` to `@keydown` on its
  `.rg-autocomplete__footer` inside `resultEl`. The input's focus handler searches only while the panel is closed, so
  the focus coming back from the footer leaves the results alone.
- **`Autocomplete`'s panel lines up with the field, not the input.** It is at least as wide as the closest `.rg-anchor`
  around the input, else the closest `.input-group`, else the input. A field holding more than the input group (chips
  plus the input that adds the next one) carries `rg-anchor`.
- **`@regira/modules/theme.css` is the opt-in finished look** — import it after `style.css` and before the app's
  `theme.scss`. Framework-free CSS over Bootstrap's variables and the `rg-*` hooks; `--rg-accent` re-themes it. Its
  tokens and the field contract (`rg-field`, `rg-chip`, …) are in [ui.customize.md](ui.customize.md).
- **`Autocomplete` needs the click-outside directive installed.** Its dropdown uses `v-click-outside`
  internally, so the app must install the plugin from `@regira/modules/vue/directives`
  (`import { clickOutside } from "@regira/modules/vue/directives"; app.use(clickOutside)`); without it Vue warns
  "Failed to resolve directive: click-outside" and the dropdown never closes.
- **Sub-path exports.** The modal `style.scss` (from `/modal`) is sub-path-only — everything else is on
  the main barrel, `FeedbackError`/`FeedbackIn` included, except part of the screen module: `SCREEN_SIZES`, `IScreen`, `IScreenSize` and `getWindowSize` are on neither the barrel nor a
  sub-path, so they cannot be imported from the published package (only `useScreen` / `screenPlugin` are).

## See also

- [ui.signatures.md](ui.signatures.md) · [ui.examples.md](ui.examples.md) · [ui.customize.md](ui.customize.md)
- [Entities](../../entities/ai/entities.instructions.md) — the main consumer of these components
