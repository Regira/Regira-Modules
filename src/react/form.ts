import { useEffect, useMemo, useRef } from "react"
import { useLocation, useMatches, useNavigate, type To } from "react-router"
import type { FeedbackSink, FeedbackState } from "../core/feedback/feedback"
import type { IEntity } from "../core/entities/abstractions/IEntity"
import type { IEntityService, SaveResult } from "../core/entities/abstractions/IEntityService"
import { createForm, type Form, type FormFailure, type FormEvent, type FormStates } from "../core/entities/form/form"
import { useActive, useController, useLatest } from "./box"
import { toEmit } from "./events"
import { feedbackView, type FeedbackView } from "./feedback"

export type FormIn<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    service: IEntityService<T>
    /** the item the form edits, as its owner holds it: a new one hands the form another item */
    value: T
    /** read when a handler runs, so a permission-gated form unlocks once access resolves */
    readonly?: boolean
    isPopup?: boolean
    feedback?: F
    /**
     * where an insert goes once it is saved, in place of the form's own route with the new id: `(saved) =>
     * \`/tickets/${saved.$id}/conversation\``. It replaces the current entry, as the default does, so Back skips the
     * emptied `/new` form; not used when `isPopup` is set.
     */
    afterInsertRoute?: (saved: T) => To
    /** the saved or restored item, a copy of what the server answered: the owner's new `value` */
    onChange?(item: T | undefined): void
    onSave?(result: SaveResult<T>): void
    onRemove?(item: T): void
    onRestore?(item: T): void
    onCancel?(arg: { canceled: T; original?: T }): void
    /** `pending` as a write starts, then one final state: `saved`, `removed` or `error` */
    onChangeState?(state: FormStates): void
}
export type FormOut<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    item: T
    setItem(value: T): void
    /**
     * edits the item in place — `update((item) => (item.title = event.target.value))` — and re-renders the form. The
     * item keeps its class, so `$id`, `$title` and its getters still answer: never copy it with a spread.
     */
    update(change: (item: T) => void): void
    /**
     * a copy of the item as last loaded or saved (`undefined` on the first render): read stored state here, since
     * `item` starts as the owner's `value` itself and is edited in place
     */
    original: T | undefined
    feedback: F
    /**
     * the last write the server refused or that failed: its HTTP status (none for a network failure) and the
     * ProblemDetails `title`; `undefined` once the next write starts or a new `value` arrives
     */
    failure: FormFailure | undefined
    handleCancel(): void
    handleSubmit(): Promise<void>
    handleRemove(): Promise<void>
    handleRestore(): Promise<void>
    controller: Form<T, FeedbackSink>
}

/**
 * A form over one item: saving, deleting, restoring and cancelling, with the server's refusals mapped to feedback.
 * Its events are the callback props. After an insert outside a popup it replaces the route with the saved item's.
 * Needs React Router's data router.
 */
export function useForm<T extends IEntity, F extends FeedbackSink = FeedbackView>(input: FormIn<T, F>): FormOut<T, F> {
    const location = useLocation()
    const navigate = useNavigate()
    const matches = useMatches()
    const latest = useLatest({ ...input, location, navigate, id: matches[matches.length - 1]?.params.id })

    // the current URL with the saved id in the place of the route's `:id`: query and hash kept, `src` dropped
    function toSavedRoute(saved: T): To {
        const { location, id } = latest.current
        const segments = location.pathname.split("/")
        const index = id == null ? -1 : segments.lastIndexOf(encodeURIComponent(id))
        if (index !== -1) segments[index] = encodeURIComponent(String(saved.$id))
        const search = new URLSearchParams(location.search)
        search.delete("src")
        const query = search.toString()
        return { pathname: segments.join("/"), search: query ? `?${query}` : "", hash: location.hash }
    }

    const active = useActive()
    const [form, version] = useController((box) =>
        createForm<T, FeedbackSink>({
            box,
            service: input.service,
            modelValue: () => latest.current.value,
            readonly: () => !!latest.current.readonly,
            isPopup: () => !!latest.current.isPopup,
            emit: toEmit(latest) as (...event: FormEvent<T>) => void,
            navigateAfterInsert(saved) {
                const { afterInsertRoute, navigate } = latest.current
                void navigate(afterInsertRoute ? afterInsertRoute(saved) : toSavedRoute(saved), { replace: true })
            },
            feedback: input.feedback,
            active,
        })
    )

    useEffect(() => form.mount(), [form])
    // the owner handed the form another item
    const value = useRef(input.value)
    useEffect(() => {
        if (value.current === input.value) return
        value.current = input.value
        form.onModelValueChange(input.value)
    }, [form, input.value])

    return useMemo(
        () => ({
            item: form.item.value,
            setItem: (value: T) => void (form.item.value = value),
            update(change: (item: T) => void) {
                change(form.item.value)
                form.item.value = form.item.value
            },
            original: form.original.value,
            feedback: (input.feedback ?? feedbackView(form.feedback as FeedbackState)) as F,
            failure: form.failure.value,
            handleCancel: form.handleCancel,
            handleSubmit: form.handleSubmit,
            handleRemove: form.handleRemove,
            handleRestore: form.handleRestore,
            controller: form,
        }),
        [form, version, input.feedback]
    )
}
