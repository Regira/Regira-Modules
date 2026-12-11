<template>
    <div
        class="rg-file-drop-zone"
        @dragenter="handleDragEnter"
        @dragover="handleDragOver"
        @dragleave="handleDragLeave"
        @drop.capture="reset"
        @drop="handleDrop"
    >
        <slot :isDropping="isDropping"></slot>
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue"
import type { FileDropZoneEmits, FileDropZoneSlots } from "@regira/modules/vue/ui"

const emit = defineEmits<FileDropZoneEmits>()
defineSlots<FileDropZoneSlots>()

const isDropping = ref<boolean>()
// dragenter and dragleave fire for every child the pointer crosses: count them, so the zone stays lit until the
// drag really leaves it
let depth = 0

// only a drag that carries files is the zone's: a row dragged inside it neither lights it nor drops on it
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files")

function handleDragEnter(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    depth++
    isDropping.value = true
}
function handleDragOver(e: DragEvent) {
    if (hasFiles(e)) e.preventDefault()
}
function handleDragLeave(e: DragEvent) {
    if (!hasFiles(e) || depth === 0) return
    if (--depth === 0) isDropping.value = false
}
// in the capture phase, so a child that handles the drop and stops it still leaves the zone unlit
function reset() {
    depth = 0
    isDropping.value = false
}
// every drop that reaches the zone is cancelled, so the browser never opens a dropped file in place of the page
function handleDrop(e: DragEvent) {
    e.preventDefault()
    if (hasFiles(e)) emit("drop-files", [...e.dataTransfer!.files])
}

defineExpose({
    isDropping,
})
</script>
