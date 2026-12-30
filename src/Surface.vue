<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { api, on } from './bridge'
import { type Live } from './model'
import Board from './components/Board.vue'
const live = ref<Live>()
onMounted(async () => {
  await on<Live>('desk-refresh', (s) => {
    live.value = s
  })
  live.value = await api.live()
  await nextTick()
})
</script>
<template>
  <Board v-if="live" :scene="live.scene" :monitor="live.monitor" :prefs="live.prefs" />
</template>
