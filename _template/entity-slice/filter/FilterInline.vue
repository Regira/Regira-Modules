<template>
    <!-- One field: the keywords, then its actions inside the same border (.rg-field, see @regira/modules/theme.css) -->
    <div class="rg-filter-inline">
        <div class="input-group rg-field">
            <input
                v-model.lazy.trim="searchObject.q"
                type="search"
                class="form-control"
                :placeholder="$t('keywords')"
                :aria-label="$t('keywords')"
                @change="handleUpdate"
            />
            <span class="rg-field__actions">
                <IconButton
                    v-show="searchObject.q || filterIsActive"
                    icon="clear"
                    class="btn-outline-secondary"
                    :aria-label="$t('clear')"
                    @click="handleReset"
                />
                <IconButton icon="search" class="btn-outline-primary rg-field__action--accent" :aria-label="$t('search')" @click="handleUpdate" />
                <template v-if="showToggleAdv">
                    <span class="rg-field__divider" aria-hidden="true"></span>
                    <!-- .active while filters apply: a toggle that is on -->
                    <IconButton
                        icon="filter"
                        :aria-label="$t('filter')"
                        :aria-pressed="filterIsActive"
                        :class="filterIsActive ? 'btn-info active' : 'btn-outline-info'"
                        @click="handleToggle"
                    />
                </template>
            </span>
        </div>
        <small v-if="filterIsActive" class="d-none d-sm-inline italic-muted">{{ $t("filtersAreApplied") }}</small>
    </div>
</template>

<script setup lang="ts">
import { IconButton } from "@regira/modules/vue/ui"
import { useFilter, type FilterEmits } from "@regira/modules/vue/entities"
import config from "../config/config"
import SearchObject from "./SearchObject"

interface Emits extends /* @vue-ignore */ FilterEmits<SearchObject> {}
const emit = defineEmits<
    Emits & {
        "update:modelValue": (value: SearchObject) => true
        filter: (value: SearchObject) => true
        "toggle-adv": () => void
        close: () => void
    }
>()

const props = withDefaults(
    defineProps<{
        resultCount?: number
        showToggleAdv?: boolean
    }>(),
    {
        showToggleAdv: config.isComplex,
    }
)
const searchObject = defineModel<SearchObject>({
    default: () => new SearchObject(),
})

const { filterIsActive, handleReset, handleUpdate, handleToggle } = useFilter({
    searchObject,
    emit,
    Constructor: SearchObject,
})
</script>
