<template>
    <!-- a bare .btn: the caller adds the variant (btn-primary for "New", btn-outline-secondary in an input-group) -->
    <button
        type="button"
        class="form-modal-button btn"
        :aria-label="$slots.default ? undefined : modalTitle || $t(config.detailsTitle || '')"
        @click="open"
    >
        <slot>
            <Icon :name="config.key" />
        </slot>
        <Teleport to="#modals">
            <component
                :is="Modal"
                :is-visible="isOpen"
                :title="modalTitle || $t(config.detailsTitle || '')"
                :showFooter="false"
                :full-width="fullWidth"
                size="lg"
                @close="close"
                @cancel="close"
                @submit="close"
            >
                <!-- the row's own title, with what it is underneath; a new row reads as the entity's name -->
                <template #title="{ titleId }">
                    <div class="rg-modal__heading">
                        <span class="rg-avatar" aria-hidden="true"><Icon :name="config.key" /></span>
                        <div>
                            <h3 :id="titleId" class="modal-title">{{ modalTitle || $t(config.detailsTitle || "") }}</h3>
                            <div v-if="modalTitle" class="rg-modal__subtitle">{{ $t(config.detailsTitle || "") }}</div>
                        </div>
                    </div>
                </template>
                <Form
                    v-model="item"
                    :initial-tab="initialTab"
                    :readonly="readonly"
                    :is-popup="true"
                    @cancel="handleCancel"
                    @save="handleSave"
                    @remove="handleRemove"
                />
            </component>
        </Teleport>
    </button>
</template>

<script setup lang="ts">
import { computed, unref, type Ref } from "vue"
import { Icon, injectModal } from "@regira/modules/vue/ui"
import { FormStates, useModal, type FormModalEmits, type SaveResult } from "@regira/modules/vue/entities"
import config from "../config/config"
import Entity from "../data/Entity"
import useEntityStore from "../data/store"
import Form from "./Form.vue"

const Modal = injectModal() // resolves the app-wide modal (modalPlugin swap-aware)

interface Emits extends /* @vue-ignore */ FormModalEmits<Entity> {}
const emit = defineEmits<
    Emits & {
        "update:modelValue": (item?: Entity) => true
        save: (result: SaveResult<Entity>) => true
        remove: (item: Entity) => true
        restore: (item: Entity) => true
        cancel: (arg: { canceled: Entity; original?: Entity }) => true
        changeState: (state: FormStates) => true
        open: (item: Entity, update: (newItem: Entity) => void) => true
        close: (item?: Entity) => true
    }
>()

const props = withDefaults(
    defineProps<{
        readonly?: boolean
        itemDefaults?: Ref<Record<string, any>> | Record<string, any>
        initialTab?: string
        label?: string
        closeOnSave?: boolean
        fullWidth?: boolean
    }>(),
    {
        fullWidth: config.isComplex,
    }
)

const modelRef = defineModel<Entity>()
const { service: entityService } = useEntityStore()

const modalTitle = computed(() => props.label || (modelRef.value != null && entityService.toEntity(modelRef.value).$title))
const { item, isOpen, close, open, handleSave, handleRemove, handleCancel } = useModal<Entity>({
    entityService,
    model: modelRef,
    // read when the modal opens, so defaults the caller sets just before (an InputSelector's typed text) are used
    itemDefaults: computed(() => unref(props.itemDefaults) ?? {}),
    closeOnSave: props.closeOnSave,
    closeOnCancel: false,
    closeOnDelete: true,
    emit,
})

// open(): an InputSelector opens the form for the text typed in its search
defineExpose({ open })
</script>
