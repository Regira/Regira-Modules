import { ref, computed, watch, nextTick, onMounted, onUnmounted, type Ref, type StyleValue } from "vue"
import type { BoxFactory } from "../../../core/box"
import { createAutocomplete, type AutocompleteEvent } from "../../../core/ui/autocomplete"
import { focusFooterAction, followAnchor, footerActions, measureResult, placeResult } from "../../../core/ui/autocomplete-dom"

type IDefaultKey = number | string
type IOffset = { top: number; left: number }
type IResultStyle = StyleValue & {
    position: string
    visibility: string
    top?: string
    bottom?: string
    left?: string
    right?: string
    transform?: string
    width?: string
    minWidth?: string
    maxWidth?: string
    maxHeight?: string
}

export interface AutocompleteEmits<T = any, TKey = IDefaultKey | T> {
    (e: "update:modelValue", args: T | undefined): void
    (e: "update:idValue", args: TKey | undefined): void
    (e: "select", args: T | undefined): void
    (e: "qInput", args: string): void
}
export interface AutocompleteProps<T = any, TKey = IDefaultKey | T> {
    idValue?: TKey
    modelValue?: T
    data?: Array<T>
    maxResults?: number
    debounceTime?: number
    enableDblClick?: boolean
    autoSelect?: boolean
    allowFreeInput?: boolean
    /**
     * the arrow keys only highlight a result, and Enter or a click selects it — for a selection that acts at once (adds a
     * row, runs a search): without it each arrow key selects and fires `select`. Once the results are in, a result's exact text, typed, is selected by Enter or by a click outside the
     * control, not by Tab. Enter with nothing to select leaves the panel open.
     */
    confirmSelection?: boolean

    resultClass?: string
    itemsClass?: string
    itemClass?: string

    search?(term?: string): Promise<Array<T>>
    idSelector?(item?: T): TKey | undefined
    /** converts an item to its display string (input value + default result rendering) */
    displayItemFormatter?(item?: T): string
}
export type AutocompleteSlots<T = any> = {
    /**
     * result-item rendering seam; the fallback renders the display string with the matched term in bold. `parts` is that
     * display string split around the first case-insensitive match of `q`, for a custom rendering that keeps the highlight
     */
    default?(props: { item: T; q: string; parts: Array<{ text: string; match: boolean }> }): any
    /**
     * a row under the results, kept in view at the panel's foot: actions on the typed text, such as creating a row from it
     * or browsing every match. `close` closes the panel
     */
    footer?(props: { q: string; items: Array<T> | undefined; close: () => void }): any
}
export const autocompleteDefaults = {
    data: () => [],
    maxResults: 10,
    debounceTime: 250,
    autoSelect: false,
}
export type AutocompleteOut<T = any, TKey = IDefaultKey | T> = {
    q: Ref<string>
    selectedItem: Ref<T | undefined>
    selectedIndex: Ref<number>
    selectedId: Ref<TKey | undefined>
    items: Ref<Array<T> | undefined>
    isOpen: Ref<boolean>
    isFocus: Ref<boolean>
    isLoading: Ref<boolean>
    /** the footer action that has the focus, `-1` while the input has it */
    footerIndex: Ref<number>
    inputEl: Ref<(HTMLElement & { value: string }) | undefined>
    /** the result panel; bind it (`ref="resultEl"`) so the placement can measure the panel it positions */
    resultEl: Ref<HTMLElement | undefined>
    /** @deprecated always `{ top: 0, left: 0 }` — `resultStyle` places the panel. Removed in the next major version. */
    resultOffset: Ref<IOffset>
    resultStyle: Ref<IResultStyle>
    /** id for the results `listbox`, unique on the page — the input's `aria-controls` */
    listboxId: string
    /** id for the result at `index` — the input's `aria-activedescendant` while that result is highlighted */
    optionId(index: number): string
    displayItemFormatter(item?: T): string
    handleInput(): void
    handleChange(): void
    handleSelect(item: T, index: number): void
    /** bind to `@keydown.esc`: closes an open panel and clears text that selected nothing */
    handleEscape(e: KeyboardEvent): void
    /** opens the panel and searches; only the newest search fills `items` and clears `isLoading` */
    handleSearch(term?: string): void
    openResults(): void
    /** closes the panel; a search still in flight fills nothing */
    closeResults(): void
    closeGently(e?: PointerEvent): void
    /** bind to `@keydown.down` / `@keydown.up`: `1` down, `-1` up; ↓ past the last result moves into the footer's actions */
    moveSelection(step: number): void
    /**
     * bind to `@keydown` on the `.rg-autocomplete__footer` inside `resultEl`: the arrow keys, Home and End move between
     * its actions and ↑ goes back to the input; Escape closes the panel, Tab closes it with the focus back on the input
     */
    handleFooterKeydown(e: KeyboardEvent): void
    checkMatch(): void
    clearSelection(): void
    reset(): void
}

