<template>
    <!-- a folder is a drop target: a file or folder dragged onto it moves there, files from the OS land in it -->
    <div
        class="row entity-list__row align-items-center"
        :class="{ 'is-deleted': isDeleted, 'is-dragging': isDragging, 'rg-accent-bg': isOver }"
        :draggable="canDrag"
        @dragstart="canDrag && emit('dragstart', $event)"
        @dragend="emit('dragend')"
        @dragenter="isFolder && (over += 1)"
        @dragleave="isFolder && (over -= 1)"
        @dragover="isFolder && $event.preventDefault()"
        @drop="isFolder && handleDrop($event)"
        @dblclick="handleDblClick"
    >
        <div class="col-auto">
            <span class="rg-avatar rg-avatar--sm" aria-hidden="true"><Icon :name="isOver ? 'folderOpen' : iconOf(entry)" /></span>
        </div>
        <!-- the name, and its size or file count: beside it from md up, below it on a phone -->
        <div class="col d-flex flex-column flex-md-row align-items-md-center gap-md-3">
            <div class="flex-grow-1 text-truncate entity-list__title">
                <!-- inline rename of the last segment only; Enter or leaving the field applies it, Escape cancels -->
                <input
                    v-if="editing"
                    ref="input"
                    v-model="name"
                    class="form-control form-control-sm"
                    maxlength="256"
                    :aria-label="$t('rename')"
                    @keydown.enter.prevent="commit"
                    @keydown.esc.prevent="editing = false"
                    @blur="commit"
                />
                <a v-else-if="isFolder" href="#" class="link-body-emphasis text-decoration-none" @click.prevent="emit('open')">{{ entry.name }}</a>
                <span v-else :title="entry.path">{{ entry.name }}</span>
            </div>
            <div class="entity-list__detail text-nowrap">
                <template v-if="entry.kind === 'folder'">
                    <!-- a deleted folder says how many files its restore brings back -->
                    <span v-if="entry.total">{{ $t("fileCount", { count: isDeleted ? entry.total : entry.count }) }}</span>
                    <span v-else class="italic-muted">{{ $t("emptyFolder") }}</span>
                </template>
                <template v-else>
                    <span v-if="!(entry.row.id > 0)" class="badge rounded-pill rg-accent-bg text-primary-emphasis fw-medium me-2">{{
                        $t("notSavedYet")
                    }}</span>
                    {{ formatFileSize(entry.row.attachment?.length ?? 0) }}
                </template>
            </div>
        </div>
        <!-- an extra field on the link (a featured flag, a caption): FileManager's `extra` slot -->
        <div v-if="$slots.extra" class="col-auto"><slot name="extra" /></div>
        <!-- every row has the same action slots, so the columns line up; a slot the row has no use for keeps its width
             (`invisible`), like the spacers of the scaffolded List.vue -->
        <div class="col-auto text-nowrap">
            <button v-if="entry.kind === 'file'" type="button" class="btn btn-link p-1" :aria-label="$t('download')" @click="emit('download')">
                <Icon name="download" />
            </button>
            <span v-else class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="download" /></span>
            <template v-if="!readonly">
                <button
                    v-if="entry.kind === 'file' && !isDeleted"
                    type="button"
                    class="btn btn-link p-1"
                    :aria-label="$t('replaceFile')"
                    @click="emit('replace')"
                >
                    <Icon name="upload" />
                </button>
                <span v-else class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="upload" /></span>
                <template v-if="!isDeleted">
                    <button type="button" class="btn btn-link p-1" :aria-label="$t('rename')" @click="startRename"><Icon name="edit" /></button>
                    <button type="button" class="btn btn-link p-1" :aria-label="$t('moveTo')" @click="emit('move')"><Icon name="move" /></button>
                </template>
                <template v-else>
                    <span class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="edit" /></span>
                    <span class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="move" /></span>
                </template>
                <button v-if="isDeleted" type="button" class="btn btn-link p-1" :aria-label="$t('restore')" @click="emit('remove')">
                    <Icon name="restore" />
                </button>
                <!-- a folder with files asks first, and says how many go with it -->
                <ConfirmButton
                    v-else-if="entry.kind === 'folder' && entry.count"
                    icon="delete"
                    class="btn-link p-1"
                    :aria-label="$t('delete')"
                    :modal-type="ModalType.danger"
                    :modal-title="$t('delete')"
                    :modal-labels="{ cancel: $t('cancel'), submit: $t('delete') }"
                    @confirm="emit('remove')"
                >
                    {{ $t("deleteFolder", { folder: entry.name, count: entry.count }) }}
                </ConfirmButton>
                <button v-else type="button" class="btn btn-link p-1" :aria-label="$t('delete')" @click="emit('remove')">
                    <Icon name="delete" />
                </button>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue"
import { formatFileSize } from "@regira/modules/utilities/file-utility"
import { ConfirmButton, Icon, ModalType } from "@regira/modules/vue/ui"
import { iconOf, type Entry } from "./file-manager"

const emit = defineEmits<{
    (e: "open"): void
    (e: "rename", name: string): void
    (e: "move"): void
    (e: "remove"): void
    (e: "replace"): void
    (e: "download"): void
    (e: "dragstart", event: DragEvent): void
    (e: "dragend"): void
    (e: "drop", event: DragEvent): void
}>()
const props = defineProps<{ entry: Entry; readonly?: boolean; isDragging?: boolean }>()
defineSlots<{ extra?(): any }>()

const isFolder = computed(() => props.entry.kind === "folder")
// a folder whose every file is marked for deletion shows as deleted, with a restore
const isDeleted = computed(() => (props.entry.kind === "file" ? props.entry.row._deleted : props.entry.total > 0 && props.entry.count === 0))
const canDrag = computed(() => !props.readonly && !isDeleted.value && !editing.value)

const over = ref(0) // dragenter/dragleave fire for every child the pointer crosses: count them
const isOver = computed(() => isFolder.value && over.value > 0)
// a double click on the row opens a folder — not one on its name, its actions or the rename field, whose own clicks act
function handleDblClick(e: MouseEvent) {
    if (isFolder.value && !editing.value && !(e.target as Element | null)?.closest("a, button, input")) emit("open")
}
function handleDrop(e: DragEvent) {
    e.preventDefault()
    e.stopPropagation() // the pane would stage the files in the current folder too
    over.value = 0
    emit("drop", e)
}

const editing = ref(false)
const name = ref("")
const input = useTemplateRef<HTMLInputElement>("input")
async function startRename() {
    name.value = props.entry.name
    editing.value = true
    await nextTick()
    input.value?.select()
}
function commit() {
    if (!editing.value) return
    editing.value = false
    if (name.value.trim() !== props.entry.name) emit("rename", name.value)
}
</script>
