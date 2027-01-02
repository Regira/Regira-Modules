# Regira UI — Customization Guide

The built-ins are **deliberately plain Bootstrap 5 — restyling is encouraged and expected.** This guide
is the canonical path to a branded app: five layers, cheapest first. Climb only as high as the design
brief requires; at every layer the functionality is preserved by construction (behavior lives in the
`use*` composables, the exported contract types make replacements compile-checked by `vue-tsc`).

**Rule zero: prefer the provided components.** Reach for a built-in — restyle, wrap, or eject it if the
look doesn't fit — before writing a new component. Write a new component only when no built-in covers
the functionality.

**Scope of rule zero: the library's UI built-ins** — this guide's subject, whose behaviour (keyboard
selection, debounce, paging math, focus/Esc handling) lives in the `use*` composables, so a from-scratch
rewrite re-earns it the hard way. It does **not** govern the **scaffolded app-owned shell** —
`layout/`, `entity-navigation/`, the views — which are _default implementations_ you may replace outright
with your own design, as long as the functionality stays available (see the entities module's
[shell template](../../entities/ai/entities.shell.template.md) → _Default implementations, not
requirements_, and [entities.instructions.md](../../entities/ai/entities.instructions.md) →
_Functionality contract_ for the capability checklist a replacement must satisfy).

⚠️ **`rg-*` and `--rg-*` are the library's namespace — never define your own.** Every `rg-` class and
custom property in an app stylesheet must be a **hook the library already ships** (listed in L0/L1 below),
overridden. Minting `.rg-card`, `.rg-badge`, `--rg-surface` and the like reads as library API and silently
collides the day the library adds that name. App-owned classes and tokens take an **app** prefix
(`.shop-card`, `--shop-surface`).

## The five layers

| #   | Layer                   | You change                         | Mechanism                                                                                                                  |
| --- | ----------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 0   | **Theme tokens**        | colors, radius, spacing — app-wide | override Bootstrap component vars + `--rg-*` tokens in `src/assets/theme.scss`                                             |
| 1   | **CSS restyle**         | one component's look, CSS only     | stable `rg-*` / `is-*` class hooks                                                                                         |
| 2   | **Recompose**           | a part of a component              | named/scoped slots (typed via `XxxSlots`)                                                                                  |
| 3   | **Replace the skin**    | the entire markup                  | new SFC against `XxxProps`/`XxxEmits`/`XxxSlots` + `useXxx`; modal/loading swap app-wide via `modalPlugin`/`loadingPlugin` |
| 4   | **Eject the reference** | start from the shipped markup      | `node node_modules/@regira/modules/_template/scaffold.mjs --ui <Component>`                                                |

## L0 — Theme tokens

Import order in `main.ts` matters — the app theme comes **after** Bootstrap and the library css:

```ts
import "bootstrap/dist/css/bootstrap.min.css"
import "@regira/modules/style.css"
import "@regira/modules/theme.css" // optional: the library's finished look (below)
import "@/assets/theme.scss" // the app's theme — always give the app one, even if it starts small
```

### `@regira/modules/theme.css` — the finished look

An opt-in stylesheet that turns plain Bootstrap 5 into the library's own professional look: a tinted page with lists
and forms on white surfaces, uppercase list headers and hoverable rows, every selector one field with its actions and
chips inside the border, two-line suggestions with a footer, modals that go full-screen on phones with a modal form's
buttons as a sticky footer, and touch-sized controls under a coarse pointer. Light and dark follow `data-bs-theme`.

It contains no framework code — a Vue app, a React app and plain markup use the same file — and it restyles only
through Bootstrap's CSS variables and the class hooks in L1 — no `!important` except a phone modal's `min-height`, for
an ejected `DefaultModal` that sets its own inline — so everything in it is overridable
from `theme.scss`. It also carries the structural rules it builds on, so it works without `style.css` too. Without it
the same markup renders as plain Bootstrap. Its tokens, on `:root`:

