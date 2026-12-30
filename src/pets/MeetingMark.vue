<script setup lang="ts">
import type { Ornament } from './choreography'
defineProps<{ mark: Ornament; pixel: boolean }>()
</script>
<template>
  <svg
    class="meeting-mark"
    :class="{ 'pixel-mark': pixel }"
    aria-hidden="true"
    viewBox="0 0 48 48"
    :data-kind="mark.kind"
    :style="{
      width: mark.size + 'px',
      height: mark.size + 'px',
      left: mark.x + 'px',
      top: mark.y + 'px',
      opacity: mark.opacity,
      transform: 'translate(-50%,-50%) rotate(' + (pixel ? 0 : mark.angle) + 'deg)',
    }"
  >
    <g v-if="pixel" shape-rendering="crispEdges" stroke="#fffde3" stroke-width="2.5">
      <path
        v-if="mark.kind === 'nuzzle'"
        d="M5 10H10V5H19V10H28V5H38V10H43V25H38V30H33V35H28V40H20V35H15V30H10V25H5Z"
        fill="#ff476d"
      />
      <path v-else d="M21 3H27V15H33V21H45V27H33V33H27V45H21V33H15V27H3V21H15V15H21Z" fill="#ffc348" />
    </g>
    <g v-else-if="mark.kind === 'nuzzle'" fill="#ff6383" stroke-linejoin="round">
      <path
        d="M24 42C7 31-2 17 8 9Q16 3 24 13Q32 3 40 9C50 17 40 31 24 42Z"
        stroke="#fff8ef"
        stroke-width="3.6"
      />
      <path d="M11.5 18Q12 12 17 13" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" />
      <path fill="#ffcbdb" d="M7 23Q19 37 35 29L24 39Q12 30 7 23" opacity=".5" />
    </g>
    <g v-else-if="mark.kind === 'five'" stroke-linecap="round">
      <path
        d="M24 1V10M6 7L13 14M41 7L35 14M24 38V46M9 39L15 33M40 39L33 33"
        stroke="#ffaf38"
        stroke-width="5"
      />
      <path
        d="M24 1V10M6 7L13 14M41 7L35 14M24 38V46M9 39L15 33M40 39L33 33"
        stroke="#fff8dc"
        stroke-width="3"
      />
      <path d="M24 10Q25 22 37 24Q25 25 24 38Q22 25 11 24Q22 22 24 10" fill="#fff" />
    </g>
    <g v-else>
      <circle cx="24" cy="24" r="20" fill="#ffe492" opacity=".3" />
      <path
        d="M24 2Q27 21 46 24Q27 27 24 46Q21 27 2 24Q21 21 24 2"
        fill="#ffca49"
        stroke="#fff5c9"
        stroke-width="3.2"
        stroke-linejoin="round"
      />
      <circle cx="24" cy="24" r="5.5" fill="#fff" />
      <circle cx="11" cy="11" r="3.4" fill="white" />
      <circle cx="37" cy="37" r="2.7" fill="#fff9da" />
    </g>
  </svg>
</template>
<style scoped>
.meeting-mark {
  position: absolute;
  overflow: visible;
  pointer-events: none;
  filter: drop-shadow(0 2px 2px #a3385742) drop-shadow(0 0 4px #fff8d991);
  z-index: 3;
}
.meeting-mark.pixel-mark {
  filter: drop-shadow(2px 2px 0 #43223380);
}
</style>
