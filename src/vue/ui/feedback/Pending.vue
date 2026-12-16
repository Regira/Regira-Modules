<template>
    <div class="rg-pending bg-body-tertiary text-info">
        <slot name="message">{{ msg }}</slot>
    </div>
</template>

<script setup lang="ts">
withDefaults(
    defineProps<{
        msg: string
    }>(),
    { msg: "Loading..." }
)
</script>
