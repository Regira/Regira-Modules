<template>
    <small class="rg-form-label form-text text-body-secondary" :class="autoHide ? 'd-none d-md-inline' : 'd-inline'">{{ label }}</small>
</template>

<script setup lang="ts">
import { formLabelDefaults, type FormLabelProps } from "@regira/modules/vue/ui"

withDefaults(defineProps<FormLabelProps>(), { ...formLabelDefaults })
</script>