export function useAutocomplete<T = any, TKey = IDefaultKey | T>(
    props: AutocompleteProps<T, TKey>,
    { emit }: { emit: AutocompleteEmits<T, TKey> }
): AutocompleteOut<T, TKey> {
    const inputEl = ref<(HTMLElement & { value: string }) | undefined>()
    const resultEl = ref<HTMLElement | undefined>()
    // the height the panel wants, whatever the room around it leaves it: see measureResult
    const resultHeight = ref(0)
    const resultOffset = ref<IOffset>({ top: 0, left: 0 })
    // getBoundingClientRect()/clientWidth are plain reads, not reactive sources — bumping `layoutTick` is what
    // re-runs the placement when the anchor moved or a new result list painted (see followAnchor below)
    const layoutTick = ref(0)
    const updateMeasurements = () => {
        layoutTick.value++
        resultHeight.value = measureResult(resultEl.value)
    }

    // the logic and its state live in the core; plain refs as its boxes, so every one is what ref() made before
    const ac = createAutocomplete<T, TKey>({
        box: ref as unknown as BoxFactory,
        props: () => props,
        emit: (...event: AutocompleteEvent<T, TKey>) => (emit as (...args: unknown[]) => void)(...event),
        scrollToOption: (index) => document.getElementById(ac.optionId(index))?.scrollIntoView?.({ block: "nearest" }),
        // a search in flight keeps the previous measurement: measuring the loading row instead would bounce the
        // panel between above and below on every keystroke
        beforeOpen: (hasItems) => (hasItems ? updateMeasurements() : layoutTick.value++),
        footerSize: () => footerActions(resultEl.value).length,
        focusFooter: (index) => focusFooterAction(inputEl.value, resultEl.value, index),
    })
    const q = ac.q as Ref<string>
    const items = ac.items as Ref<Array<T> | undefined>
    const isOpen = ac.isOpen as Ref<boolean>

    const selectedItem = computed({ get: () => props.modelValue, set: ac.setSelectedItem })
    const selectedId = computed<TKey | undefined>(() => ac.idSelector(selectedItem.value))
    // The panel is `position: fixed` (Autocomplete also teleports it to <body>), placed from the anchor's viewport
    // box; the anchor is the nearest `.rg-anchor` (a multi-value field: its chips and the add-field), else the
    // `.input-group` when there is one (InputSelector's input and its buttons), so the panel aligns and sizes to the
    // control rather than to the bare input, the narrowest part of it.
    const resultStyle = computed<IResultStyle>(() => {
        void layoutTick.value
        return placeResult(inputEl.value, { resultHeight: resultHeight.value, isOpen: isOpen.value })
    })

    // While the panel is open it checks the anchor's box once per frame and re-places itself only when that box (or
    // the viewport) actually moved. A closed panel costs nothing; openResults() measures it afresh.
    let stopFollowing: (() => void) | undefined
    watch(isOpen, (open) => {
        stopFollowing?.()
        stopFollowing = open
            ? followAnchor(
                  () => inputEl.value,
                  () => layoutTick.value++,
                  () => isOpen.value
              )
            : undefined
    })

    onMounted(() => {
        ac.mount()
        updateMeasurements()
    })
    onUnmounted(() => {
        stopFollowing?.()
        ac.dispose()
    })
    watch(selectedItem, () => ac.syncModelValue())
    watch(
        items,
        () => {
            // re-anchoring too: the form may have shifted since the panel opened — a message above it, a
            // section that expanded — without a scroll or resize to report it
            // nextTick: v-show hides the loading row in this same post-render queue, so it still counts here
            if (items.value) {
                nextTick(updateMeasurements)
            }
        },
        { flush: "post" }
    )
    watch(q, ac.syncQ)

    return {
        q,
        selectedItem,
        selectedIndex: ac.selectedIndex as Ref<number>,
        selectedId,
        items,
        isOpen,
        isFocus: ac.isFocus as Ref<boolean>,
        isLoading: ac.isLoading as Ref<boolean>,
        footerIndex: ac.footerIndex as Ref<number>,
        inputEl,
        resultEl,
        resultOffset,
        resultStyle,
        listboxId: ac.listboxId,
        optionId: ac.optionId,
        displayItemFormatter: ac.displayItemFormatter,
        handleInput: ac.handleInput,
        handleChange: ac.handleChange,
        handleSelect: ac.handleSelect,
        handleSearch: ac.handleSearch,
        openResults: ac.openResults,
        closeResults: ac.closeResults,
        closeGently: ac.closeGently,
        handleEscape: ac.handleEscape,
        moveSelection: ac.moveSelection,
        handleFooterKeydown: ac.handleFooterKeydown,
        checkMatch: ac.checkMatch,
        clearSelection: ac.clearSelection,
        reset: ac.reset,
    }
}
