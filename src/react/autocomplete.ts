import { useEffect, useId, useLayoutEffect, useMemo, useState } from "react"
import type { Box } from "../core/box"
import { createAutocomplete, type Autocomplete, type AutocompleteEvent, type AutocompleteOptions, type ResultStyle } from "../core/ui/autocomplete"
import { focusFooterAction, followAnchor, footerActions, measureResult, placeResult } from "../core/ui/autocomplete-dom"
import { useController, useLatest } from "./box"

type IDefaultKey = number | string

export type AutocompleteIn<T = any, TKey = IDefaultKey | T> = {
    /** the selection, as the owner holds it: what `onChange` handed it arrives here on the owner's next render */
    value?: T
    /** the items a search without `search` filters on "starts with"; also the results shown before the first search. `[]` when left out */
    data?: Array<T>
    /** 10 when left out */
    maxResults?: number
    /** in ms; 250 when left out. Read on the first render */
    debounceTime?: number
    /** a click outside with no exact match selects the first result */
    autoSelect?: boolean
    /**
     * the arrow keys only highlight a result, and Enter or a click selects it — for a selection that acts at once (adds a
     * row, runs a search): without it each arrow key selects and fires `onSelect`. Once the results are in, a result's exact text, typed, is selected by Enter or by a click outside the
     * control. Enter with nothing to select leaves the panel open.
     */
    confirmSelection?: boolean
    /** the results for a term; `data` is searched without it. Read on the first render */
    search?(term?: string): Promise<Array<T>>
    /** an item's key, for `onIdChange`; the item itself when left out. Read on the first render */
    idSelector?(item?: T): TKey | undefined
    /** an item's text, for the input and the default rendering of a result; `toString()` when left out. Read on the first render */
    displayItemFormatter?(item?: T): string
}
export type AutocompleteCallbacks<T = any, TKey = IDefaultKey | T> = {
    /** the new selection: the owner's next `value` (Vue's `update:modelValue`) */
    onChange?(item: T | undefined): void
    /** the new selection's key (Vue's `update:idValue`) */
    onIdChange?(id: TKey | undefined): void
    /** after `onChange` and `onIdChange`, for a selection that acts rather than binds (Vue's `select`) */
    onSelect?(item: T | undefined): void
    /** the input's text, after each render that changed it (Vue's `qInput`) */
    onQInput?(q: string): void
}
export type AutocompleteOut<T = any, TKey = IDefaultKey | T> = {
    /** the input's text */
    q: string
    /** this render's results; `undefined` while a search is in flight */
    items: Array<T> | undefined
    /** the highlighted result, `-1` for none */
    selectedIndex: number
    isOpen: boolean
    isFocus: boolean
    isLoading: boolean
    /** the footer action that has the focus, `-1` while the input has it */
    footerIndex: number
    /** this render's `value` */
    selectedItem: T | undefined
    selectedId: TKey | undefined
    /** the result panel's inline style: `position: fixed` against the viewport, kept beside its control and inside the viewport */
    resultStyle: ResultStyle
    /** id for the results `listbox` — the input's `aria-controls` */
    listboxId: string
    /** id for the result at `index` — the input's `aria-activedescendant` while that result is highlighted */
    optionId(index: number): string
    /** the input's ref: the panel is placed against it, or against the `.rg-anchor` or `.input-group` it sits in */
    inputRef(el: HTMLElement | null): void
    /** the result panel's ref: it is measured, so that it opens on the side with room for it */
    resultRef(el: HTMLElement | null): void
    /** the controlled input's text */
    setQ(q: string): void
    setFocus(focused: boolean): void
    displayItemFormatter(item?: T): string
    /** the input's `onChange`: takes the typed text, clears the selection and searches */
    handleInput(q?: string): void
    handleChange(): void
    /** a click on a result, or Enter (`handleSelect(selectedItem, selectedIndex)`) */
    handleSelect(item: T | undefined, index: number): void
    /** opens the panel and searches; only the newest search fills `items` and clears `isLoading` */
    handleSearch(term?: string): Promise<void>
    /** the input's Escape: closes an open panel and clears text that selected nothing */
    handleEscape(e: { stopPropagation(): void; preventDefault(): void }): void
    openResults(): void
    /** closes the panel; a search still in flight fills nothing */
    closeResults(): void
    /** a click outside: closes after 250 ms, selecting an exact match first */
    closeGently(): void
    /** the arrow keys: `1` down, `-1` up; ↓ past the last result moves into the footer's actions */
    moveSelection(step: number): void
    /**
     * the `onKeyDown` of a `.rg-autocomplete__footer` inside the result panel: the arrow keys, Home and End move between
     * its actions and ↑ goes back to the input; Escape closes the panel, Tab closes it with the focus back on the input
     */
    handleFooterKeydown(e: { key: string; preventDefault(): void; stopPropagation(): void }): void
    checkMatch(): void
    clearSelection(): void
    reset(): void
    controller: Autocomplete<T, TKey>
}

