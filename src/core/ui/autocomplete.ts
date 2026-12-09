import type { Box, BoxFactory } from "../box"
import { debounceToPromise } from "../../utilities/promise-utility"

// The framework-free half of an autocomplete (a combobox over a list of results): its state, the controlled
// selection, the search, the keyboard and the closing, and where its result panel goes. The element refs, the
// measuring, the per-frame follow of the anchor and the teleport stay with each framework layer, which reads the DOM
// through ./autocomplete-dom.

type IDefaultKey = number | string

/** the events an autocomplete sends */
export type AutocompleteEvent<T = any, TKey = IDefaultKey | T> =
    ["update:modelValue", T | undefined] | ["update:idValue", TKey | undefined] | ["select", T | undefined] | ["qInput", string]

/** what an autocomplete reads from its owner; each is read when it is needed, unless it says otherwise */
export type AutocompleteOptions<T = any, TKey = IDefaultKey | T> = {
    /** the selection, as the owner holds it */
    modelValue?: T
    /** the items a search without `search` filters on "starts with"; also the results shown before the first search (read once) */
    data?: Array<T>
    maxResults?: number
    /** read once */
    debounceTime?: number
    autoSelect?: boolean
    confirmSelection?: boolean
    /** read once; `data` is searched without it */
    search?(term?: string): Promise<Array<T>>
    /** read once; the item itself without it */
    idSelector?(item?: T): TKey | undefined
    /** read once; `toString()` without it */
    displayItemFormatter?(item?: T): string
}

export type AutocompleteInput<T = any, TKey = IDefaultKey | T> = {
    box: BoxFactory
    props(): AutocompleteOptions<T, TKey>
    emit(...event: AutocompleteEvent<T, TKey>): void
    /** brings the result at `index` into view, once the arrow keys reached it */
    scrollToOption?(index: number): void
    /**
     * runs as the panel opens, before `isOpen` turns true: `hasItems` is false while a search is in flight, when a
     * framework layer keeps the previous measurement of the panel rather than measuring the loading row
     */
    beforeOpen?(hasItems: boolean): void
    /** the results listbox's id; one from the shared sequence ({@link nextListboxId}) without it */
    listboxId?: string
    /** how many actions the panel's footer holds now; ↓ past the last result moves into them. None without it */
    footerSize?(): number
    /**
     * moves the focus to the footer action at `index`, or back to the input at `-1` — there only while the focus is
     * still in the panel, so a click elsewhere keeps where it went. Called before the panel closes
     */
    focusFooter?(index: number): void
}

/** what a key pressed on a footer action gives the handler */
export type FooterKey = { key: string; preventDefault(): void; stopPropagation(): void }

export type Autocomplete<T = any, TKey = IDefaultKey | T> = {
    q: Box<string>
    items: Box<Array<T> | undefined>
    selectedIndex: Box<number>
    isOpen: Box<boolean>
    isFocus: Box<boolean>
    isLoading: Box<boolean>
    /** the footer action that has the focus, `-1` while the input has it */
    footerIndex: Box<number>
    /** id for the results `listbox` — the input's `aria-controls` */
    listboxId: string
    /** id for the result at `index` — the input's `aria-activedescendant` while that result is highlighted */
    optionId(index: number): string
    /** the owner's `modelValue` */
    selectedItem(): T | undefined
    /** emits `update:modelValue`, `update:idValue` and `select`, only when `value` differs from the owner's `modelValue` */
    setSelectedItem(value: T | undefined): void
    selectedId(): TKey | undefined
    idSelector(item?: T): TKey | undefined
    displayItemFormatter(item?: T): string
    handleInput(): void
    handleChange(): void
    handleSelect(item: T, index: number): void
    /** opens the panel and searches; only the newest search fills `items` and clears `isLoading` */
    handleSearch(term?: string): Promise<void>
    /** closes an open panel and clears text that selected nothing; an Escape on a closed panel is left alone */
    handleEscape(e: { stopPropagation(): void; preventDefault(): void }): void
    openResults(): void
    /** closes the panel; a search still in flight fills nothing */
    closeResults(): void
    /** closes the panel after 250 ms, selecting an exact match (or the first result with `autoSelect`) first */
    closeGently(): void
    /** the arrow keys on the input: `1` down, `-1` up. ↓ past the last result, or with none, moves into the footer's actions */
    moveSelection(step: number): void
    /**
     * a key on a footer action: → and ↓ move to the next action, ← to the previous, Home and End to the first and last,
     * ↑ back to the input; Escape closes the panel as it does on the input, Tab and Shift+Tab close it with the focus
     * back on the input. Enter and Space are left to the action itself
     */
    handleFooterKeydown(e: FooterKey): void
    checkMatch(allowAutoSelect?: boolean): void
    setSelection(item?: T, index?: number): void
    clearSelection(): void
    reset(): void
    /** the initial text: the selection's */
    mount(): void
    /** emits `qInput` when `q` changed since the last call: a framework layer calls it when it sees `q` change */
    syncQ(): void
    /** follows the owner's `modelValue` when it changed since the last call: a framework layer calls it when it sees it change */
    syncModelValue(): void
    /** clears the pending close and closes the panel, dropping the search in flight */
    dispose(): void
}

