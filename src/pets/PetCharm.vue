<script setup lang="ts">
import type { Wallpaper } from '../model'
defineProps<{ art: Wallpaper }>()
</script>
<template>
  <g class="pet-charm" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.45">
    <g v-if="art === 'forest'" stroke="#265e3c">
      <path d="M1 3Q-1-7 5-17" fill="none" stroke-width="2.7" />
      <path d="M1-9Q-12-5-14-19Q-1-21 1-9" fill="#9fd964" />
      <path d="M2-12Q1-25 17-24Q16-10 2-12" fill="#72c980" />
      <path d="M-1-10L-8-15M4-13L11-19" stroke="#e2ff9e" fill="none" />
    </g>
    <g v-else-if="art === 'sakura'">
      <g v-for="i in 5" :key="i" :transform="'rotate(' + 72 * i + ')'">
        <path
          d="M0 2Q-10-7-5-12Q-2-14 0-11Q2-14 5-12Q10-7 0 2"
          fill="#ffcade"
          stroke="#a9365a"
          stroke-width="1.05"
        />
        <path d="M0-1L1-8" stroke="#fc8fb1" />
      </g>
      <circle r="4.2" fill="#ffe78e" stroke="#b9714e" />
    </g>
    <g v-else-if="art === 'night'">
      <path d="M2-13A12 12 0 1 0 11 5Q-5 8 2-13" fill="#ffe695" stroke="#8c5e41" />
      <path d="M8-13L10-9 14-7 10-5 8-1 6-5 2-7 6-9Z" fill="#fffbd8" />
    </g>
    <g v-else-if="art === 'grid'">
      <path d="M-4-13H10L2-3H11L-6 14 -2 3H-10Z" fill="#8efcfa" stroke="#5523a2" stroke-width="2.5" />
      <path d="M-2-10H5L0-5" fill="none" stroke="white" />
    </g>
    <g v-else-if="art === 'plain'">
      <path d="M-13-5L14-12 4 11 -3 2 -10 7 -9 0Z" fill="#fff9e9" stroke="#3f665d" />
      <path d="M-3 2L14-12 -9 0 -10 7Z" fill="#8eb19d" stroke="#3f665d" />
    </g>
    <g v-else-if="art === 'ink'" fill="#254a43">
      <path d="M-10 9Q-5-6 10-17" stroke="#32534b" fill="none" stroke-width="2.6" />
      <path d="M-3-3Q-11-11-4-21Q0-13-3-3M1-7Q11-14 21-7Q9-5 1-7M-6 4Q4-5 13 4Q4 6-6 4" />
      <circle cx="-8" cy="7" r="4" fill="#be392f" stroke="#ffcda9" />
    </g>
    <g v-else-if="art === 'dunes'">
      <path d="M-15 3Q0-11 15 3Q22 7 16 9Q-1 12-16 9Q-23 7-15 3" fill="#f7c676" stroke="#925c39" />
      <path d="M-12 5L-9-7Q0-16 9-7L12 5Z" fill="#ffe2a5" stroke="#925c39" />
      <path d="M-10 0Q0 2 10 0L11 5Q0 7-11 5Z" fill="#bc5b36" />
    </g>
    <g v-else-if="art === 'lake'">
      <path
        v-for="i in 8"
        :key="i"
        :transform="'rotate(' + i * 45 + ')'"
        d="M0-10V-13"
        stroke="#a4562e"
        stroke-width="2.8"
      />
      <circle r="8.5" fill="#ffe384" stroke="#b75b2c" />
      <path d="M-6-1Q-4-6 0-6" stroke="#fffad4" fill="none" stroke-width="2.4" />
    </g>
    <g v-else-if="art === 'orbit'" transform="rotate(-21)">
      <ellipse rx="17" ry="5" fill="none" stroke="#aefef6" stroke-width="2.7" />
      <circle r="10" stroke="#12546a" fill="#4cc1c2" />
      <path d="M-7-3Q-5-8 1-7" fill="none" stroke="#befdfa" stroke-width="2.5" />
      <path d="M-17 0A17 5 0 0 0 17 0" stroke="#ddffed" stroke-width="2.7" fill="none" />
    </g>
    <g v-else>
      <path d="M-7-8H7L12-2 0 11 -12-2Z" stroke="#3065a4" fill="#4be5ff" />
      <path d="M-7-8H7L12-2H-12Z" fill="#dffeff" />
      <path d="M-5-2H6L0 11Z" fill="#8cacff" />
      <path d="M0-8L-5-2 0 10 6-2Z" fill="#f6ffff" opacity=".78" />
    </g>
  </g>
</template>
