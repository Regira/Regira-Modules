<template>
    <!-- a bare .btn: the caller adds the variant -->
    <button
        type="button"
        class="selector-modal-button btn"
        :aria-label="$slots.default ? undefined : modalTitle || $t(config.overviewTitle || '')"
        @click="open()"
    >
        <slot><Icon name="search" /></slot>
        <Teleport to="#modals">
            <component
                :is="Modal"
                :is-visible="isOpen"
                :title="modalTitle || $t(config.overviewTitle || '')"
                :showFooter="true"
                :full-width="true"
                @close="close"
                @cancel="handleCancel"
                @submit="handleSubmit"
            >
                <SelectorSearch
                    v-model="selected"
                    :filter-defaults="searchDefaults"
                    :item-defaults="itemDefaults"
                    :can-edit="canEdit"
                    :page-size="maxResults"
                />
                <!-- the footer shows what Select hands back, as a chip that clears it, beside Cancel and Select -->
                <template #buttons>
                    <div class="d-flex flex-wrap align-items-center gap-2 w-100">
                        <div class="rg-modal__selection">
                            <template v-if="selected">
                                <span class="rg-modal__selection-label">{{ $t("selected") }}</span>
                                <span class="rg-chip">
                                    <span class="rg-chip__title">{{ selected.$title }}</span>
                                    <button
                                        type="button"
                                        class="btn rg-chip__remove"
                                        :aria-label="$t('clear')"
                                        :title="$t('clear')"
                                        @click="selected = undefined"
                                    >
                                        <Icon name="clear" />
                                    </button>
                                </span>
                            </template>
                        </div>
                        <IconButton icon="cancel" class="btn-outline-secondary" @click="handleCancel">{{ $t("cancel") }}</IconButton>
                        <IconButton icon="submit" class="btn-primary" @click="handleSubmit">{{ $t("select") }}</IconButton>
                    </div>
                </template>
            </component>
        </Teleport>
    </button>
</template>

<script setup lang="ts">
import { ref, computed, watchEffect, type Ref } from "vue"
import { Icon, IconButton, injectModal } from "@regira/modules/vue/ui"
import config from "../config/config"
import Entity from "../data/Entity"
import useEntityStore from "../data/store"
import SelectorSearch from "./SelectorSearch.vue"

const Modal = injectModal() // resolves the app-wide modal (modalPlugin swap-aware)

const emit = defineEmits<{
    (e: "update:modelValue", selected?: Entity): void
    (e: "select", selected?: Entity): void
}>()
const props = withDefaults(
    defineProps<{
        modelValue?: Entity
        filterDefaults?: Record<string, any>
        itemDefaults?: Ref<Record<string, any>> | Record<string, any>
        // false: the search offers no "new" button
        canEdit?: boolean
        label?: string
        maxResults?: number
    }>(),
    { canEdit: true, maxResults: 5 }
)

const selected = ref<Entity>()
const isOpen = ref(false)
const { service: entityService } = useEntityStore()
const modalTitle = computed(() => props.label || entityService.toEntity(props.modelValue || {}).$title)

// what the search starts on: the caller's filter, and the text an InputSelector's "Browse all" hands over
const openedWith = ref<string>()
const searchDefaults = computed(() => (openedWith.value ? { ...props.filterDefaults, q: openedWith.value } : props.filterDefaults))
function open(q?: string) {
    openedWith.value = q
    selected.value = props.modelValue
    isOpen.value = true
}
function close() {
    isOpen.value = false
}
function handleCancel() {
    close()
}
function handleSubmit() {
    emit("update:modelValue", selected.value)
    emit("select", selected.value)
    close()
}

watchEffect(() => (selected.value = props.modelValue))

// open(q): an InputSelector's "Browse all" opens the search on what was typed
defineExpose({ open })
</script>