const NO_DATA: Array<never> = []
// the hook's callback for each event the controller sends
const callbackOf = { "update:modelValue": "onChange", "update:idValue": "onIdChange", select: "onSelect", qInput: "onQInput" } as const

const sameStyle = (a: ResultStyle, b: ResultStyle) => (Object.keys(a) as Array<keyof ResultStyle>).every((key) => a[key] === b[key])

/**
 * whether the component is mounted: a search that answers after it unmounted calls no callback, as Vue drops its emits.
 * Set in a layout effect, so an owner's own layout effect on the first commit can already call an action.
 */
function useMounted(): { current: boolean } {
    const [mounted] = useState(() => ({ current: false }))
    useLayoutEffect(() => {
        mounted.current = true
        return () => void (mounted.current = false)
    }, [mounted])
    return mounted
}

/**
 * A headless autocomplete (an ARIA combobox): the text, the results of a debounced search, the highlighted result, the
 * keyboard, and a controlled selection the owner holds as `value` and gets back through `onChange`. It renders nothing:
 * the app renders the input and the result panel, binds `inputRef` and `resultRef`, and styles the panel with
 * `resultStyle`, which places it `position: fixed` beside the control — portal it to `document.body` so that no
 * scrolling ancestor clips it. While the panel is open, it follows its control once per frame.
 */
