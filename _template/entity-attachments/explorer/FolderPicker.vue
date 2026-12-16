<template>
    <!-- the keyboard and touch path for a move: every folder, indented; the entry's own folder (and, for a folder,
         the folder itself and what lies below it) cannot be picked -->
    <Teleport to="#modals">
        <component :is="Modal" :is-visible="isVisible" :title="title" :show-footer="false" size="md" @close="emit('close')">
            <div class="list-group list-group-flush">
                <button
                    v-for="option in options"
                    :key="option.path"
                    type="button"
                    class="list-group-item list-group-item-action d-flex align-items-center gap-2"
                    :style="{ paddingInlineStart: `${1 + option.depth * 1.25}rem` }"
                    :disabled="option.disabled"
                    @click="emit('select', option.path)"
                >
                    <span class="rg-avatar rg-avatar--sm" aria-hidden="true"><Icon name="folder" /></span>
                    <span class="text-truncate">{{ option.name || $t("files") }}</span>
                </button>
            </div>
        </component>
    </Teleport>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { Icon, injectModal } from "@regira/modules/vue/ui"
import { isBelow, samePath, splitPath } from "../data/paths"
import type { Entry } from "./file-manager"

const emit = defineEmits<{ (e: "select", folder: string): void; (e: "close"): void }>()
const props = defineProps<{ isVisible: boolean; folders: Array<string>; entry?: Entry; title?: string }>()

const Modal = injectModal() // the app's modal (modalPlugin), DefaultModal by default

const options = computed(() => {
    const from = props.entry ? splitPath(props.entry.path).folder : undefined
    const self = props.entry?.kind === "folder" ? props.entry.path : undefined
    return ["", ...props.folders].map((path) => ({
        path,
        name: splitPath(path).name,
        depth: path ? path.split("/").length : 0,
        disabled: (from != null && samePath(path, from)) || (self != null && (samePath(path, self) || isBelow(path, self))),
    }))
})
</script>
