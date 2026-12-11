<template>
    <!-- multiple: the chips sit inside one field, followed by this same control in single mode — borderless in there — to
         pick the next one. Read-only, they are a plain line of chips. -->
    <div v-if="multiple" class="input-selector-multiple" :class="readonly ? 'rg-readonly-value' : 'rg-field rg-field--multi rg-anchor'">
        <span v-for="row in rows" :key="row.$id" class="rg-chip">
            <FormModalButton :model-value="row" :readonly="readonly || !canEdit" :close-on-save="closeOnSave" class="rg-chip__open">
                <span class="rg-chip__title">{{ row.$title }}</span>
            </FormModalButton>
            <button
                v-if="!readonly"
                type="button"
                class="btn rg-chip__remove"
                :aria-label="$t('remove')"
                :title="$t('remove')"
                @click="handleRemove(row)"
            >
                <Icon name="delete" />
            </button>
        </span>
        <InputSelector
            v-if="!readonly"
            confirm-selection
            :can-edit="canEdit"
            :item-defaults="itemDefaults"
            :filter-defaults="pickerFilter"
            :close-on-save="closeOnSave"
            :placeholder="placeholder"
            @select="handleAdd"
        >
            <template v-for="(_, name) in $slots" #[name]>
                <slot :name="name" />
            </template>
        </InputSelector>
    </div>
    <!-- single: one field — the row's edit (or "new") button, the search, then clear and browse inside the same border -->
    <div v-else class="input-selector input-group rg-field text-nowrap">
        <slot name="prepend">
            <FormModalButton
                v-if="item?.id || (canEdit && !readonly)"
                ref="formButton"
                v-model="item"
                :item-defaults="createDefaults ?? itemDefaults"
                :readonly="readonly || !canEdit"
                :close-on-save="closeOnSave"
                class="btn-outline-secondary rg-field__lead"
                @save="({ saved }) => handleSelect(saved)"
                @close="createDefaults = undefined"
            >
                <Icon :name="config.key" v-if="item?.id" />
                <Icon v-else name="new" />
            </FormModalButton>
        </slot>
        <slot>
            <!-- the suggestions offer "Create '…'" and "Browse all": each needs the button it opens, so a slot that
                 replaces that button turns its offer off. Create only while nothing is selected: the button before the
                 search edits the selected row then, and the panel can open on a selection (↓, a double click). ↓ past
                 the last suggestion reaches both from the keyboard, as do that button and the browse button. -->
            <Autocomplete
                class="form-control"
                v-model="item"
                :filter-defaults="filterDefaults"
                :readonly="readonly"
                :placeholder="placeholder"
                :confirm-selection="confirmSelection"
                :can-create="canEdit && !readonly && !$slots.prepend && item == null"
                :can-browse="!readonly && !$slots.append"
                @select="handleSelect"
                @create="handleCreate"
                @browse="handleBrowse"
                ref="autoEl"
            />
        </slot>
        <slot name="append">
            <span v-if="!readonly" class="rg-field__actions">
                <template v-if="item != null">
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :aria-label="$t('clear')"
                        :title="$t('clear')"
                        @click="handleSelect(undefined)"
                    >
                        <Icon name="clear" />
                    </button>
                    <span class="rg-field__divider" aria-hidden="true"></span>
                </template>
                <SelectorModalButton
                    ref="browseButton"
                    v-model="item"
                    :filter-defaults="filterDefaults"
                    :can-edit="canEdit"
                    @select="handleSelect"
                    class="btn-outline-info rg-field__action--accent"
                />
            </span>
        </slot>
    </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, ref, unref, watch, type Ref } from "vue"
import { Icon } from "@regira/modules/vue/ui"
import config from "../config/config"
import Entity from "../data/Entity"
import useEntityStore from "../data/store"
import FormModalButton from "../details/FormModalButton.vue"
import Autocomplete from "./Autocomplete.vue"
import SelectorModalButton from "./SelectorModalButton.vue"

const emit = defineEmits<{
    // one Entity, or an array with `multiple`: a union here would refuse a handler typed for one Entity
    (e: "update:modelValue", args?: any): void
    (e: "update:idValue", args?: number | string): void
    (e: "update:idsValue", args: Array<number | string>): void
    (e: "select", args?: Entity): void
}>()
const props = withDefaults(
    defineProps<{
        // multiple: `modelValue` is an array and `idsValue` replaces `idValue`
        multiple?: boolean
        modelValue?: Entity | Array<Entity>
        // null: a nullable FK as the API sends it
        idValue?: number | string | null
        // one value is a list of one: a query string with a single id comes back as a scalar
        idsValue?: Array<number | string> | number | string
        readonly?: boolean
        // false: no "new" button, and a selected row opens read-only — the selection itself stays editable
        canEdit?: boolean
        itemDefaults?: Ref<Record<string, any>> | Record<string, any>
        filterDefaults?: Record<string, any>
        closeOnSave?: boolean
        placeholder?: string
        // the arrow keys only highlight a result, and Enter or a click selects it
        confirmSelection?: boolean
    }>(),
    {
        canEdit: true,
    }
)

const { fromPool, list } = useEntityStore()
const item = computed<Entity | undefined>({
    get: () => fromPool(props.modelValue as Entity),
    set: (value) => {
        emit("update:modelValue", value)
        emit("update:idValue", value?.id)
    },
})

