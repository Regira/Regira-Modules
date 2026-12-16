<script setup lang="ts">
import { useConfig } from "@/app-config"

const { title } = useConfig()
const year = new Date().getFullYear()
</script>
<template>
    <div class="d-flex justify-content-between w-100 py-2 text-body-secondary">
        <span>&copy; {{ year }} {{ $tm(title) }}</span>
    </div>
</template>
