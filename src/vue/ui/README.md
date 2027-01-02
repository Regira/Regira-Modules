# Regira UI (front-end)

`@regira/modules/vue/ui` — the UI toolkit the [entity views](../entities/README.md) render with:
components, composables, and plugins for paging, loading, feedback, modal, tabs, icons, autocomplete,
form inputs, and responsive layout.

An app without Vue imports `toFeedbackError`, `fieldMessages`, `fieldLabel` and `setErrorTranslator` from [`@regira/modules/core`](../../core/README.md); `useFeedback` and the components are Vue-only.

## Areas

| Area         | Components                                                                                                                                                            | Programmatic                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| paging       | `Paging`, `ResultSummary`, `LoadMore`                                                                                                                                 | `usePaging`, `pagingDefaults`, `loadMoreDefaults`, `ButtonType`, `pagingPlugin`                                                                              |
| loading      | `Loading`, `LoadingContainer`, `LoadingButton`                                                                                                                        | `loadingPlugin`                                                                                                                                              |
| feedback     | `Feedback`, `Pending`, `Success`, `ErrorSummary`                                                                                                                      | `useFeedback`, `useAppFeedback`, `toFeedbackError`, `fieldMessages`, `fieldLabel`, `setErrorTranslator`, `FeedbackStatus`, `feedbackPlugin`, `FeedbackError` |
| modal        | `DefaultModal`                                                                                                                                                        | `ModalType`, `modalPlugin`, `injectModal`                                                                                                                    |
| tabs         | `TabContainer`, `TabNavigation`                                                                                                                                       | `Tab` / `ITab`                                                                                                                                               |
| icons        | `Icon`, `BsIcon`, `FaIcon`, `IconButton`                                                                                                                              | `iconPlugin`, `loadIcons`                                                                                                                                    |
| screen       | —                                                                                                                                                                     | `useScreen`, `screenPlugin`                                                                                                                                  |
| autocomplete | `Autocomplete`                                                                                                                                                        | `useAutocomplete`                                                                                                                                            |
| buttons      | `ConfirmButton`                                                                                                                                                       | —                                                                                                                                                            |
| input        | `Anchor`, `DateInput`, `DescriptionInput`, `FormButtonsRow`, `FormLabel`, `FormSection`, `NullableCheckBox`, `NullableLabel`, `FileDropZone`, `CopyToClipboardButton` | —                                                                                                                                                            |
| gis          | `GMap`, `GMapLink`, `GMapButton` (Google Maps)                                                                                                                        | —                                                                                                                                                            |

## Plugins & imports

Components are **imported locally** from `@regira/modules/vue/ui` (or a sub-path) by default — no
component is registered globally. The whole kit works **à la carte**: nearly every component or
composable drops into any Vue 3 app on its own, with no entity scaffold, no plugin stack, and no other
module required — lean and headless builds included. The one exception is `Autocomplete`: its template
uses `v-click-outside`, so the click-outside directive plugin from `@regira/modules/vue/directives` must be
installed or the directive fails to resolve and the dropdown never closes:

```ts
import { clickOutside } from "@regira/modules/vue/directives"

app.use(clickOutside) // required by Autocomplete
```

Import the library styles once in `main.ts`:

```ts
import "@regira/modules/style.css" // --rg-* tokens, modal backdrop, autocomplete dropdown, the list layout rules
import "@regira/modules/theme.css" // optional: the library's finished look over Bootstrap 5
```

`@regira/modules/theme.css` is opt-in: surfaces on a tinted page, one-field selectors with their actions and chips
inside the border, two-line suggestions, full-screen modals on phones with a modal form's buttons as a sticky footer,
and touch-sized controls. It is framework-free CSS over Bootstrap's variables and the class hooks the built-ins and
the scaffold carry, so `--rg-accent` re-themes it and leaving it out leaves plain Bootstrap. Its tokens and the field
contract are in the customize guide.

Install the plugins for the areas you use; each configures app-wide state only:

- `feedbackPlugin` → `$feedback` · `screenPlugin` → `$screen`
- `iconPlugin` → glyph source (`bs`/`fa`) + friendly icon keys, `$icons`
- `loadingPlugin` → the image `Loading`/`LoadingContainer` render (a built-in spinner when there is none) ·
  `pagingPlugin` → `Paging` page size

To opt back into app-wide registration, set `configureGlobals({ registerComponentsGlobally: true })`
(from `@regira/modules/vue/ioc`) **before** installing the plugins. With the flag on, `iconPlugin`
registers `Icon`/`IconButton`, `loadingPlugin` registers `Loading`/`LoadingButton`/`LoadingContainer`,
`pagingPlugin` registers `Paging`, and `modalPlugin` registers `MyModal` — so those tags resolve
without local imports. Each of these plugins takes matching component options (e.g.
`loadingPlugin { Loading? }`, `pagingPlugin { Paging? }`, compile-checked against the props contract)
that swap what gets registered — and `loadingPlugin { Loading }`, like `modalPlugin { Modal }`, also
swaps the indicator inside library components via `injectLoading()`.

