import { computed, watch, onMounted, type Ref, type ComputedRef } from "vue"
import { useRouter, type RouteRecordRaw } from "vue-router"
import { useFeedback, type FeedbackOut } from "../../ui/feedback"
import type { IEntity } from "../../../core/entities/abstractions/IEntity"
import type { IEntityService } from "../../../core/entities/abstractions/IEntityService"
import { createDetails, isOtherItem } from "../../../core/entities/details/details"
import { ficheNameOf, isFicheName, isFormName, isOverviewPath, overviewNameOf } from "../../../core/entities/details/route-names"
import { vueActive, vueBox } from "../../box"

export type DetailsOut<T extends IEntity> = {
    item: Ref<T | undefined>
    routeId: ComputedRef<string>
    isNew: ComputedRef<boolean>

    overviewUrl?: RouteRecordRaw | string
    isForm: ComputedRef<boolean>
    isFiche: ComputedRef<boolean>
    hasFiche: ComputedRef<boolean>

    /** a request is in flight */
    isLoading: Ref<boolean>
    /** the latest load has finished, succeeded or failed. Not fetched yet = !isLoaded; not found = isLoaded && !item */
    isLoaded: Ref<boolean>
    feedback: FeedbackOut

    load(): Promise<void>
}

export function useDetails<T extends IEntity>(entityService: IEntityService<T>, feedback = useFeedback()): DetailsOut<T> {
    const router = useRouter()
    const routeId = computed(() => router.currentRoute.value.params.id as string)
    // the load, its guards and its feedback are the core's; the values that read vue-router's shape stay here
    const details = createDetails<T, FeedbackOut>({
        box: vueBox,
        service: entityService,
        routeId: () => routeId.value,
        feedback,
        active: vueActive(),
    })
    const isNew = computed(details.isNew)
    const item = details.item as Ref<T | undefined>
    const isLoading = details.isLoading as Ref<boolean>
    const isLoaded = details.isLoaded as Ref<boolean>

    function getOverviewUrl() {
        const prevUrl = router.options.history.state.back?.toString()
        if (isOverviewPath(prevUrl, router.options.routes)) {
            return prevUrl
        }
        // the default overview route
        const overviewName = overviewNameOf(router.currentRoute.value.name?.toString())
        return router.options.routes.find((r) => r.name == overviewName)
    }

    const overviewUrl = getOverviewUrl()
    const isForm = computed(() => isFormName(router.currentRoute.value.name?.toString()))
    const isFiche = computed(() => isFicheName(router.currentRoute.value.name?.toString()))
    const hasFiche = computed(() => {
        const ficheName = ficheNameOf(router.currentRoute.value.name?.toString())
        return router.options.routes.flatMap((r) => [r, ...(r.children || [])]).some((r) => r.name == ficheName)
    })

    watch(router.currentRoute, async (newRoute, oldRoute) => {
        if (isOtherItem({ name: newRoute.name, id: newRoute.params.id }, { name: oldRoute.name, id: oldRoute.params.id })) {
            await details.load()
        }
    })

    onMounted(details.load)

    return {
        item,
        routeId,
        isNew,

        overviewUrl,
        isForm,
        isFiche,
        hasFiche,

        isLoading,
        isLoaded,
        feedback,

        load: details.load,
    }
}

export default useDetails
