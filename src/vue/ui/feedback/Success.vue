<template>
    <div class="rg-success text-bg-success">
        <slot name="message">{{ msg }}</slot>
    </div>
</template>

<script setup lang="ts">
withDefaults(
    defineProps<{
        msg: string
    }>(),
    { msg: "Success!" }
)
</script>
