import { watch } from "vue"
import useAppStore from "./store"

export function onAppReady(func: Function) {
    const appStore = useAppStore()
    if (appStore.isReady) {
        func()
    } else {
        watch(
            () => appStore.isReady,
            () => func(),
            { once: true }
        )
    }
}
export function whenAppReady(): Promise<void> {
    return new Promise<void>((resolve) => onAppReady(resolve))
}
