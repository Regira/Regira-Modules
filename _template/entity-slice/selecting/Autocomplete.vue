<template>
    <Autocomplete
        v-model="item"
        :search="search"
        :max-results="maxResults"
        :id-selector="idSelector"
        :display-item-formatter="displayItemFormatter"
        :placeholder="placeholder"
        :confirm-selection="confirmSelection"
        ref="autoEl"
    >
        <template #default="{ parts }">
            <div class="rg-option">
                <span class="rg-avatar rg-avatar--sm" aria-hidden="true"><Icon :name="config.key" /></span>
                <span class="rg-option__text">
                    <span class="rg-option__title">
                        <template v-for="(part, i) in parts" :key="i">
                            <strong v-if="part.match">{{ part.text }}</strong>
                            <template v-else>{{ part.text }}</template>
                        </template>
                    </span>
                    <!-- TODO: a detail that tells two rows with the same title apart (a code, a parent, a date), e.g.
                    <span class="rg-option__detail">{{ item.code }}</span>  (take `item` from the slot as well) -->
                </span>
            </div>
        </template>
        <template v-if="canCreate || canBrowse" #footer="{ q, close }">
            <button v-if="canCreate && q?.trim()" type="button" class="btn" @click="handleFooter('create', q, close)">
                <Icon name="new" /> {{ $t("createItem", { title: q.trim() }) }}
            </button>
            <button v-if="canBrowse" type="button" class="btn ms-auto" @click="handleFooter('browse', q, close)">
                {{ $t("browseAll") }} <Icon name="search" />
            </button>
        </template>
    </Autocomplete>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue"
import { Autocomplete, Icon } from "@regira/modules/vue/ui"
import { get } from "@regira/modules/vue/ioc"
import type { IEntityService } from "@regira/modules/vue/entities"
import config from "../config/config"
import Entity from "../data/Entity"
import useEntityStore from "../data/store"

const emit = defineEmits<{
    (e: "update:modelValue", args?: Entity): void
    (e: "update:idValue", args?: number | string): void
    (e: "select", args?: Entity): void
    // the typed text, to create a row from (canCreate) or to browse with (canBrowse)
    (e: "create", q: string): void
    (e: "browse", q: string): void
}>()
const props = withDefaults(
    defineProps<{
        modelValue?: Entity
        maxResults?: number
        filterDefaults?: Record<string, any>
        placeholder?: string
        confirmSelection?: boolean
        canCreate?: boolean
        canBrowse?: boolean
    }>(),
    { maxResults: 10 }
)

const { fromPool } = useEntityStore()
const item = computed({
    get: () => fromPool(props.modelValue) as Entity,
    set: (value) => {
        emit("update:modelValue", value)
        emit("update:idValue", value?.id)
        emit("select", value)
    },
})

// expose refs
const autoEl = ref<any>(null)
watch(item, () => {
    if (item.value == null) {
        autoEl.value?.resetQ()
    }
})

const entityService = get<IEntityService<Entity>>(Entity.name)!
const search = (q: string) =>
    entityService.list({
        ...props.filterDefaults,
        q: (q?.split(" ") || []).map((x) => `*${x}*`).join(" "),
        pageSize: props.maxResults,
    })
const idSelector = (item?: Entity) => item?.$id?.toString()
const displayItemFormatter = (item?: Entity) => item?.$title as string

// the footer's actions close the panel, then hand the typed text to the InputSelector around this control
function handleFooter(action: "create" | "browse", q: string | undefined, close: () => void) {
    close()
    if (action == "create") emit("create", q?.trim() ?? "")
    else emit("browse", q?.trim() ?? "")
}
</script>
