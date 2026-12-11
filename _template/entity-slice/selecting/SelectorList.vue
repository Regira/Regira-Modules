<template>
    <div class="entity-list">
        <div class="row entity-list__header">
            <!-- spacer as wide as the rows' select button, so the columns line up -->
            <div class="col-auto">
                <span class="btn disabled invisible" aria-hidden="true"><Icon name="select" /></span>
            </div>
            <!-- TODO: column headers -->
            <div class="col">{{ $t("name") }}</div>
        </div>
        <div v-for="item in items" :key="item.$id" class="row entity-list__row align-items-center" :class="{ 'is-selected': isSelected(item) }">
            <div class="col-auto">
                <IconButton
                    :icon="isSelected(item) ? 'selected' : 'select'"
                    :aria-label="$t('select')"
                    :aria-pressed="isSelected(item)"
                    @click="handleSelect(item)"
                />
            </div>
            <!-- TODO: columns -->
            <div class="col text-truncate entity-list__title">{{ item.$title }}</div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { Icon, IconButton } from "@regira/modules/vue/ui"
import type { OverviewEmits } from "@regira/modules/vue/entities"
import type Entity from "../data/Entity"
import useEntityStore from "../data/store"

interface Emits extends /* @vue-ignore */ OverviewEmits<Entity> {
    select: [selected?: Entity]
    "update:modelValue": [Array<Entity>]
}
const emit = defineEmits<Emits>()
const props = defineProps<{ modelValue?: Array<Entity>; selected?: Entity }>()

const isSelected = computed(() => (item: Entity) => item.$id == props.selected?.$id)
const { fromPool } = useEntityStore()
const items = computed<Array<Entity>>({ get: () => fromPool(props.modelValue || []), set: (value) => emit("update:modelValue", value) })

function handleSelect(item?: Entity) {
    emit("select", item?.$id !== props.selected?.$id ? item : undefined)
}
</script>
