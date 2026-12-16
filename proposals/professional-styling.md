# Proposal: a professional, responsive look for the entity components and modals

As of 2026-12-08. Sources: `Regira-Modules`, branch `wip` at `1d083e9` (6.7.0, unreleased): `src/vue/ui/{modal,autocomplete,theme,tabs,paging,input}`,
`src/core/ui/autocomplete-dom.ts`, `src/vue/entities/form/InputSelectorInline.vue`, `_template/entity-slice/**`,
`_template/app-shell/src/assets/theme.scss`, `scripts/build-entity-template.mjs`, `src/vue/ui/ai/ui.customize.md`,
`__tests__/template/input-selector.test.js`; and the companion proposal [bootstrap-6.md](bootstrap-6.md). The mockups were
static HTML on `bootstrap@5.3.9` and `bootstrap-icons@1.13.2`, rendered with Playwright at 1280, 820 and 390 px wide.

**Status: implemented for Vue (phases 1–3), with the recommended option taken for each decision. `theme.css` is
framework-free, so React apps use it through the class contract. Not built yet: phone list rows as card lines with a ⋮
menu, status pills, and picking several rows in one selector modal.**

## Recommendation

Adopt style **A · Clean**: neutral surfaces, a single accent colour, quiet borders, two-line rows and fields that read
as one control. Build it on Bootstrap 5.3 only through Bootstrap's CSS variables and the library's own `rg-*` hooks, so
the Bootstrap 6 port later changes the token mapping, not the design.

Ship it in three phases. Each phase is useful on its own, and only the last one changes behaviour.

| Phase | What | Reaches | Size | Release |
| --- | --- | --- | --- | --- |
| 1 | An opt-in stylesheet `@regira/modules/theme.css`, new `--rg-*` tokens, and restyling through hooks that already exist | Every app that adds one import line, its scaffolded and ejected copies included | 3–4 days | Minor |
| 2 | Markup changes in the scaffold (`entity-slice`) and the built-ins: one-field selectors, chips inside the field, two-line rows and suggestions, the selection in the modal footer, read-only as text | New slices; existing apps by re-scaffolding or porting the diff | 4–6 days | Minor |
| 3 | Behaviour: "Create '…'" and "Browse all" from the suggestion list, and optionally picking several items in one modal | As phase 2 | 3–5 days | Minor |

Do the Bootstrap 6 proposal's Phase 0 items 2–4 (deprecated utilities, stable `rg-*` hooks, the visual screenshot
harness) as part of Phase 1 here. They are prerequisites of both proposals, and the harness is how this restyle is
reviewed.

## What it looks like

Entity overview and form modal on desktop (1280), tablet (820, portrait) and phone (390):

![Style A: overview and form modal on desktop, tablet and phone](assets/professional-styling/overview-and-form-modal.png)

The selector family: InputSelector single (selected, empty, typing) and multiple, SelectorDropdown, read-only display,
and the SelectorModalButton / SelectorSearch modal:

![Style A: selectors and the selector modal on desktop, tablet and phone](assets/professional-styling/selectors.png)

The names, companies and accent colour in the mockups are placeholders. The accent is the app's `--rg-accent`. The
mockups use indigo `#4f46e5` only so that the accent is visible.

## Design principles

- **One surface model.** The page sits on a tinted background (`--bs-tertiary-bg`), and content sits on white surfaces
  (`--bs-body-bg`) with a 1 px border, a 0.75 rem radius and a faint shadow. Lists, forms and modals all use this model.
  Both colours come from Bootstrap variables, so `data-bs-theme="dark"` keeps working.
- **One accent.** Buttons, the focus ring, the active tab, the current page and selected rows all use `--rg-accent`.
  Status colour appears only in status pills (soft background, dark text, a dot) and in destructive actions.
- **Quiet chrome.** Icon actions are borderless and muted until hovered. The previous mix of outlined `secondary`, `info`
  and `danger` buttons on every row and field goes away.