function handleSelect(selected?: Entity) {
    if (item.value?.id != selected?.id) {
        item.value = selected // emit
        emit("select", selected)
    }
}

// "Create '…'" opens the form on a new row that holds the typed text; saving it selects it. It is offered only while
// nothing is selected, so the button before the search is the "new" one.
const formButton = ref<InstanceType<typeof FormModalButton>>()
const createDefaults = ref<Record<string, any>>()
async function handleCreate(q: string) {
    // TODO: the field the typed text belongs in, when it is not `title`
    createDefaults.value = { ...unref(props.itemDefaults), title: q }
    await nextTick() // the button reads its defaults as it opens
    formButton.value?.open()
}
// "Browse all" opens the selector modal on the typed text
const browseButton = ref<InstanceType<typeof SelectorModalButton>>()
function handleBrowse(q: string) {
    browseButton.value?.open(q)
}

// `multiple`: chips for the selected rows, and this same control in single mode to pick the next one. That control
// holds no value of its own, so a pick leaves it empty, and it confirms a pick because every pick adds a row.
// `select` fires on every change: with the added row, or undefined when one is removed.
const rows = computed(() => fromPool((props.modelValue ?? []) as Array<Entity>))
const pickerFilter = computed(() => ({
    ...props.filterDefaults,
    exclude: [props.filterDefaults?.exclude ?? [], selectedIds()].flat(),
}))
// The ids lead: they can name rows that are still loading or that this caller may not read, and the rows can lag
// behind ids the parent just changed. Rows bound without ids are the selection themselves.
const selectedIds = () => (toIds().length ? toIds() : rows.value.map((x) => x.id!))
function updateRows(ids: Array<number | string>, added?: Entity) {
    const kept = rows.value.filter((x) => x.id != added?.id)
    const value = [...kept, ...(added ? [added] : [])].filter((x) => ids.some((id) => id == x.id))
    emit("update:modelValue", value)
    emit("update:idsValue", ids)
    emit("select", added)
}
// Selected takes both: an id without its row still takes a pick, which gives it a chip, and a row the ids no longer
// name is not selected, whatever chip it still shows.
function isSelected(row: Entity) {
    return selectedIds().some((id) => id == row.id) && rows.value.some((x) => x.id == row.id)
}
function handleAdd(selected?: Entity) {
    // `exclude` only hides rows from an API that filters on it, and the browse modal keeps the list it opened with
    if (selected != null && !isSelected(selected)) {
        updateRows([...selectedIds().filter((id) => id != selected.id), selected.id!], selected)
    }
}
function handleRemove(selected: Entity) {
    updateRows(selectedIds().filter((id) => id != selected.id))
}

// Two v-models: `idValue` is the FK that gets saved (or filtered on), `modelValue` is the entity that gets
// displayed. Keep the entity in step with the FK whenever it changes — at setup, where an overview filter
// restored from the query string carries the id alone, and again when the parent assigns or clears the FK later
// (Back/Forward re-deriving that filter, a deep-link prefill, a programmatic reset), which would otherwise show a
// stale row or nothing.
watch(
    () => props.idValue,
    async (id, previous) => {
        if (!id) {
            // cleared by the parent — only a real change: bound without `idValue`, it never moves
            if (previous && props.modelValue) emit("update:modelValue", undefined)
            return
        }
        if ((props.modelValue as Entity | undefined)?.id == id) return
        let model
        try {
            model = await list({ id })
        } catch {
            return // a caller who may not read this entity (403) keeps the FK and shows no row
        }
        if (props.idValue == id) emit("update:modelValue", model[0]) // a newer FK arrived meanwhile: drop this answer
    },
    { immediate: true }
)

// The same for `multiple`: the rows follow `idsValue`. Watched by value, because a route round trip rebuilds the
// array and turns its numbers into strings without changing what it says.
const toIds = () => (props.idsValue == null || props.idsValue === "" ? [] : [props.idsValue].flat())
watch(
    () => toIds().join(),
    async (key, previous) => {
        const ids = toIds()
        if (!ids.length) {
            if (previous && rows.value.length) emit("update:modelValue", [])
            return
        }
        if (ids.length == rows.value.length && ids.every((id) => rows.value.some((x) => x.id == id))) return
        let models
        try {
            models = await list({ ids, pageSize: ids.length })
        } catch {
            // a caller who may not read these rows (403) keeps the ids, and the rows they still name
            const named = rows.value.filter((x) => ids.some((id) => id == x.id))
            if (named.length < rows.value.length && toIds().join() == key) emit("update:modelValue", named)
            return
        }
        if (toIds().join() == key) emit("update:modelValue", models) // newer ids arrived meanwhile: drop this answer
    },
    { immediate: true }
)

onMounted(() => {
    // With only `idValue` bound the resolution above emits into nothing and the control renders blank on a
    // populated form — it fails silently, so say so.
    const idBinding = props.multiple ? props.idsValue : props.idValue
    if (import.meta.env.DEV && idBinding !== undefined && !("onUpdate:modelValue" in (getCurrentInstance()?.vnode.props ?? {}))) {
        console.warn(
            `[${config.key}InputSelector] v-model:${props.multiple ? "idsValue" : "idValue"} is bound without v-model — the resolved entity has nowhere to go, so the control renders blank. Bind both.`
        )
    }
})
</script>