`Icon` works without `iconPlugin` (defaults to Bootstrap glyphs) and `DefaultModal` needs no plugin; the
glyph **font CSS** (`bootstrap-icons`/Font Awesome) must be imported separately. `Icon` takes a registered
friendly key or a raw icon class. Most-used in entity UIs: `Paging`, `LoadingContainer`, `Feedback`,
`TabContainer` + `Tab.create`, `Icon`, and `useScreen`.

## Customizing the look

The default styling is deliberately plain Bootstrap 5 — restyling is encouraged and expected. Five
layers, cheapest first:

1. **Theme tokens** — override the `--rg-*` CSS variables (+ Bootstrap component-level vars) in the
   app's `theme.scss`, loaded after `@regira/modules/style.css`.
2. **CSS hooks** — every component carries stable `rg-*` root/part classes and `is-*` state classes.
3. **Slots** — typed via each component's exported `XxxSlots`.
4. **Replace the skin** — a new SFC declaring the exported contract (`XxxProps`/`XxxEmits`/`XxxSlots`)
   with behavior from the exported `useXxx` composable; the modal swaps app-wide via
   `app.use(modalPlugin, { Modal })` — every library-internal modal resolves it through `injectModal()`.
5. **Eject** — `node node_modules/@regira/modules/_template/scaffold.mjs --ui <Component>` copies the
   reference skin into the app, imports rewritten to public API.

`rg-*` and `--rg-*` are the library's namespace. Every one you write in an app stylesheet must be a hook
the library already ships, overridden — minting `.rg-card` or `--rg-surface` reads as library API and
collides the day the library ships that name. App-owned classes and tokens take an app prefix
(`.shop-card`, `--shop-surface`).

### Structural classes

The opt-in half of the shipped styling: rules `@regira/modules/style.css` provides for **your** markup to
wear, rather than hooks you restyle. Put them on your own elements; they need no `theme.scss` rule.

| Class                   | Rule                                                                                                                       | Put it on                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `entity-list`           | zeroes the child `.row` gutter margins + `min-width: 0` on the cells, so `text-truncate` clips instead of widening the row | the element wrapping an overview's header row and its item rows       |
| `entity-list--scroll-x` | adds `overflow-x: auto`                                                                                                    | a single list whose row genuinely cannot fit                          |
| `italic-muted`          | `opacity: .6; font-style: italic`                                                                                          | placeholder/inherited text; `NullableLabel`'s "no label set" fallback |

`.entity-list` sets no `overflow` on purpose — don't add one. `overflow-x: auto` next to a `visible`
`overflow-y` computes to `auto` on **both** axes, so the list becomes a scroll container that clips
absolutely-positioned descendants (a dropdown menu in a row) and breaks `position: sticky`
inside it. `entity-list--scroll-x` is the per-list opt-in for the rare row that cannot fit.

## Notes

- The barrel `@regira/modules/vue/ui` re-exports everything **except** part of the screen module: only
  `useScreen` and `screenPlugin` are re-exported — `SCREEN_SIZES`, `IScreen`, `IScreenSize`, and
  `getWindowSize` are not, and there is no `@regira/modules/vue/ui/screen` sub-path, so they cannot be
  imported from the published package. `feedback`, `icons`, and `modal` also have dedicated sub-paths;
  the modal `style.scss` is the one export only a sub-path (`/modal`) carries.
- The translator `setErrorTranslator` sets — else the `useLang` messages — also translates the entity views' own
  feedback texts ("Saved", "Saving {title} failed", …), the English text as the key and `{ title }` / `{ id }` as
  args; the keys are listed in the [entities views guide](../entities/docs/views.md).
- `Feedback` lists a failure's field errors under its message, each field headed by its label — the field's key
  translated as the messages are (`fieldLabel`), else the key in words, `dueDate` as "Due date". Errors that belong
  to no one field show without a heading. A form that shows each field's errors at its input sets
  `:hide-field-errors="true"` so they appear once; a field without an input then shows nowhere.
- `useFeedback({ autoHideDelay })`: only `success()` hides itself, `autoHideDelay` ms later (default 1500; `0`
  keeps it up). `pending()`, `fail()` and `reset()` cancel a hide still waiting, so a failure shown right after a
  success stays up until something resets it.
- Icons render `aria-hidden`, so a button showing only an icon has no accessible name: give an icon-only
  `IconButton`, `ConfirmButton` or `<button>` an `aria-label` (it falls through to the `<button>`). A label hidden
  below a breakpoint (`d-none d-md-inline`) is hidden from assistive tech as well, so keep the same text in
  `aria-label`. `FormButtonsRow` does this for its buttons.
- `FormLabel` renders **below** its input (a muted caption, not a `<label>` above it), so align a row that
  mixes labelled fields with buttons to `flex-start`.
- `FormButtonsRow` with `readonly` renders no buttons: nothing can be saved, deleted or restored, and there
  are no edits for Cancel to discard. The way back is the page's navigation or the modal's close button.