| Token                 | Default                                         | Used by                                                   |
| --------------------- | ----------------------------------------------- | --------------------------------------------------------- |
| `--rg-accent`         | `var(--bs-primary, #0d6efd)`                    | primary and outline buttons, pagination, focus, selection |
| `--rg-accent-bg`      | `--rg-accent` at 8 %                            | hover, the selected row, the avatar                       |
| `--rg-accent-border`  | `--rg-accent` at 60 %                           | a focused field, the suggestion panel                     |
| `--rg-focus-ring`     | `--rg-accent` at 25 %                           | the focus shadow                                          |
| `--rg-radius`         | `0.5rem`                                        | controls and buttons (also sets `--bs-border-radius`)     |
| `--rg-surface-radius` | `0.75rem`                                       | surfaces and modals (also sets `--bs-border-radius-lg`)   |
| `--rg-surface-bg`     | `var(--bs-body-bg)`                             | `.rg-surface`                                             |
| `--rg-surface-border` | `var(--bs-border-color)`                        | surfaces, fields, dividers                                |
| `--rg-surface-shadow` | a 1–3 px soft shadow                            | `.rg-surface`                                             |
| `--rg-overlay-shadow` | a large soft shadow                             | modals, the suggestion panel                              |
| `--rg-page-bg`        | `var(--bs-tertiary-bg)`                         | `body`                                                    |
| `--rg-muted`          | `var(--bs-secondary-color)`                     | list headers, details, quiet icon buttons                 |
| `--rg-control-height` | `2.375rem`; `2.75rem` under `(pointer: coarse)` | fields and buttons                                        |
| `--rg-modal-padding`  | `1.25rem`                                       | the modal's padding                                       |

Re-accent the look with `--rg-accent` alone — the tints are derived from it with `color-mix()`. What `theme.css` does not
style keeps Bootstrap's colours: links (`--bs-link-color-rgb`, and `--bs-link-hover-color-rgb` on hover), `.btn-info` /
`.btn-outline-info`, the active `.dropdown-item` (`--bs-dropdown-link-active-bg` on `.dropdown-menu`), and the
`.text-primary` / `.text-info` utilities (`--bs-primary-rgb`, `--bs-info-rgb`). Set the links and the info buttons as in
the swap below.

Library tokens (shipped in `@regira/modules/style.css`, all overridable):

