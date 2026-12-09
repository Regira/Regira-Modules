<template>
    <section class="overview">
        <header class="rg-page-header">
            <h1 class="rg-page-header__title">{{ $t(config.overviewTitle || "") }}</h1>
        </header>
        <div class="row justify-content-between gx-0 gx-sm-1">
            <div class="col col-lg-auto order-1">
                <!-- Filter -->
                <Filter v-model="searchObject" @filter="updateOverviewRoute(true)" @change="updateOverviewRoute(true)" :result-count="itemsCount">
                    <template #adv="{ handleClose }">
                        <slot
                            name="filterAdv"
                            :result-count="itemsCount"
                            :search="updateOverviewRoute"
                            :search-object="searchObject"
                            :paging-info="pagingInfo"
                            :handle-close="handleClose"
                        >
                            <component
                                :is="FilterAdv"
                                v-model="searchObject"
                                :result-count="itemsCount"
                                @filter="updateOverviewRoute(true)"
                                @change="updateOverviewRoute(true)"
                                @close="handleClose"
                            />
                        </slot>
                    </template>
                </Filter>
            </div>
            <div class="col-12 col-lg order-3 order-lg-2">
                <Feedback v-bind="{ feedback }" :hideCloseButton="true" />
            </div>
            <div v-if="canWrite" class="col-auto order-2 order-lg-3 ps-2">
                <template v-if="config.isComplex">
                    <RouterLink :to="{ name: config.key + 'Details', params: { id: 'new' } }" class="btn btn-primary" :aria-label="$t('new')">
                        <Icon name="new" /><span class="d-none d-sm-inline ms-1">{{ $t("new") }}</span>
                    </RouterLink>
                </template>
                <template v-else>
                    <!-- @remove too: a row created and then deleted in the same modal leaves the list as well -->
                    <FormModalButton class="btn-primary" :aria-label="$t('new')" @save="searchHandler(false)" @remove="searchHandler(false)">
                        <Icon name="new" /><span class="d-none d-sm-inline ms-1">{{ $t("new") }}</span>
                    </FormModalButton>
                </template>
            </div>
        </div>

        <!-- Paging - ResultSummary -->
        <div class="row">
            <div class="col order-2">
                <template v-if="pagingInfo != null">
                    <Paging
                        class="mt-2"
                        v-show="!isLoading && itemsCount != null && pagingInfo.pageSize! > 0 && itemsCount > pagingInfo.pageSize!"
                        v-model="pagingInfo"
                        :count="itemsCount || 0"
                        @change="updateOverviewRoute(false)"
                    />
                </template>
            </div>
            <div class="col-12 col-sm-auto order-1 order-sm-3">
                <ResultSummary v-if="items?.length" :visibleCount="items.length" :totalCount="itemsCount" />
            </div>
        </div>

        <!-- List - Loading -->
        <!-- rg-surface: the list on a card of its own (@regira/modules/theme.css) -->
        <LoadingContainer :is-loading="isLoading" class="rg-surface">
            <component
                :is="List"
                v-if="items && items.length > 0"
                v-model="items"
                :readonly="!canWrite"
                @request-save="handleRequestSave"
                @request-remove="handleRequestRemove"
                @save="handleSave"
                @remove="handleRemove"
                @request-reload="updateOverviewRoute(false)"
            />
            <p v-if="items && items.length <= 0" class="italic-muted m-0 p-3">
                {{ $t("noResults") }}
            </p>
        </LoadingContainer>

        <!-- Paging -->
        <template v-if="pagingInfo != null">
            <Paging
                class="mt-2"
                v-show="!isLoading && itemsCount != null && pagingInfo.pageSize! > 0 && itemsCount > pagingInfo.pageSize!"
                v-model="pagingInfo"
                :count="itemsCount || 0"
                @change="updateOverviewRoute(false)"
            />
        </template>

        <Debug
            :modelValue="{
                pagingInfo,
                items,
            }"
        />
    </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { useSearchView, useRouteOverview, type OverviewEmits } from "@regira/modules/vue/entities"
import { Icon, Paging, LoadingContainer, Feedback, ResultSummary } from "@regira/modules/vue/ui"
import { Debug } from "@regira/modules/vue/debug"
import { onAuthenticated, useAuth, useGlobalAuth } from "@regira/modules/vue/auth"
import config from "../config/config"
import Entity from "../data/Entity"
import useEntityStore from "../data/store"
import SearchObject from "../filter/SearchObject"
import Filter from "../filter/Filter.vue"
import FilterAdv from "../filter/FilterAdv.vue"
import List from "./List.vue"
import FormModalButton from "../details/FormModalButton.vue"

interface Emits extends /* @vue-ignore */ OverviewEmits<Entity> {}
defineEmits<Emits>()

const { service } = useEntityStore()
// config.canWrite gates New, Edit and Delete for the signed-in user (absent = everyone may): while it answers false,
// no "New" button and read-only rows. It hides buttons only — the API still decides every write.
const canWrite = computed(() => config.canWrite?.() ?? true)

const { searchObject, pagingInfo, items, itemsCount, isLoading, feedback, applySave, applyRemove, handleSave, handleRemove, searchHandler } =
    useSearchView<Entity, SearchObject>({
        service,
        searchObject: new SearchObject(),
        defaultPageSize: config.defaultPageSize,
    })
const { updateOverviewRoute } = useRouteOverview({
    searchObject,
    pagingInfo,
    handler: searchHandler,
    defaultPageSize: config.defaultPageSize,
})

// re-search whenever a token arrives — sign-in, refresh, or one restored from storage on a hard reload. A sign-in as another
// account clears the rows first, so a search refused for it never leaves the previous account's rows on screen; the stored token
// a hard reload validates is the one the mount fetch sent, so its account's rows stay. immediate: false —
// useRouteOverview already fetches on mount, and firing in setup would race it with an unpopulated search object.
// No-auth app: delete these lines AND their import above (scaffold.mjs --no-auth strips them all; see entities.setup.md#running-without-authentication)
let shownFor = useGlobalAuth()?.authData?.userId // the account whose rows are on screen, for onAuthenticated below
const shownToken = useAuth()?.tokenManager?.token // the stored token the mount fetch sends before onAuthenticated validates it
onAuthenticated(
    () => {
        const userId = useGlobalAuth()?.authData?.userId
        if (useGlobalAuth()?.authData?.token === shownToken) shownFor = userId
        if (userId !== shownFor) {
            shownFor = userId
            items.value = undefined
            itemsCount.value = undefined
        }
        searchHandler(false)
    },
    { immediate: false }
)

async function handleRequestSave(item: Entity) {
    const result = await applySave(item)
    if (result != null) {
        handleSave(result)
    }
}
async function handleRequestRemove(item: Entity) {
    // Guard on the result, exactly like save: a delete the server refused (a validator's 400, a 409 while
    // the row is still referenced) would otherwise show the failure AND remove the row until the next fetch.
    if (await applyRemove(item)) {
        handleRemove(item)
    }
}
</script>
