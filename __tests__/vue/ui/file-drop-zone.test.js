import { describe, test, expect, beforeEach } from "vitest"
import { createApp, h, nextTick } from "vue"

import FileDropZone from "../../../src/vue/ui/input/FileDropZone.vue"
import EjectedFileDropZone from "../../../_template/ui/FileDropZone/FileDropZone.vue"

// The zone's isDropping was only ever reset by dragleave, which does not fire on a drop, so the highlight stayed
// on after every drop; it flickered while the pointer crossed a child, and any drag (a row inside the zone) lit it.
function drag(type, target, { files = [], types = files.length ? ["Files"] : ["text/plain"] } = {}) {
    const e = new Event(type, { bubbles: true, cancelable: true })
    e.dataTransfer = { types, files }
    target.dispatchEvent(e)
    return e
}

// async: Vue skips a listener for an event stamped no later than the listener was attached, so a drag dispatched in
// the mount's own millisecond would miss the zone's handlers
async function mount(component) {
    const state = { dropping: [], dropped: [] }
    const host = document.createElement("div")
    document.body.appendChild(host)
    createApp({
        render: () =>
            h(
                component,
                { onDropFiles: (files) => state.dropped.push(files) },
                {
                    default: ({ isDropping }) => {
                        state.dropping.push(!!isDropping)
                        return h("div", { class: "inner" }, [
                            h("span", { class: "child" }),
                            h("span", { class: "stopper", onDrop: (e) => e.stopPropagation() }),
                        ])
                    },
                }
            ),
    }).mount(host)
    await new Promise((resolve) => setTimeout(resolve, 5))
    const zone = host.querySelector(".rg-file-drop-zone")
    return {
        state,
        zone,
        inner: zone.querySelector(".inner"),
        child: zone.querySelector(".child"),
        stopper: zone.querySelector(".stopper"),
        lit: () => state.dropping[state.dropping.length - 1],
    }
}

const file = new Blob(["x"])

describe.each([
    ["FileDropZone", FileDropZone],
    ["its ejectable copy", EjectedFileDropZone],
])("%s", (_, component) => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("a drop clears isDropping and emits the files", async () => {
        const { state, inner, lit } = await mount(component)
        drag("dragenter", inner, { files: [file] })
        await nextTick()
        expect(lit()).toBe(true)

        const e = drag("drop", inner, { files: [file] })
        await nextTick()
        expect(lit()).toBe(false)
        expect(e.defaultPrevented).toBe(true)
        expect(state.dropped).toEqual([[file]])
    })

    test("crossing a child keeps the zone lit until the drag leaves it", async () => {
        const { inner, child, lit } = await mount(component)
        drag("dragenter", inner, { files: [file] })
        drag("dragenter", child, { files: [file] })
        drag("dragleave", inner, { files: [file] })
        await nextTick()
        expect(lit()).toBe(true)

        drag("dragleave", child, { files: [file] })
        await nextTick()
        expect(lit()).toBe(false)
    })

    test("a child that handles the drop and stops it still leaves the zone unlit", async () => {
        const { state, stopper, lit } = await mount(component)
        drag("dragenter", stopper, { files: [file] })
        await nextTick()
        drag("drop", stopper, { files: [file] })
        await nextTick()
        expect(lit()).toBe(false)
        expect(state.dropped).toEqual([])
    })

    test("a drag without files neither lights the zone nor emits", async () => {
        const { state, inner, lit } = await mount(component)
        const over = drag("dragover", inner)
        drag("dragenter", inner)
        await nextTick()
        expect(lit()).toBe(false)
        expect(over.defaultPrevented).toBe(false)

        const drop = drag("drop", inner)
        expect(drop.defaultPrevented).toBe(true)
        expect(state.dropped).toEqual([])
    })

    test("a file drag over the zone accepts the drop", async () => {
        const { inner } = await mount(component)
        expect(drag("dragover", inner, { files: [file] }).defaultPrevented).toBe(true)
    })
})
