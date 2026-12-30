import { describe, it, expect, vi, beforeEach } from "vitest"
import { createApp, defineComponent, h, nextTick } from "vue"
import { createPinia, setActivePinia } from "pinia"
import { onAppReady, whenAppReady } from "../../../src/vue/app/functions"
import { AppStatus, useAppStore } from "../../../src/vue/app/store"

const inSetup = (setup) => createApp(defineComponent({ setup: () => (setup(), () => h("div")) })).mount(document.createElement("div"))

describe("onAppReady", () => {
    beforeEach(() => setActivePinia(createPinia()))

    it("runs at once when the app is ready", () => {
        useAppStore().setStatus(AppStatus.Ready)
        const func = vi.fn()
        onAppReady(func)
        expect(func).toHaveBeenCalledTimes(1)
    })
    it("runs once when the app becomes ready later", async () => {
        const func = vi.fn()
        inSetup(() => onAppReady(func))
        expect(func).not.toHaveBeenCalled()
        useAppStore().setStatus(AppStatus.Ready)
        await nextTick()
        expect(func).toHaveBeenCalledTimes(1)
    })
    it("runs once when the app becomes ready between setup and mount", async () => {
        const func = vi.fn()
        inSetup(() => {
            onAppReady(func)
            useAppStore().setStatus(AppStatus.Ready)
        })
        await nextTick()
        expect(func).toHaveBeenCalledTimes(1)
    })
    it("whenAppReady resolves once the app is ready", async () => {
        const ready = whenAppReady()
        useAppStore().setStatus(AppStatus.Ready)
        await expect(ready).resolves.toBeUndefined()
    })
})