- `FileDropZone` takes drops only: it renders no `<input>` or browse button, so pair it with `browse()` from
  `@regira/modules/utilities/file-utility` for click and keyboard users. Its `isDropping` is `true` while a drag
  that carries files is over the zone, children included, and `false` again once it leaves or drops, even when a
  child handles the drop and stops it. Other drags, such as a row dragged inside the zone, neither set it nor emit
  `drop-files`. Every drop on the zone is cancelled, so the browser never opens a dropped file in place of the page.
- `TabContainer` shows the first visible, enabled tab among the URL hash (with `use-route-nav`) or the last
  selection (without), then `active`, and otherwise the default tab. `active` is read once, when the container
  is created. With `use-route-nav` the hash is written only when a tab is selected — mounting never navigates.
  `select` fires on mount and whenever the tab on screen changes, Back/Forward included; a click on a disabled
  tab is ignored.
- Modal is a component (`DefaultModal` + `:is-visible` — one-way, flip your own state on
  `@close`/`@cancel`/`@submit`), not an `openModal()` composable; for entity edit-in-modal use
  `useModal` from the entities module. It renders in place, so put it inside `<Teleport to="#modals">`. It focuses
  its dialog when it opens, so Esc closes it, and gives focus back to the element that had it when it closes; the `footer-submit-button` slot's `handleSubmit` prop submits
  (`handleClose` there is a deprecated alias of it, removed in the next major version). The dialog is a `role="dialog"` with `aria-modal="true"`,
  named by its title (`aria-labelledby`; without a header, `aria-label` from `title`); a `title` slot gets the id as
  `titleId` to put on its own heading. Tab and Shift+Tab stay inside the dialog, and the page behind it does not
  scroll while any modal is open — nested modals give the scroll back once, when the last one closes.
- `Autocomplete`'s arrow keys select as they move, so each press fires `select`. Where a selection acts at once — a
  search, a row added to a list — set `confirmSelection`: the arrow keys then only highlight a result, and Enter or
  a click selects it. Once the results are in, a result's exact text, typed, is selected by Enter or by a
  click outside the control, not by Tab. Enter with nothing to select leaves the panel open.
- Escape closes `Autocomplete`'s result panel and clears text that selected nothing, without selecting. A modal around
  the control stays open until the next Escape. With nothing selected, an arrow key then searches and opens it
  again.
- `Autocomplete` shows the results of the newest search only. `debounceTime` collapses the keystrokes inside it into
  one search, and a search that answers after a newer one has started changes neither the results nor the loading
  row, whichever answers first. Closing the panel — Escape, a selection, a click outside — and unmounting drop the
  search in flight the same way: its answer fills nothing.
- `Autocomplete`'s default slot renders each result and gets `{ item, q, parts }` — `parts` is the display text split
  around the match, so a custom two-line result keeps the highlight. A `footer` slot, given `{ q, items, close }`,
  adds a row under the results that stays in view as they scroll: actions on the typed text, such as creating a row
  from it or browsing every match. While a search has found nothing the panel stays open, so the footer is still there.
  The panel lives on `<body>`, where Tab does not reach it (in a modal, Tab stays inside the dialog), so the arrow
  keys do: ↓ past the last result, or with no results, focuses the footer's first action; ←/→ (and ↓), Home and End
  move between its actions; ↑ goes back to the input; Enter and Space act; Escape closes the panel; Tab and Shift+Tab
  close it with the focus back on the input. A custom skin over `useAutocomplete` binds `handleFooterKeydown` to
  `@keydown` on its `.rg-autocomplete__footer`, inside the element bound as `resultEl`.
- `Autocomplete`'s panel is at least as wide as the control around the input: the closest `.rg-anchor`, else the
  closest `.input-group`, else the input itself. Put `rg-anchor` on a field that holds more than the input group —
  chips and the input that adds the next one — and the panel lines up with the whole field.
- `Autocomplete` renders its result panel on `<body>` (a `Teleport`) with `position: fixed`, so no
  ancestor's `overflow` — a scrollable modal body, an `overflow: hidden` card — clips it. It places the panel
  against the viewport itself: it opens below the control, flips **above** it when the results do not fit
  below and there is more room up there (the field at the foot of a modal), and caps its height to the room
  on the side it opens to, so a long list scrolls instead of running off screen. It follows the control while
  open — a scroll, a resize, or the form shifting around it — and hides while the control is scrolled out of
  view inside its scroll container. Nothing to configure — `--rg-dropdown-max-height` stays the ceiling.
  The panel lives on `<body>`, outside your markup, so style it through `resultClass` / `itemsClass` /
  `itemClass` or a global `.autocomplete-items` rule; a selector scoped to an ancestor
  (`.my-form .autocomplete-items`) does not reach it. Neither does anything it would inherit from one: set
  `--rg-dropdown-max-height` / `--rg-dropdown-z` on `:root` or `.autocomplete-items` rather than on a
  container, and a font size, colour or `data-bs-theme` on a region around the form leaves the panel on the
  page's own — give it a `resultClass` that matches the region. For assistive technology the input is a
  `combobox` whose `aria-controls` names the panel's `listbox` and whose `aria-activedescendant` follows the
  arrow-key selection, so screen readers keep the two together even though the panel sits elsewhere in
  the DOM. Label the input as usual (`<label for>` or `aria-label`).
