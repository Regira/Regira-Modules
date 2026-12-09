<template>
    <FormSection :title="$t('files')">
        <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <!-- each segment is a drop target, so a file or folder can move up -->
            <nav class="flex-grow-1 text-truncate" :aria-label="$t('files')">
                <ol class="breadcrumb mb-0 flex-nowrap">
                    <li
                        v-for="(crumb, i) in breadcrumb"
                        :key="crumb.path"
                        class="breadcrumb-item text-truncate"
                        :class="{ active: i === breadcrumb.length - 1 }"
                        @dragover.prevent
                        @drop.prevent.stop="handleDrop(crumb.path, $event)"
                    >
                        <span v-if="i === breadcrumb.length - 1" aria-current="page">
                            <Icon v-if="i > 0" name="folderOpen" class="me-1" />{{ crumb.name || $t("files") }}
                        </span>
                        <a
                            v-else
                            href="#"
                            class="link-body-emphasis link-underline-opacity-0 link-underline-opacity-100-hover"
                            @click.prevent="open(crumb.path)"
                            >{{ crumb.name || $t("files") }}</a
                        >
                    </li>
                </ol>
            </nav>
            <template v-if="!readonly">
                <!-- icon-only on a phone: the label goes, the name stays -->
                <button type="button" class="btn btn-outline-secondary" :aria-label="$t('newFolder')" @click="startCreate">
                    <Icon name="folderNew" /><span class="ms-1 d-none d-sm-inline">{{ $t("newFolder") }}</span>
                </button>
                <button type="button" class="btn btn-primary" :aria-label="$t('upload')" @click="triggerUpload()">
                    <Icon name="upload" /><span class="ms-1 d-none d-sm-inline">{{ $t("upload") }}</span>
                </button>
            </template>
        </div>

        <div v-if="creating" class="input-group mb-2">
            <span class="input-group-text"><Icon name="folderNew" /></span>
            <input
                ref="newFolderInput"
                v-model="newFolderName"
                class="form-control"
                maxlength="256"
                :aria-label="$t('newFolder')"
                @keydown.enter.prevent="create"
                @keydown.esc.prevent="creating = false"
            />
            <button type="button" class="btn btn-outline-secondary" @click="creating = false">{{ $t("cancel") }}</button>
            <button type="button" class="btn btn-primary" @click="create">{{ $t("create") }}</button>
        </div>

        <div v-if="error" class="alert alert-warning d-flex align-items-center py-2" role="alert">
            <span class="flex-grow-1">{{ $t(error) }}</span>
            <button type="button" class="btn-close" :aria-label="$t('close')" @click="error = undefined"></button>
        </div>

        <!-- the pane: files dropped on it land in the current folder (a read-only pane still takes the drop, so the
             browser never navigates to the file and unloads the form) -->
        <FileDropZone @drop-files="upload">
            <!-- the pane tints while files from the OS are over it (not while a row is dragged inside it); the tint sits on
                 the list, since the surface paints its own background -->
            <div class="rg-surface">
                <div
                    class="entity-list"
                    :class="{ 'rg-accent-bg': filesOver > 0 && !readonly }"
                    @dragenter="hasFiles($event) && filesOver++"
                    @dragleave="hasFiles($event) && filesOver--"
                    @drop.capture="filesOver = 0"
                >
                    <div class="row entity-list__header">
                        <div class="col-auto">
                            <span class="rg-avatar rg-avatar--sm invisible" aria-hidden="true"><Icon name="file" /></span>
                        </div>
                        <div class="col">{{ $t("name") }}</div>
                    </div>
                    <Entry
                        v-for="entry in entries"
                        :key="entry.kind + ':' + (entry.kind === 'file' ? entry.row.$id : entry.path)"
                        :entry="entry"
                        :readonly="readonly"
                        :is-dragging="dragged?.kind === entry.kind && dragged.path === entry.path"
                        @open="open(entry.path)"
                        @rename="rename(entry, $event)"
                        @move="moving = entry"
                        @remove="remove(entry)"
                        @replace="entry.kind === 'file' && triggerReplace(entry.row)"
                        @download="entry.kind === 'file' && download(entry.row)"
                        @dragstart="handleDragStart(entry, $event)"
                        @dragend="handleDragEnd"
                        @drop="handleDrop(entry.path, $event)"
                    >
                        <template v-if="$slots.extra && entry.kind === 'file'" #extra>
                            <slot name="extra" :row="entry.row" :readonly="readonly" :change="sync" />
                        </template>
                    </Entry>
                    <div v-if="!entries.length && readonly" class="entity-list__detail text-center p-3">{{ $t("noResults") }}</div>
                    <div v-if="!readonly" class="entity-list__detail text-center p-3" style="cursor: pointer" @click="triggerUpload()">
                        {{ $t("dropFilesHere", { folder: currentName || $t("files") }) }}
                    </div>
                </div>
            </div>
        </FileDropZone>

        <FolderPicker :is-visible="!!moving" :folders="folders" :entry="moving" :title="$t('moveTo')" @select="moveTo" @close="moving = undefined" />
        <Debug :modelValue="items" />
    </FormSection>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue"
import { FileDropZone, FormSection, Icon } from "@regira/modules/vue/ui"
import { Debug } from "@regira/modules/vue/debug"
import type EntityAttachment from "../data/Entity"
import { useFileManager, type Entry as EntryModel } from "./file-manager"
import Entry from "./Entry.vue"
import FolderPicker from "./FolderPicker.vue"

const emit = defineEmits<{ (e: "update:modelValue", v: Array<EntityAttachment>): void }>()
const props = withDefaults(defineProps<{ modelValue?: Array<EntityAttachment>; readonly?: boolean }>(), { modelValue: () => [] })
defineSlots<{ extra?(props: { row: EntityAttachment; readonly?: boolean; change: () => void }): any }>()

const {
    items,
    sync,
    folders,
    entries,
    breadcrumb,
    error,
    dragged,
    open,
    createFolder,
    upload,
    triggerUpload,
    renameFile,
    renameFolder,
    move,
    toggleRemove,
    toggleRemoveFolder,
    triggerReplace,
    download,
    handleDragStart,
    handleDragEnd,
    handleDrop,
} = useFileManager({ props, emit })

// dragenter/dragleave fire for every child the pointer crosses: count them. Only a drag that carries files counts.
const filesOver = ref(0)
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files")

const currentName = computed(() => breadcrumb.value[breadcrumb.value.length - 1]!.name)

const creating = ref(false)
const newFolderName = ref("")
const newFolderInput = useTemplateRef<HTMLInputElement>("newFolderInput")
async function startCreate() {
    newFolderName.value = ""
    creating.value = true
    await nextTick()
    newFolderInput.value?.focus()
}
function create() {
    if (createFolder(newFolderName.value)) creating.value = false
}

function rename(entry: EntryModel, name: string) {
    if (entry.kind === "file") renameFile(entry.row, name)
    else renameFolder(entry.path, name)
}
function remove(entry: EntryModel) {
    if (entry.kind === "file") toggleRemove(entry.row)
    else toggleRemoveFolder(entry.path)
}

const moving = ref<EntryModel>()
function moveTo(toFolder: string) {
    if (moving.value) move(moving.value, toFolder)
    moving.value = undefined
}
</script>