/** how long a click outside waits before it closes the panel, so a click on a result lands first */
export const CLOSE_DELAY = 250

// Numbers every autocomplete on the page, whatever skin and whichever layer builds it: the library's Autocomplete and
// an ejected copy both reach this module, so their listbox ids cannot collide. (Vue's useId() numbers per app, and two
// apps on one page would share its ids.)
let instanceCount = 0
/** the next listbox id of the page-wide sequence: `rg-autocomplete-1`, `rg-autocomplete-2`, … */
export const nextListboxId = (): string => `rg-autocomplete-${++instanceCount}`

export function createAutocomplete<T = any, TKey = IDefaultKey | T>({
    box,
    props,
    emit,
    scrollToOption,
    beforeOpen,
    listboxId = nextListboxId(),
    footerSize,
    focusFooter,
}: AutocompleteInput<T, TKey>): Autocomplete<T, TKey> {
    const initial = props()
    const q = box("")
    const selectedIndex = box(-1)
    const items = box(initial.data) as Box<Array<T> | undefined>
    const isOpen = box(false)
    const isFocus = box(false)
    const isLoading = box(false)
    const footerIndex = box(-1)
    // the combobox → listbox wiring: a panel teleported elsewhere is tied to its input by these ids
    const optionId = (index: number): string => `${listboxId}-${index}`

    const idSelector = initial.idSelector || ((item?: T): TKey | undefined => item as TKey)
    const displayItemFormatter = initial.displayItemFormatter || ((item?: T) => (item ?? "").toString())

    const selectedItem = (): T | undefined => props().modelValue
    function setSelectedItem(value: T | undefined): void {
        if (props().modelValue !== value) {
            emit("update:modelValue", value)
            emit("update:idValue", idSelector(value))
            emit("select", value)
        }
    }

    async function dataItemsSearch(term = "") {
        return props().data?.filter((x) => displayItemFormatter(x).toLowerCase().startsWith(term.toLowerCase()))
    }
    function throwError<TReturn>(err: Error): TReturn {
        throw err
    }
    const search = initial.search || (initial.data && dataItemsSearch) || throwError<() => void>(new Error("prop search or data is required"))
    // collapses the calls inside its wait into one search; it does not order the answers of searches that overlap
    const debouncedSearch = debounceToPromise(search as (...args: unknown[]) => Promise<T[] | undefined>, initial.debounceTime) as unknown as (
        term: string
    ) => Promise<Array<T>>

    // Only the newest search may write — the entity overview's "newest wins" counter. Two searches are in flight
    // whenever a second one starts after the debounce dispatched the first, and their answers can arrive in either
    // order: the older one's results would replace the newer's, and its `isLoading = false` clear the spinner the
    // newer one still owns. Closing the panel (Escape, a selection, a click outside, a reset) claims the counter too, so
    // a search answering after it fills nothing, and the closed panel shows no spinner. Disposing closes the panel: a
    // React <Activity> that hides the control runs it and keeps the state, which shows again closed, not loading.
    let latestSearchId = 0
    function claimSearch(): () => boolean {
        const searchId = ++latestSearchId
        return () => searchId === latestSearchId
    }
    function dropSearches(): void {
        claimSearch()
        isLoading.value = false
    }

    async function handleSearch(term = q.value): Promise<void> {
        const isLatest = claimSearch()
        openResults()
        isLoading.value = true
        items.value = undefined
        try {
            const searchResult = await debouncedSearch(term)
            if (!isLatest()) {
                return
            }
            const pageSize = props().maxResults || searchResult.length
            items.value = searchResult.slice(0, pageSize)
            selectedIndex.value = (items.value as Array<T>)?.findIndex((x) => idSelector(x) == idSelector(selectedItem()))
        } finally {
            // a superseded search leaves the spinner to the one that replaced it
            if (isLatest()) isLoading.value = false
        }
    }
    function findMatch(): T | undefined {
        const matches = (items.value ?? []).filter((item) => (displayItemFormatter(item)?.toString() || "").toLowerCase() === q.value?.toLowerCase())
        return matches.length == 1 ? matches[0] : undefined
    }
    function checkMatch(allowAutoSelect: boolean = false): void {
        // check (and set selection automatically) if the input value corresponds with a value in the results
        if (selectedItem() == null && items.value) {
            const match = findMatch()
            if (match != null) {
                setSelection(match)
            } else if (allowAutoSelect && props().autoSelect) {
                setSelection(items.value[0])
            }
        }
    }
    function handleInput(): void {
        clearSelection()
        handleSearch()
    }
    function handleChange(): void {
        // checkMatch() // disabled since it is called on blur and would interfere with clicking on results
        // emit select triggered automatically in setSelectedItem
    }
    function handleSelect(item: T, index: number): void {
        const confirming = props().confirmSelection
        const selected = confirming ? confirmedItem(item, index) : item
        // nothing to select yet: results on their way can still show, and a second Enter takes them
        if (confirming && selected == null) {
            return
        }
        closeResults()
        setSelection(selected, selected ? index : -1)
    }
    function confirmedItem(item: T, index: number): T | undefined {
        // a highlight left behind on a closed panel is nobody's choice
        if (!isOpen.value) {
            return selectedItem()
        }
        // a click, or a skin's Enter that passes the highlighted row: `index` need not point into `items` there
        if (item !== selectedItem()) {
            return item
        }
        // Enter arrives with the current selection and the index the arrow keys highlighted
        return items.value?.[index] ?? item ?? (q.value ? findMatch() : undefined)
    }
    function setSelection(item?: T, index?: number): void {
        if (item == null && index == null) {
            clearSelection()
            if (!q.value) {
                closeResults()
            }
            return
        }
        if (item && (index == null || index < 0)) {
            index = (items.value || []).indexOf(item)
        } else if (!item && index! >= 0) {
            item = (items.value as Array<T>)[index!]
        }
        if (item != null) {
            selectedIndex.value = index!
            setSelectedItem(item)
            // the owner's selection after the emit, not `item`: an owner that keeps no selection (or clears it in its
            // handler) gets an empty input, and one that keeps it gets that item's text once its value arrives
            q.value = displayItemFormatter(selectedItem())
        }
    }
    function moveSelection(step: number): void {
        if (!isOpen.value && (props().confirmSelection || selectedItem() == null)) {
            // nothing to move through on a closed panel: the key would pick a row nobody can see
            handleSearch()
            return
        }
        const results = items.value ?? []
        const newSelectedIndex = selectedIndex.value + step
        // past the last result (or with none, a search in flight included), the footer's actions come next: the panel
        // is on <body>, out of Tab's reach, so the arrow keys are how a keyboard gets there
        if (step > 0 && isOpen.value && newSelectedIndex >= results.length && (footerSize?.() ?? 0) > 0) {
            moveFooterFocus(0)
            return
        }
        if (newSelectedIndex >= 0 && newSelectedIndex < results.length) {
            if (props().confirmSelection) {
                selectedIndex.value = newSelectedIndex
            } else {
                setSelection(results[newSelectedIndex], newSelectedIndex)
            }
            scrollToOption?.(newSelectedIndex)
        }
    }
    function moveFooterFocus(index: number): void {
        footerIndex.value = index
        focusFooter?.(index)
    }
    function handleFooterKeydown(e: FooterKey): void {
        const last = (footerSize?.() ?? 0) - 1
        const at = footerIndex.value
        switch (e.key) {
            case "ArrowDown":
            case "ArrowRight":
                moveFooterFocus(Math.max(0, Math.min(at + 1, last)))
                break
            case "ArrowLeft":
                moveFooterFocus(Math.max(0, at - 1))
                break
            case "Home":
                moveFooterFocus(0)
                break
            case "End":
                moveFooterFocus(Math.max(0, last))
                break
            case "ArrowUp":
                // back on the input, with the result the arrow keys left highlighted
                moveFooterFocus(-1)
                break
            case "Escape":
                handleEscape(e)
                return
            case "Tab":
                // the panel is on <body>: Tab from here would leave the control (and a modal around it) behind
                closeResults()
                break
            default:
                return
        }
        e.preventDefault()
    }
    function clearSelection(): void {
        selectedIndex.value = -1
        setSelectedItem(undefined)
    }
    function reset(): void {
        q.value = ""
        clearSelection()
        closeResults()
    }
    function openResults(): void {
        beforeOpen?.(!!items.value)
        isOpen.value = true
    }
    function closeResults(): void {
        dropSearches()
        // a footer action that had the focus hands it back to the input while the panel is still open, so a focus
        // handler that searches on a closed panel does not open it again
        if (footerIndex.value >= 0) {
            moveFooterFocus(-1)
        }
        isOpen.value = false
    }
    let closing: ReturnType<typeof setTimeout> | undefined
    function handleEscape(e: { stopPropagation(): void; preventDefault(): void }): void {
        if (!isOpen.value) {
            return
        }
        // the panel takes this Escape: a modal around the control keeps its own for the next one, and a native
        // <dialog> closes on the default action rather than on the event
        e.stopPropagation()
        e.preventDefault()
        clearTimeout(closing) // a dismissed panel selects nothing and leaves what is typed next alone
        if (selectedItem() == null) {
            q.value = ""
        }
        closeResults()
    }
    function closeGently(): void {
        if (!isOpen.value) {
            return
        }
        clearTimeout(closing)
        closing = setTimeout(() => {
            // clear visible input if no selection was made
            checkMatch(true)
            if (selectedItem() == null) {
                q.value = ""
            }
            closeResults()
        }, CLOSE_DELAY)
    }

    let lastQ = q.value
    function syncQ(): void {
        if (q.value !== lastQ) {
            lastQ = q.value
            emit("qInput", q.value || "")
        }
    }
    let lastModelValue = selectedItem()
    function syncModelValue(): void {
        const newVal = selectedItem()
        const oldVal = lastModelValue
        if (Object.is(newVal, oldVal)) {
            return
        }
        lastModelValue = newVal
        if (newVal) {
            q.value = displayItemFormatter(newVal)
        }
    }

    return {
        q,
        items,
        selectedIndex,
        isOpen,
        isFocus,
        isLoading,
        footerIndex,
        listboxId,
        optionId,
        selectedItem,
        setSelectedItem,
        selectedId: () => idSelector(selectedItem()),
        idSelector,
        displayItemFormatter,
        handleInput,
        handleChange,
        handleSelect,
        handleSearch,
        handleEscape,
        openResults,
        closeResults,
        closeGently,
        moveSelection,
        handleFooterKeydown,
        checkMatch,
        setSelection,
        clearSelection,
        reset,
        mount: () => void (q.value = displayItemFormatter(selectedItem())),
        syncQ,
        syncModelValue,
        dispose: () => {
            clearTimeout(closing)
            closeResults()
        },
    }
}