- **Two-line items.** A row, a suggestion or a picker entry shows a small avatar, a title, and a muted detail line.
  The avatar is the entity's icon (`<Icon :name="config.key" />`, which the scaffold already uses) unless a slice
  supplies initials or a picture. Below the tablet width the detail line replaces the extra columns.
- **Fields read as one control.** A selector's actions (edit, clear, browse) sit inside the field's border, not beside
  it as separate buttons.
- **Touch first below 576 px.** Modals go full screen, actions become icon-only, toolbars stop wrapping, and touch
  targets are at least 44 px on a coarse pointer (`@media (pointer: coarse)`).
- **Accessibility does not regress.** Every icon-only button keeps its `aria-label`. Focus stays visible (the accent
  ring at 15 % opacity plus the accent border). Muted text (`#6b7280` on white, 4.8:1) and the accent on white
  (`#4f46e5`, 6.3:1) both meet WCAG AA. Status is never colour alone: the pill carries the word.

### Breakpoints

The Bootstrap 5 breakpoints are unchanged. The design names three bands:

| Band | Width | Bootstrap | Typical device |
| --- | --- | --- | --- |
| Phone | < 576 px | xs | 360–430 px phones |
| Tablet | 576–991 px | sm, md | 768–834 px tablets in portrait, small laptops in split view |
| Desktop | ≥ 992 px | lg and up | Laptops, monitors, tablets in landscape |

## Component by component

Each row says what changes and how: **CSS** (Phase 1, through hooks and tokens), **markup** (Phase 2) or **API**
(Phase 2 or 3).

### Overview (`Overview.vue`, `List.vue`, `ListItem.vue`, `Filter*.vue`, `Paging`, `ResultSummary`)

| Part | Today | Proposed | How |
| --- | --- | --- | --- |
| Page header | `h1.my-4` and a separate row for the "New" button | Title with a muted subtitle line; "New" (accent) on the right, icon-only on phones | Markup |
| Filter bar | `input-group` of clear, keywords, search (outline primary) and filter (outline/solid info) | One search field with a leading icon; the advanced filters behind a neutral "Filters" button with a count badge. On phones the extra selects move into the advanced panel | CSS for colours; markup for the badge and layout |
| List | Bootstrap `.row`s with `border-bottom`, a bold header row and an edit button at the start of each row | The same `.entity-list` row structure, drawn as a table: a muted small-caps header, 1 rem cell padding, a hover tint and row actions at the end. **No switch to `<table>`**: the row/column markup is what lets columns drop out per breakpoint | CSS (`.entity-list` already exists); markup moves the actions to the end |
| Phone | Columns hide and the remaining title is truncated | Each row becomes a card line: avatar, title, a detail line (`d-md-none`), the status pill and a ⋮ menu | Markup (the detail line and menu) |
| Paging | `pagination` coloured by `theme.scss` | Small, uses the accent; "Showing 1–8 of 142" on the left; fewer page links on phones | CSS (`.rg-paging` exists) |

### Modal (`DefaultModal`) and the form in it (`FormModalButton`, `Form.vue`)

