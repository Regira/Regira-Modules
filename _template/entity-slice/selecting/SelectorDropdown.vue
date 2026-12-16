<template>
    <select v-model="selectedId" class="form-select" @change="handlePick">
        <option :value="undefined">{{ placeholder }}</option>
        <option v-for="item in items" :value="item.id" :key="item.id">
            {{ item.$title }}
        </option>
    </select>
</template>

<script lang="ts">
import type Entity from "../data/Entity"

// shared by every dropdown of this slice, so the ones that load at the same moment wait for one request
let loading: Promise<Array<Entity>> | undefined
</script>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue"
import { onAuthenticated } from "@regira/modules/vue/auth"
import useEntityStore from "../data/store"

// placeholder: the empty option's text ("Any status", "Choose a team"); empty when not given
defineProps<{ placeholder?: string }>()
const emit = defineEmits<{
    (e: "select", args?: Entity): void
}>()
const selectedItem = defineModel<Entity>()
const selectedId = defineModel<number | string>("idValue")
watch(selectedId, () => (selectedItem.value = items.value.find((x) => x.id == selectedId.value)))

// Loads its own rows: the pool cache is not reactive to ids added later, so a list read from fromCache() stays
// empty after a hard reload. pageSize: 0 asks for every row (the API still caps it at its MaxPageSize) — this
// control is for small lookup sets; use InputSelector for a large one.
const { list, fromPool } = useEntityStore()
const items = ref<Array<Entity>>([])

// `select` fires when the user picks an option, after v-model:idValue: with the chosen row, or undefined for the
// empty option. Filling the model from a load fires nothing.
function handlePick(event: Event) {
    const index = (event.target as HTMLSelectElement).selectedIndex
    selectedItem.value = index > 0 ? items.value[index - 1] : undefined
    emit("select", selectedItem.value)
}

async function load() {
    try {
        loading ??= list({ pageSize: 0 }).finally(() => (loading = undefined))
        items.value = fromPool(await loading)
        if (!selectedItem.value && selectedId.value) {
            selectedItem.value = items.value.find((x) => x.id == selectedId.value)
        }
    } catch (ex: any) {
        // a refused load leaves no options: another account signing in must not be offered the previous one's rows
        items.value = []
        // a 401 is a load that ran before sign-in and is repeated after it; anything else is worth a look
        if (ex?.response?.status !== 401) console.error("Loading the dropdown failed", ex)
    }
}
onMounted(load)
// immediate: false — onMounted already loads. No-auth app: delete this line AND its import above (scaffold.mjs --no-auth does both)
onAuthenticated(load, { immediate: false })
</script>