export function useAutocomplete<T = any, TKey = IDefaultKey | T>(
    props: AutocompleteIn<T, TKey>,
    callbacks: AutocompleteCallbacks<T, TKey> = {}
): AutocompleteOut<T, TKey> {
    const latest = useLatest({ props, callbacks })
    const mounted = useMounted()
    // useId, not the page-wide sequence the Vue layer numbers with: the server and the client give the same id, so a
    // server-rendered combobox hydrates with its aria-controls intact
    const id = useId()
    const [dom] = useState(() => ({ input: null as HTMLElement | null, result: null as HTMLElement | null, resultHeight: 0 }))

    const [{ ac, resultStyle, place, measure }, version] = useController((box) => {
        const resultStyle: Box<ResultStyle> = box(placeResult(null, { resultHeight: 0, isOpen: false }))
        const measure = () => void (dom.resultHeight = measureResult(dom.result))
        const ac: Autocomplete<T, TKey> = createAutocomplete<T, TKey>({
            box,
            props: (): AutocompleteOptions<T, TKey> => {
                const { value, data, maxResults, debounceTime, ...rest } = latest.current.props
                return {
                    ...rest,
                    modelValue: value,
                    data: data ?? (NO_DATA as Array<T>),
                    maxResults: maxResults ?? 10,
                    debounceTime: debounceTime ?? 250,
                }
            },
            emit(...[event, ...args]: AutocompleteEvent<T, TKey>) {
                if (!mounted.current) return
                const callback = latest.current.callbacks[callbackOf[event]] as ((...args: unknown[]) => void) | undefined
                callback?.(...args)
            },
            scrollToOption: (index) => document.getElementById(ac.optionId(index))?.scrollIntoView?.({ block: "nearest" }),
            // a search in flight keeps the previous measurement: measuring the loading row instead would bounce the panel
            // between above and below on every keystroke. The placement follows on the render that opens it.
            beforeOpen: (hasItems) => hasItems && measure(),
            listboxId: `rg-autocomplete-${id}`,
            footerSize: () => footerActions(dom.result).length,
            focusFooter: (index) => focusFooterAction(dom.input, dom.result, index),
        })
        const place = () => {
            const next = placeResult(dom.input, { resultHeight: dom.resultHeight, isOpen: ac.isOpen.value })
            if (!sameStyle(next, resultStyle.value)) resultStyle.value = next
        }
        return { ac, resultStyle, place, measure }
    })
    // one identity across renders, as every action has
    const [actions] = useState(() => ({
        inputRef: (el: HTMLElement | null) => void (dom.input = el),
        resultRef: (el: HTMLElement | null) => void (dom.result = el),
        setQ: (q: string) => void (ac.q.value = q),
        setFocus: (focused: boolean) => void (ac.isFocus.value = focused),
        handleInput(q?: string) {
            if (typeof q === "string") ac.q.value = q
            ac.handleInput()
        },
        handleSearch: (term?: string) => ac.handleSearch(term),
        checkMatch: () => ac.checkMatch(),
        closeGently: () => ac.closeGently(),
    }))

    const isOpen = ac.isOpen.value
    const items = ac.items.value
    const q = ac.q.value

    // the text from the owner's value — on mount, and when an <Activity> shows the control again — and the panel's
    // measurement, once the elements are there
    useLayoutEffect(() => {
        ac.mount()
        measure()
    }, [ac, measure])
    // a layout effect: the text follows the owner's new selection before the browser paints the old one
    useLayoutEffect(() => ac.syncModelValue(), [ac, props.value])
    // re-measured when results arrive: they rendered, and the loading row is gone
    useLayoutEffect(() => {
        if (items) measure()
    }, [items, measure])
    // placed before it paints when the panel opens or closes and when results arrive; while open, the frames follow
    // the control
    useLayoutEffect(place, [place, isOpen, items])
    useEffect(() => ac.syncQ(), [ac, q])
    // while open, the control is followed once per frame
    useEffect(
        () =>
            isOpen
                ? followAnchor(
                      () => dom.input,
                      place,
                      () => ac.isOpen.value
                  )
                : undefined,
        [ac, dom, isOpen, place]
    )
    useEffect(() => () => ac.dispose(), [ac])

    return useMemo(
        () => ({
            q,
            items,
            selectedIndex: ac.selectedIndex.value,
            isOpen,
            isFocus: ac.isFocus.value,
            isLoading: ac.isLoading.value,
            footerIndex: ac.footerIndex.value,
            selectedItem: props.value,
            selectedId: ac.idSelector(props.value),
            resultStyle: resultStyle.value,
            listboxId: ac.listboxId,
            optionId: ac.optionId,
            inputRef: actions.inputRef,
            resultRef: actions.resultRef,
            setQ: actions.setQ,
            setFocus: actions.setFocus,
            displayItemFormatter: ac.displayItemFormatter,
            handleInput: actions.handleInput,
            handleChange: ac.handleChange,
            handleSelect: ac.handleSelect as (item: T | undefined, index: number) => void,
            handleSearch: actions.handleSearch,
            handleEscape: ac.handleEscape,
            openResults: ac.openResults,
            closeResults: ac.closeResults,
            closeGently: actions.closeGently,
            moveSelection: ac.moveSelection,
            handleFooterKeydown: ac.handleFooterKeydown,
            checkMatch: actions.checkMatch,
            clearSelection: ac.clearSelection,
            reset: ac.reset,
            controller: ac,
        }),
        [ac, version, props.value, actions, resultStyle]
    )
}