| Part | Today | Proposed | How |
| --- | --- | --- | --- |
| Shell | Bootstrap modal, `py-2`/`py-1` header and footer, tinted header (`.rg-accent-bg`) | White header with a bottom border, 0.9 rem radius, a soft large shadow, a sticky footer | CSS on `.rg-modal`, `.rg-modal__header`, `__body`, `__footer` |
| Phone | A centred dialog with margins | Full screen below 576 px: no radius, the body scrolls, the footer stays at the bottom | CSS (`.rg-modal .modal-dialog` in a media query). No new prop |
| Tablet | `size="lg"` and `"xl"` are 500 px wide below 992 px, because Bootstrap's `modal-lg`/`modal-xl` widths only apply from `lg` up. `fullWidth` is already 90 vw from 576 px | `lg` and `xl` use `calc(100vw - 3rem)` between 576 and 991 px | CSS |
| Header close | An `IconButton` with `btn-outline-danger` | A muted, borderless close button; danger modals keep their red header | CSS for colour; markup keeps the slot |
| Typed modals | `bg-success` / `bg-warning` / `bg-danger text-white` headers | Unchanged in meaning; softer tints (`text-bg-*` at a low opacity) with a coloured icon | CSS |
| Form title | The entity's `$title` | Title plus a muted subtitle ("Person · #1041") and an avatar, through the existing `title` slot | Markup in `FormModalButton.vue` |
| Form buttons | `FormButtonsRow` at the top, in the sticky `.form-toolbar` | In a modal (`isPopup`), the toolbar renders after the fields as the sticky footer: Delete on the left, Cancel and Save on the right. Page forms keep the top toolbar | Markup in `Form.vue`, keyed on the existing `isPopup` prop |
| Tabs | `nav-pills` below `lg`, `nav-tabs` from `lg` (`$screen.isLarge`) | Underline tabs at every width; the nav scrolls sideways on phones instead of wrapping | CSS on `.rg-tab-nav` |

### InputSelector, single

Today `.input-selector.input-group` holds four parts side by side: a FormModalButton (`btn-outline-secondary`, entity
icon or "new"), the Autocomplete `form-control`, a clear button (`btn-outline-secondary`) and a SelectorModalButton
(`btn-outline-info`).

Proposed, as one field:

| State | Content, left to right |
| --- | --- |
| Empty | Leading icon · placeholder · ＋ (new; FormModalButton) · divider · 🔍 (browse; SelectorModalButton, in the accent colour) |
| Selected | Avatar · title · muted detail (hidden on phones) · ✎ (edit; FormModalButton) · × (clear) · divider · 🔍 |
| Typing | Search icon · the input · × · divider · 🔍, with the suggestion list attached below |
| Read-only | No field: the value as a link with an avatar, which opens the read-only FormModalButton |

How:

- **CSS (Phase 1):** border and radius on `.input-selector.input-group`; children drop their own borders; `:focus-within`
  draws the focus ring; the buttons become borderless muted icons; `order` moves the edit/new button to the right.
  Because this targets the scaffold's existing classes and not the button colour classes, it also restyles every slice
  an app has already scaffolded.
- **Markup (Phase 2):** the leading icon or avatar, the detail text, the divider, a neutral class instead of
  `btn-outline-info`, and read-only rendered as text.
- **Keep:** the `.input-selector.input-group` pair. `getAnchor()` in `src/core/ui/autocomplete-dom.ts` positions the
  suggestion list against `closest(".input-group")`, so the list keeps the field's full width. `input-selector.test.js`
  also selects on `.input-selector.input-group` and `.form-modal-button`.

### InputSelector, multiple, and InputSelectorInline

Today `.input-selector-multiple` is a `.row` of `col-auto` boxes (`p-1 border rounded-1`): each holds a FormModalButton,
the title and a remove button, and a single-mode InputSelector follows as the last column.
`InputSelectorInline` (owned collections) draws its chips as `form-control` boxes and marks removed persisted rows with
`.is-deleted`.

Proposed:

- One field holding pill-shaped chips, the "Add a …" input after the last chip, and ＋ / 🔍 at the end of the field.
  The chips wrap; on phones the input takes the full width.
- A chip: small avatar · title · ×. Clicking the title opens the chip's FormModalButton.
- `InputSelectorInline` chips use the same look. A removed persisted row (`.is-deleted`) shows a red, struck-through
  title with ↺ in place of ×. A row added in this session, not yet saved, has a dashed border. The undo behaviour
  already exists; only the look is new.
- Read-only: the chips without ×, and no field.

How: chip colours, radius and the `.is-deleted` look are CSS (Phase 1). Putting the chips and the input inside one
bordered field is markup (Phase 2): the chips leave their `.row`/`.col-auto` grid, and the nested single InputSelector
renders without its own border. Keep `.input-selector-multiple` and the remove button's `aria-label`, which the tests use.

### Suggestion list (`Autocomplete`, built-in and scaffold wrapper)