// Breathing room kept between the result panel and the viewport edge it opens towards.
export const VIEWPORT_GUTTER = 8
// The tallest the panel renders, before the room around it limits it further.
export const RESULT_MAX_HEIGHT = "var(--rg-dropdown-max-height, 13rem)"

/** a box in viewport coordinates, as `getBoundingClientRect()` gives it */
export type AnchorRect = { top: number; bottom: number; left: number; right: number; width: number }
/** where the result panel goes: an inline style, `position: fixed` against the viewport */
export type ResultStyle = {
    position: "fixed"
    visibility: "visible" | "hidden"
    top: string
    bottom: string
    left: string
    right: string
    minWidth: string
    width: "max-content"
    maxWidth: string
    maxHeight: string | undefined
}
export type ResultPlacementInput = {
    /** the anchor's viewport box: the control's `.rg-anchor` or `.input-group`, else the input; none before the input renders */
    anchorRect?: AnchorRect
    /** the viewport without its scrollbars; zero with no window to measure, which turns the edge guards off */
    viewport: { width: number; height: number }
    /** the height the panel wants, whatever the room around it leaves it */
    resultHeight: number
    isOpen: boolean
    /** whether any part of the anchor is still shown by the scroll containers around it */
    anchorVisible: boolean
}

/**
 * Where the result panel goes, from numbers alone. The panel is `position: fixed`, so no ancestor with
 * `overflow: hidden/auto` — a scrollable modal body, a card, a list — can clip it; it is placed from the anchor's
 * viewport box, sized to its results and never narrower than the anchor, and kept inside the viewport.
 */
