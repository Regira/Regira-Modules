<template>
    <!-- chips inside one field, then the InputSelector — borderless in there — to add the next one -->
    <div class="rg-field rg-field--multi rg-anchor d-flex flex-wrap align-items-center gap-1">
        <span v-for="(item, i) in items" :key="item.id" class="rg-chip">
            <FormModalButton v-model="items![i]" class="rg-chip__open">
                <span class="rg-chip__title">{{ item.$title }}</span>
            </FormModalButton>
            <IconButton icon="delete" class="rg-chip__remove" :aria-label="$t('remove')" :title="$t('remove')" @click="handleRemove(item)" />
        </span>
        <InputSelector v-model="newItem" @select="handleSelect" />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from "vue"
import { IconButton } from "@regira/modules/vue/ui"
import useEntityStore from "../data/store"
import type Entity from "../data/Entity"
import FormModalButton from "../details/FormModalButton.vue"
import InputSelector from "./InputSelector.vue"

const emit = defineEmits<{
    (e: "update:modelValue", args: Array<Entity>): void
    (e: "update:idsValue", args: Array<number | string>): void
}>()
const props = defineProps<{
    modelValue?: Array<Entity>
    idsValue?: Array<number | string>
}>()

const { fromPool, list } = useEntityStore()
const items = computed<Array<Entity>>({
    get: () => fromPool(props.modelValue || []) as Array<Entity>,
    set: (value) => emit("update:modelValue", value as Array<Entity>),
})

const newItem = ref<Entity>()
function handleSelect(selected?: Entity) {
    if (selected == null) {
        return
    }

    if (items.value.every((x) => x.$id != selected?.$id)) {
        const newVal = [...items.value, selected]
        emit(
            "update:idsValue",
            newVal.map((x) => x.id!)
        )
        emit("update:modelValue", newVal)
    }
    newItem.value = undefined
}
function handleRemove(selected: Entity) {
    const newVal = items.value.filter((x) => x.$id != selected?.$id)
    emit(
        "update:idsValue",
        newVal.map((x) => x.id!)
    )
    emit("update:modelValue", newVal)
}

onMounted(async () => {
    if ((props.idsValue?.length || 0) > 0 && props.modelValue?.length != props.idsValue?.length) {
        const models = await list({ ids: props.idsValue })
        emit("update:modelValue", models)
    }
})
</script>