| Part | Today | Proposed | How |
| --- | --- | --- | --- |
| Panel | `.autocomplete-items.bg-white.border` on `<body>`, items as `list-group-item-action`; the highlighted item gets `bg-light` | Attached to the field: same width, accent border, square top corners, a soft shadow. The highlighted row gets the accent tint and a ↵ hint | CSS on `.autocomplete-items` and `[aria-selected="true"]`. Replace `bg-white`/`bg-light` with `bg-body`/`bg-body-tertiary` (Bootstrap 6 proposal, Phase 0) |
| Item | The display string with the match in bold | Avatar · title with the match in the accent colour · a muted detail line | Markup in the scaffold `selecting/Autocomplete.vue` (the default slot already exists) |
| Keyboard hint | None | "↑ ↓ to navigate · Enter to select · Esc to close", on desktop only | API: a new slot (below) |
| Footer | None | "＋ Create '<typed text>'" on the left, "Browse all (12) →" on the right | API: a new optional `footer` slot on the built-in `Autocomplete`, given `{ q, close }`. Backward compatible (Phase 3) |

### SelectorModalButton, SelectorSearch and SelectorList

| Part | Today | Proposed | How |
| --- | --- | --- | --- |
| Modal | `fullWidth` (90 vw from 576 px), default footer | Unchanged on desktop and tablet; full screen on phones | CSS (as for every modal) |
| Toolbar | `Filter` with `FilterInline`, then the current selection, then "New" (`btn-info`) | One row that does not wrap: search · status · Filters · "New customer" (outline accent; ＋ on phones) | Markup |
| Current selection | A `form-control bg-info` block above the list | A removable chip in the modal footer, beside Cancel and **Select**, through DefaultModal's existing `buttons` slot | Markup |
| Rows | `.row.border-bottom` with a select/selected `IconButton` and `.is-selected` | Two-line rows: a round tick on the left, avatar, title and detail, extra columns from 768 px, ✎ on the right. A selected row gets the accent tint and a 3 px accent bar on its left edge | CSS on `.is-selected` (exists); markup for the two lines and columns |
| Paging | `Paging` and `ResultSummary` | As on the overview | CSS |

### SelectorDropdown and the remaining controls

`SelectorDropdown` stays a native `form-select` for short lists, with the same height, radius and focus ring as the
other fields (CSS). `form-control`, `form-select`, `form-check` and `input-group` get the token height (2.5 rem, and
2.75 rem on a coarse pointer), the token radius, and medium-weight labels (CSS).

## Tokens

Phase 1 adds a few library tokens next to the existing ones in `src/vue/ui/theme/tokens.scss`. Each falls back to a
Bootstrap 5.3 variable, so an app that sets nothing gets a look that follows its Bootstrap theme, dark mode included.
The names are a proposal (see *Decisions needed*).

| Token | Default | Used by |
| --- | --- | --- |
| `--rg-accent` (exists) | `var(--bs-primary)` | Focus ring, active tab, selection, browse button, current page |
| `--rg-accent-bg` (exists) | `rgba(0, 0, 255, 0.1)`; proposed: the accent at 8 % | Hover and selected rows, the highlighted suggestion |
| `--rg-radius` | `var(--bs-border-radius)`; style A: `0.5rem` | Fields, buttons, chips with corners |
| `--rg-surface-radius` | `0.75rem` | List surfaces, cards, the modal (`+0.15rem`) |
| `--rg-surface-border` | `var(--bs-border-color)` | Surfaces, field borders, row separators |
| `--rg-surface-shadow` | `0 1px 2px rgba(16, 24, 40, 0.05)` | Surfaces |
| `--rg-overlay-shadow` | `0 20px 50px rgba(16, 24, 40, 0.25)` | Modals, the suggestion panel |
| `--rg-control-height` | `2.5rem`; `2.75rem` on a coarse pointer | Fields, selectors, icon buttons |

`ui.customize.md` already forbids apps from minting their own `rg-*` names. These would be library tokens, listed in
its L0 table.

