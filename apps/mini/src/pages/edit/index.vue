<script setup lang="ts">
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import Notebook from '../../components/Notebook.vue'
const id = ref(''),
  epoch = ref(0)
onLoad((opts) => {
  if (/^[a-f0-9-]{36}$/.test(opts?.id || '')) id.value = opts!.id
})
onShow(() => {
  epoch.value++
})
</script>
<template><Notebook v-if="epoch && id" :epoch="epoch" :id-key="id" /></template>