export function resultPlacement({
    anchorRect: rect,
    viewport: { width: viewport, height: viewportHeight },
    resultHeight,
    isOpen,
    anchorVisible,
}: ResultPlacementInput): ResultStyle {
    // size to the results, never narrower than the control they belong to — a fixed input width made every item wrap
    // onto two lines
    const floor = rect ? Math.round(rect.width) : 0
    // Right-edge guard. `width: max-content` grows rightwards from `left`, so a control sitting near the right edge of
    // a narrow viewport would push the panel past it. Two steps: cap the width to the room actually left on the side
    // the panel opens to, and — only when even `floor` cannot fit to the right — flip to right-alignment so it grows
    // leftwards from the control's right edge instead. minWidth beats maxWidth in CSS, so the floor above survives both.
    const roomRight = rect ? viewport - rect.left - VIEWPORT_GUTTER : 0
    const roomLeft = rect ? rect.right - VIEWPORT_GUTTER : 0
    const alignRight = viewport > 0 && roomRight < floor && roomLeft > roomRight
    const room = viewport > 0 ? Math.max(0, Math.round(alignRight ? roomLeft : roomRight)) : 0
    // Bottom-edge guard, the vertical twin of the one above. The panel opens downwards, so a control near the bottom of
    // the viewport — the everyday case for a form inside a modal — drops its results off screen. Two steps again: flip
    // the panel above the control when the results do not fit below it and there is more room up there, and cap its
    // height to the room on the side it opens to, so a list that still does not fit scrolls inside the viewport instead
    // of running past its edge.
    const roomBelow = rect ? viewportHeight - rect.bottom - VIEWPORT_GUTTER : 0
    const roomAbove = rect ? rect.top - VIEWPORT_GUTTER : 0
    const fitsBelow = resultHeight <= roomBelow
    const flipUp = viewportHeight > 0 && !fitsBelow && roomAbove > roomBelow
    const roomVertical = viewportHeight > 0 ? Math.max(0, Math.round(flipUp ? roomAbove : roomBelow)) : 0
    return {
        // set inline too, so a skin whose stylesheet still says `absolute` places the panel correctly
        position: "fixed",
        // hidden while the anchor is scrolled out of view inside one of its scroll containers — a fixed panel would
        // otherwise float over whatever now covers that spot (a modal's header or footer)
        visibility: isOpen && anchorVisible ? "visible" : "hidden",
        top: flipUp ? "auto" : `${Math.round(rect?.bottom || 0)}px`,
        bottom: flipUp ? `${Math.round(viewportHeight - (rect?.top || 0))}px` : "auto",
        left: alignRight ? "auto" : `${Math.round(rect?.left || 0)}px`,
        right: alignRight ? `${Math.round(viewport - (rect?.right || 0))}px` : "auto",
        minWidth: `${floor}px`,
        width: "max-content",
        maxWidth: room > 0 ? `min(90vw, 32rem, ${room}px)` : "min(90vw, 32rem)",
        maxHeight: roomVertical > 0 ? `min(${RESULT_MAX_HEIGHT}, ${roomVertical}px)` : undefined,
    }
}