## Where the CSS lives

`src/vue/ui/theme/layout.scss` states that `@regira/modules/style.css` holds structural rules only, and that visual
design belongs to the app's `theme.scss`. Style A is visual design, so it should not go into `style.css`.

| Option | For | Against |
| --- | --- | --- |
| **A. Opt-in `@regira/modules/theme.css`** (recommended) | One import line restyles an existing app, including the slices it scaffolded earlier, because the rules target existing hooks. Fixes ship in releases. The app's `theme.scss` still loads last and wins. `style.css` stays structural | A new `exports` subpath and a second CSS output in `vite.config.ts` |
| B. Only in the scaffold's `theme.scss` | No library change | Reaches new apps only; every app owns a copy, so a fix never propagates |
| C. In `style.css` | Nothing to opt into | Forces the look on every app at the next update, including apps styled around today's look: in practice a breaking change |

Import order with option A, in the scaffolded `main.ts`:

```ts
import "bootstrap/dist/css/bootstrap.min.css"
import "bootstrap-icons/font/bootstrap-icons.css"
import "@regira/modules/style.css"
import "@regira/modules/theme.css" // optional: the library's look
import "@/assets/theme.scss" // the app's own theme, always last
```

## Relation to the Bootstrap 6 proposal

- **Shared prerequisites.** Phase 0 there (no `btn-default`, no deprecated 5.3 utilities, stable `rg-*` hooks, the
  visual harness) is what Phase 1 here builds on. Doing them together avoids touching the same files twice.
- **Cheaper port.** Style A sets colours through `--rg-*` tokens that fall back to `--bs-*` variables, and selects on
  `rg-*` and scaffold classes, not on Bootstrap component classes. Under Bootstrap 6 the token fallbacks change
  (`--bs-primary` → `--bs-primary-base`, `--bs-border-radius` is gone) and the theme keeps working. The modal rules
  follow whichever modal design Bootstrap 6 Phase 1 picks.
- **Cascade.** The theme stylesheet uses no `!important`. Under Bootstrap 6's cascade layers, unlayered library CSS
  already beats Bootstrap's rules. Under Bootstrap 5 it wins by loading after `bootstrap.min.css`.

## Phased plan

**Phase 1: the theme stylesheet** (3–4 days; minor release)

1. Do Bootstrap 6 proposal Phase 0 items 2–4: deprecated utilities, missing `rg-*` hooks, and the Playwright visual
   harness at 390, 820 and 1280 px, in light and dark mode.
2. Add the tokens to `tokens.scss`, and `src/vue/ui/theme/clean/*.scss` built to `dist/theme.css`, exported as
   `./theme.css`.
3. Style the existing hooks: `.rg-modal*`, `.rg-tab-nav`, `.rg-paging`, `.entity-list`, `.autocomplete-items`,
   `.is-selected`, `.is-deleted`, `.input-selector`, `.input-selector-multiple`, `.input-selector-inline`,
   `.form-buttons`, `.form-toolbar`.
4. Add the `theme.css` import to the scaffold's `main.ts`, and slim down `theme.scss` to the app's accent and brand.
5. Docs: the L0 token table and an L1 hook list in `ui.customize.md`; the import line in `ui.instructions.md`,
   `src/vue/ui/README.md`, `entities.setup.md` and `entities.shell.template.md`; `CHANGELOG.md`; a minor version bump.

**Phase 2: scaffold and built-in markup** (4–6 days; minor release)

1. Edit the slice sources in `src/vue/entities/ai/entities.template.md` and `entities.examples.md`, then regenerate
   `_template/entity-slice/**` with `scripts/build-entity-template.mjs`. Hand edits to `_template/entity-slice` are
   overwritten.
2. Overview and list: actions at the end, the phone detail line and ⋮ menu, the header and subtitle.
3. Form: the modal subtitle through the `title` slot; the toolbar as the sticky footer when `isPopup`.
4. Selectors: the one-field single InputSelector, chips inside the multiple field, two-line suggestions, the selector
   modal's toolbar and footer selection, read-only as text.
