<script setup lang="ts">
import { computed } from 'vue'
import { darkTheme, lightTheme, NConfigProvider, NMessageProvider, useOsTheme } from 'naive-ui'
import AppPage from './AppPage.vue'

const osTheme = useOsTheme()
const theme = computed(() => (osTheme.value === 'dark' ? darkTheme : lightTheme))
</script>

<template>
  <NConfigProvider :theme="theme">
    <NMessageProvider>
      <AppPage />
    </NMessageProvider>
  </NConfigProvider>
</template>

<style scoped></style>
