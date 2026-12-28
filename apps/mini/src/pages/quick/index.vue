<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import Notebook from '../../components/Notebook.vue'
const epoch = ref(0)
onShow(() => {
  epoch.value++
})
</script>
<template><Notebook v-if="epoch" :epoch="epoch" id-key="" /></template>