5. Built-ins: `InputSelectorInline` chips; `bg-white` / `bg-light` in `Autocomplete`. Run `npm run build` so the
   `_template/ui` copies match (AGENTS.md §1).
6. Update the tests that pin markup (`__tests__/template/input-selector.test.js` and the rest of `__tests__/template`),
   keeping the hooks listed above. Run `npm run test:consumers`.
7. Docs: `entities.patterns.md`, `entities.card.md`, `src/vue/entities/docs/views.md` and the entities README where they
   show the markup, in final state; `CHANGELOG.md` with a short note for apps that want to port the scaffold diff by hand.

**Phase 3: behaviour** (3–5 days; minor release; each item needs a decision)

1. A `footer` slot on `Autocomplete` (`AutocompleteSlots`), reconciled with `ui.signatures.md` and the built `.d.ts`.
2. "Create '<typed text>'": opens FormModalButton with the typed text in the item's title field. The slice config has
   no title-field setting today, so this needs either a new config key or an `itemDefaults(q)` callback.
3. "Browse all": opens SelectorModalButton with `filterDefaults` set to `{ q }`, so the modal starts on the same search.
4. Optional: picking several items in one SelectorModalButton session for `multiple`. Today each pick goes through the
   nested single InputSelector, one item at a time. A multi-pick mode means checkboxes in SelectorList and an array in
   the modal's v-model: a contract change for SelectorSearch.

## Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Scaffolded slices are app-owned copies | Phase 2 markup reaches existing apps only through re-scaffolding or porting by hand | Phase 1 restyles those copies through their existing classes; the changelog describes the Phase 2 diff |
| Hidden layout regressions | Spacing and wrapping changes pass every unit test | The visual harness at three widths, in light and dark mode, from Phase 1 |
| Suggestion panel position | Changing the selector wrapper could re-anchor the panel to the input alone | Keep `.input-group` on the wrapper; extend `__tests__/core/autocomplete-placement.test.js` and the shared scenarios in `__tests__/contract/autocomplete.test.js` |
| Apps with a heavy `theme.scss` | Their overrides may fight the new stylesheet | `theme.css` is opt-in; the app's theme loads after it and wins |
| Dark mode | Hard-coded light colours clash | Tokens fall back to Bootstrap variables only; the harness covers `data-bs-theme="dark"` |
| Bootstrap 6 lands mid-way | Work on Bootstrap 5 markup is redone | Phases 1–2 only touch hooks, tokens and scaffold markup that the Bootstrap 6 port rewrites anyway; the token layer is the part that carries over |
| Repository size | The two mockup sheets in `proposals/assets/` add about 1 MB | Remove them once the harness produces real screenshots |

## Decisions needed

- [ ] Approve style A and Phase 1, with Bootstrap 6 proposal Phase 0 items 2–4 done alongside
- [ ] Where the CSS ships: an opt-in `@regira/modules/theme.css` (recommended), the scaffold's `theme.scss` only, or `style.css`
- [ ] The token names and the default accent for scaffolded apps (Bootstrap's `--bs-primary`, or a library default)
- [ ] Form buttons in a modal: a sticky footer (recommended), or the top toolbar as today
- [ ] Phase 3 "Create '…'": a title-field config key, or an `itemDefaults(q)` callback
- [ ] Phase 3 multi-pick in the selector modal: in scope, or later

## Sources

- This repository at `1d083e9`: the files listed at the top
- [bootstrap-6.md](bootstrap-6.md): the Bootstrap 6 migration proposal, its Phase 0 and its modal and autocomplete findings
- npm: the published `bootstrap@5.3.9` and `bootstrap-icons@1.13.2` tarballs, used by the mockups
- WCAG 2.2: contrast minimum (1.4.3) for the contrast figures, and target size (2.5.5, enhanced: 44 px) for the touch targets; the AA minimum (2.5.8) is 24 px