| Token                       | Default                      | Used by                                                                                                                                                                    |
| --------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--rg-accent`               | `var(--bs-primary, #0d6efd)` | the library's accent token — **override** it to re-accent the app; it is not a spare slot to invent siblings of                                                            |
| `--rg-accent-bg`            | `rgba(0, 0, 255, 0.1)`       | `.rg-accent-bg` — the normal-type modal header tint                                                                                                                        |
| `--rg-deleted-bg`           | `rgba(220, 53, 69, 0.25)`    | `.is-deleted` (pending-delete chips/rows)                                                                                                                                  |
| `--rg-backdrop`             | `rgba(0, 0, 0, 0.5)`         | modal mask                                                                                                                                                                 |
| `--rg-modal-z`              | `9998`                       | modal mask z-index — and the `#modals` teleport host, which the library lifts out of `.fixed-top`'s band so app chrome cannot cover a modal (`#loginModal` sits one above) |
| `--rg-dropdown-z`           | `99999`                      | autocomplete results z-index — set it on `:root` or `.autocomplete-items`: the panel lives on `<body>`, so a container's value never reaches it                            |
| `--rg-dropdown-max-height`  | `13rem`                      | autocomplete results — a ceiling: the panel clamps further to the room left above/below the control; like `--rg-dropdown-z`, set it on `:root` or `.autocomplete-items`    |
| `--rg-dragging-opacity`     | `0.6`                        | `.is-dragging`                                                                                                                                                             |
| `--rg-form-section-padding` | `0 0.5rem 0.5rem`            | `.form-section-body` — `FormSection`'s content, lined up with its title's text and clear of a frame an app gives `.form-section`; `0` sets it flush                        |

**The Bootstrap nuance an agent must not get wrong:** apps import _precompiled_ Bootstrap 5.3, whose
component styles read **component-level** vars baked at compile time (`.btn-primary { --bs-btn-bg: #0d6efd }`).
Overriding `:root { --bs-primary: … }` alone recolors almost nothing. Re-theme at the component-var level:

```scss
// src/assets/theme.scss — worked accent swap without theme.css; with it, keep only --rg-accent, the link colours and
// the .btn-info / .btn-outline-info rules
:root {
    --rg-accent: #7c3aed;
    --rg-accent-bg: rgba(124, 58, 237, 0.12);
    --bs-link-color-rgb: 124, 58, 237;
    --bs-link-hover-color-rgb: 109, 40, 217;
    --bs-border-radius: 0.75rem;
}
.btn-primary {
    --bs-btn-bg: var(--rg-accent);
    --bs-btn-border-color: var(--rg-accent);
    --bs-btn-hover-bg: #6d28d9;
    --bs-btn-hover-border-color: #6d28d9;
}
.btn-info,
.btn-outline-info {
    --bs-btn-border-color: var(--rg-accent);
    --bs-btn-hover-color: #fff;
    --bs-btn-hover-bg: #6d28d9;
    --bs-btn-hover-border-color: #6d28d9;
}
.btn-info {
    --bs-btn-color: #fff;
    --bs-btn-bg: var(--rg-accent);
}
.btn-outline-info {
    --bs-btn-color: var(--rg-accent);
}
.pagination {
    --bs-pagination-active-bg: var(--rg-accent);
    --bs-pagination-active-border-color: var(--rg-accent);
    --bs-pagination-color: var(--rg-accent);
}
```

Re-accent `.btn-info` / `.btn-outline-info` with `.btn-primary`: the scaffolded New, filter and selector buttons and
the form's overview link use them, and they stay Bootstrap cyan otherwise.

Tinting the page with `--bs-body-bg` also tints every `.form-control` and `.form-select`: precompiled Bootstrap paints
inputs with the body background, so set their `background-color` back when only the page should change.

Theming belongs in `theme.scss` — never fork or patch the library css.

## L1 — CSS restyle via class hooks

Every built-in carries stable semantic classes alongside the Bootstrap ones. Write plain css against
them in `theme.scss` — no `::v-deep`, and no `!important` except over the Bootstrap utilities a built-in
puts on its own parts (the `FormSection` header bar and the labels hidden below a breakpoint, both below).

- **Root hooks** (`rg-*`): `rg-modal`, `rg-paging`, `rg-autocomplete` (the input), `rg-feedback`,
  `rg-pending`, `rg-success`, `rg-error-summary`, `rg-confirm-button`, `rg-icon`, `rg-icon-button`,
  `rg-loading`, `rg-loading-button`, `rg-loading-container`, `rg-load-more`, `rg-form-label`, `rg-date-input`,
  `rg-nullable-checkbox`, `rg-nullable-label`, `rg-anchor`, `rg-copy-button`, `rg-file-drop-zone`,
  `rg-tab-nav`, `rg-login-form`, `rg-logout-form`, `rg-change-password-form`, `rg-reset-password-form`,
  `rg-lang-selector`.
- **Semantic roots** (no `rg-` prefix): `entity-overview`, `entity-form`, `input-selector-inline`,
  `details-summary`, `result-summary`, `form-buttons`, `form-section`, `description-input`,
  `tab-container`, `autocomplete-items` / `autocomplete-item`.
  `form-buttons` is `FormButtonsRow`'s own root, and the entity-slice scaffold wraps it in an
  app-owned `.form-toolbar` row — style that wrapper for chrome around the buttons (sticky bar,
  padding, border), or the rule lands on both elements.
- **Part hooks** where inner parts are styling targets: `rg-modal__header` / `rg-modal__body` /
  `rg-modal__footer`, `rg-paging__page`, `rg-feedback__pending` / `rg-feedback__success` /
  `rg-feedback__error` / `rg-feedback__close-button`, `rg-loading-fallback` / `rg-loading-spinner`
  (the unbranded spinner and its wrapper — size or restyle them when no `loadingPlugin` image is set),
  `form-section-title` / `form-section-body` (`FormSection`'s header bar and its content, padded by
  `--rg-form-section-padding`). The header bar carries Bootstrap's `bg-body-secondary rounded-2 px-2 mb-2` and an
  `fs-6 fw-semibold` `<h3>`, which are `!important` utilities: overriding them, the `header` slot included, needs
  `!important`.
- **State classes** (`is-*`): `is-deleted`, `is-dragging`, `is-selected` (app convention), `is-new` (a chip
  added since the last save), `.active` on the current page.
- **A modal's height**: `.modal-content` is at least `60vh` high in a `fullWidth` modal; a rule of the app's own on it
  (`.my-modal .modal-content { min-height: 36rem }`) wins without `!important`, but on a phone theme.css keeps the modal full-screen.
- **Modal parts**: `rg-modal__close`, `rg-modal__cancel`, `rg-modal__submit` (`DefaultModal`'s own buttons), and for
  markup in its `title` / `buttons` slots `rg-modal__heading` (an avatar beside the title), `rg-modal__subtitle`,
  `rg-modal__selection` / `rg-modal__selection-label` (what a selector modal hands back, beside its buttons). A form
  in a modal carries `rg-form--popup`: theme.css moves its `.form-toolbar` below the fields as a sticky footer.
- **The field contract** — the scaffolded `InputSelector` and `FilterInline` follow it; any markup that does gets
  theme.css's look:

    | Class                                                              | On                                                                           |
    | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
    | `rg-field` (with `input-group`)                                    | the field: one border around the input and its actions                       |
    | `rg-field__lead`                                                   | before the input: an icon (`input-group-text`) or an icon button (`.btn`)    |
    | `rg-field__actions`                                                | the icon buttons after the input; `rg-field__divider` between groups         |
    | `rg-field__action--accent`                                         | the field's main action; `.active` marks a toggle that is on                 |
    | `rg-field--multi` + `rg-anchor`                                    | several values: `rg-chip`s, then a borderless `rg-field` to add the next one |
    | `rg-chip` · `rg-chip__open` · `rg-chip__title` · `rg-chip__remove` | a selected value, its edit button, its text, its remove button               |
    | `rg-readonly-value`                                                | a read-only value shown as text and links instead of a field                 |

- **Surfaces and lists**: `rg-surface` (`--padded`), `rg-page-header` (`__title`, `__subtitle`), `rg-avatar`
  (`--sm`), and on an overview list `entity-list__header`, `entity-list__row`, `entity-list__title`,
  `entity-list__detail`.
- **Suggestions**: `rg-option` (`__text`, `__title`, `__detail`) for a two-line result in `Autocomplete`'s default
  slot, `rg-autocomplete__footer` around its `footer` slot, `rg-autocomplete__hint` for a keyboard hint.
- Adding a class to a component's **root** needs no prop — Vue class fallthrough:
  `<Paging class="my-pager" …>`. `Autocomplete` additionally takes `resultClass` / `itemsClass` /
  `itemClass` for its detached dropdown parts.

**Structural classes** are the other half of the shipped surface: rules in `@regira/modules/style.css`
your markup **opts into**, rather than hooks you restyle. Put them on your own elements; keep them out
of `theme.scss`.

| Class                                      | Rule                                                                                                                       | Put it on                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `entity-list`                              | zeroes the child `.row` gutter margins + `min-width: 0` on the cells, so `text-truncate` clips instead of widening the row | the element wrapping an overview's header row and its item rows          |
| `entity-list--scroll-x`                    | adds `overflow-x: auto`                                                                                                    | one list whose row genuinely cannot fit — see the ⚠️ below               |
| `italic-muted`                             | `opacity: .6; font-style: italic`                                                                                          | placeholder/inherited text; `NullableLabel`'s "no label set" fallback    |
| `entity-list__header` / `entity-list__row` | bold with a bottom border / a bottom border and vertical padding — theme.css restyles both                                 | an overview list's header row and each item row                          |
| `rg-page-header`                           | the page title's vertical spacing                                                                                          | the `<header>` around an overview's `<h1 class="rg-page-header__title">` |
| `rg-chip` / `rg-field--multi`              | a bordered inline value / chips and the next input on one wrapping line                                                    | the values of a multi-value control, and their container                 |
| `rg-field__actions`                        | the field's buttons on one line, joined to the input like input-group buttons                                              | a span holding the icon buttons inside an `input-group`                  |
| `rg-option`                                | an icon or avatar beside a suggestion's text                                                                               | `Autocomplete`'s default slot                                            |

⚠️ **Never put `overflow-x` on `.entity-list` yourself.** With a `visible` `overflow-y` it computes to
`auto` on **both** axes, turning the list into a scroll container that clips absolutely-positioned
descendants (a dropdown menu in a row) and breaks `position: sticky` inside it. The
library rule omits it deliberately; `entity-list--scroll-x` is the per-list opt-in.

### Built-ins that hide their own text below a breakpoint

The defaults suit a desktop admin UI; on a phone-first app they are a functional decision, and they show up at
375 px, never in a type-check:

| Component        | What disappears                   | Below | Condition                               |
| ---------------- | --------------------------------- | ----- | --------------------------------------- |
| `FormButtonsRow` | save/cancel/delete/restore labels | `md`  | always — the icons remain               |
| `TabNavigation`  | the tab title                     | `lg`  | only when the tab has an `icon`         |
| `FormLabel`      | the label                         | `md`  | only with `auto-hide` (default `false`) |

To keep a tab's title, omit its `icon` in `Tab.create`. Otherwise override `.rg-tab-nav .nav-link span` /
`.form-buttons .btn span` — one of the cases where `!important` is required: Bootstrap hides the label with its
`d-none` utility, which carries `!important` (`.rg-tab-nav .nav-link span { display: inline !important; }`).

## L2 — Recompose with slots

Slots are typed (`XxxSlots`, visible via `get_type`) — the main seams:

- `DefaultModal`: `title{titleId}`, `header-close-button{handleClose}`, default, `buttons`,
  `footer-close-button{handleCancel}`, `footer-submit-button{handleSubmit}` (`handleClose`: deprecated alias, removed in the next major version)
- `Paging`: `firstPage{page}`, default `{page, route, handleChange}`, `lastPage{page}`
- `Autocomplete`: scoped default `{item, q}` — **the** result-item rendering seam
- `Feedback`: `close-button`, `pending`, `success`, `error`
- `ResultSummary`: default `{visibleCount, totalCount}`
- `LoadMore`: default (the button's content)
- `ConfirmButton`: `button-content`, `modal`, default (confirm body)
- `LoginModal` / `ForgotPasswordModal`: default `{username}` — replace the whole form
- `EntityOverview`: `toolbar`, `head`, `row{item, remove, reload}`, `paging{page, pageCount, count, setPage}`
- `InputSelectorInline`: `chip{row}`, `selector{add, exclude}`
- `FormSection`: `header{collapsed, showSummary}`, `title`, default, `summary`, `always`

Wrapping is the slot-level alternative: a local component that renders the library one with your
defaults/skin, same props/emits (e.g. an i18n'd `FormButtonsRow`).

## L3 — Replace the skin (contract-first)

A replacement SFC is three lines of wiring plus free markup — behavior arrives from the composable:

```vue
<script setup lang="ts">
import { usePaging, pagingDefaults, type PagingProps, type PagingEmits, type PagingSlots } from "@regira/modules/vue/ui"
import { toRefs } from "vue"
import { useVModelField } from "@regira/modules/vue/vue-helper"
import type { IPagingInfo } from "@regira/modules/vue/entities"

const emit = defineEmits<PagingEmits>()
const props = withDefaults(defineProps<PagingProps>(), { ...pagingDefaults })
defineSlots<PagingSlots>()

const pagingInfo = useVModelField<IPagingInfo>(props, emit)
const { count } = toRefs(props)
const { page, pages, totalPages, pagedRoute, handleChangePage } = usePaging({ pagingInfo, count, maxPages: props.maxPages!, emit })
</script>
<!-- markup is yours — keep the rg-paging root hook and stay responsive -->
```

**The modal and the loading indicator swap app-wide.** They are the components with library-internal
call sites: modals inside `ConfirmButton`, `ErrorSummary`, `LoginModal`, `ForgotPasswordModal`, gis
`GMapButton` resolve via `injectModal()`; the spinner inside `LoadingContainer`/`LoadingButton` resolves
via `injectLoading()`. One line in `main.ts` reskins them everywhere:

```ts
import MyBrandedModal from "@/components/ui/MyBrandedModal.vue"
app.use(modalPlugin, { Modal: MyBrandedModal }) // Modal is compile-checked against ModalProps
app.use(loadingPlugin, { img, Loading: MyLoading }) // ditto for the loading indicator
```

Everything else is swapped where it's used: consumer-owned scaffolded slices just change an import;
per-entity view components (Overview/Details/Form/Fiche) swap via the `EntityDescriptor` registry. Apps
that opted into `registerComponentsGlobally` pass the variant to the owning plugin instead —
`iconPlugin { Icon?, IconButton? }`, `loadingPlugin { Loading?, LoadingButton?, LoadingContainer? }`,
`pagingPlugin { Paging? }`, `debugPlugin { Debug? }` (each compile-checked against its props contract) —
so the global name resolves to your skin. Only `iconPlugin { Icon }` stays registration-only: library
components keep the library `Icon` (re-map glyphs via `icons`/`source`, restyle via `rg-icon`).

## L4 — Eject the reference skin

```
node node_modules/@regira/modules/_template/scaffold.mjs --ui list
node node_modules/@regira/modules/_template/scaffold.mjs --ui DefaultModal   [--dir src/components/ui]
```

Every imported built-in is ejectable — `--ui list` is the authority. The full set: `DefaultModal`,
`Paging` (incl. button/anchor), `Autocomplete`, `Feedback`, `ConfirmButton`, `FormButtonsRow`,
`FileDropZone`, `Tabs` (container + nav), `LoginForm`, `ChangePasswordForm`, `ResetPasswordForm`,
`InputSelectorInline`, `Anchor`, `DateInput`, `DescriptionInput`, `FormLabel`, `FormSection`,
`NullableCheckBox`, `NullableLabel`, `ResultSummary`, `LoadMore`, `Icon`, `IconButton`, `Loading` (incl.
container/button), `Debug`, `LangSelector`, `DetailsSummary`, `GMapButton`, `LoginModal`,
`ForgotPasswordModal`.

The copy lands in your app with its imports rewritten to public `@regira/modules/...` specifiers, so
behavior (composables, contract types) keeps flowing from the library across upgrades — only the markup
is yours. Edit it freely, then wire it per the printed note (modal: `modalPlugin { Modal }`; others:
import your copy instead of the library one).

## Replacement checklist (MUST)

Types prove a skin _accepts_ the contract; they cannot prove it _fires_ the emits or _renders_ the
slots. Every replacement/ejected skin MUST:

1. Declare the contract: `defineProps<XxxProps>` (+ `xxxDefaults`), `defineEmits<XxxEmits>`,
   `defineSlots<XxxSlots>`; match the reference's `defineExpose` surface (visible in the `.d.ts`).
2. Keep the `rg-*` root/part hooks and `is-*` state classes — they are contractual, so css written at
   L1 survives any reskin.
3. **Stay responsive** unless the user explicitly asks otherwise: Bootstrap grid (`col` + breakpoint
   variants), `d-none d-md-inline` on button labels, `d-none d-md-block` to drop columns on small
   screens, `$screen` for JS-side switches.
4. Render every slot and fire every emit of the contract, per component:
    - **Modal**: render the default slot when `isVisible`; focus the dialog when it opens, give focus back when it closes, and emit `close` on Esc
      and the header close; emit `cancel`/`submit` from the footer actions; hear Esc on `keydown` in the bubble
      phase, so an open `Autocomplete` panel inside the modal takes the key first; honor
      `showHeader`/`showFooter`/`size`/`fullWidth`/`type`/`labels`. Keep the dialog semantics the reference skin
      renders: `role="dialog"`, `aria-modal="true"` and a name (`aria-labelledby` on the title), Tab and Shift+Tab
      kept inside, and the page's scroll held while it is open — the ejected copy keeps all of it.
    - **Paging**: `v-model` (`update:modelValue`) + `change` with the new `IPagingInfo`; mark the
      active page; keep both anchor (`pagedRoute`) and button modes working.
    - **Autocomplete**: keyboard selection (up/down/enter/escape), debounced search, and the scoped default
      slot for items — all provided by `useAutocomplete`; keep them wired. The result panel also needs
      `:style="resultStyle"` **and** `ref="resultEl"`: the composable measures that element to decide
      whether the results open below the control or flip above it, and how tall they may get. Render the
      panel in `<Teleport to="body">`: `resultStyle` places it `position: fixed` against the viewport, which
      is what lets it escape a modal body's `overflow`. Keep the combobox wiring the reference skin renders,
      with the ids `useAutocomplete` hands out: `:aria-controls="listboxId"` on the input and
      `:id="listboxId"` on the `role="listbox"` list, `:id="optionId(i)"` on each `role="option"` result, and
      `aria-activedescendant` set to `optionId(selectedIndex)` while the panel is open. `moveSelection` finds
      the option by that id to scroll it into view. Wire Enter as `handleSelect(selectedItem, selectedIndex)`, a
      click as `handleSelect(item, i)` and Escape as `handleEscape`, and declare `confirmSelection` on a skin with
      hand-written props: undeclared, it falls through as an attribute and the arrow keys keep selecting.
    - **Feedback**: render the pending/success/error regions per `FeedbackStatus`; keep the close
      button emitting `close` and resetting.
    - **EntityOverview**: reload on mount; expose `reload`/`setPage`.
    - **Lean/entity forms**: guard against double submits (`saving`/feedback busy state).
5. Group form fields with `FormSection` (+ `FormLabel`, `input-group` icon prefixes) rather than flat
   field lists (SHOULD).

## See also

- [ui.signatures.md](ui.signatures.md) — every contract type, verbatim
- [ui.examples.md](ui.examples.md) — worked branded-modal / ejected-pager / theme examples
- entities [patterns](../../entities/ai/entities.patterns.md) — restyling the scaffolded slices,
  responsive overview layout, tabs for big forms
