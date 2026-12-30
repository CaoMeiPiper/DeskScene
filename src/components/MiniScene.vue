<script setup lang="ts">
import { computed } from 'vue'
import { type PetSettings, type Panel, type Theme } from '../model'
import { themeCSS, finishFor, darkPanel } from '../themes'
import { layoutToPercent } from '../studio'
import { widgetIcons } from '../icons'
import Landscape from './Landscape.vue'
import PetAvatar from '../pets/PetAvatar.vue'
import { poster, previewSeats } from '../pets/perches'
const props = defineProps<{
  theme: Theme
  panels?: Panel[]
  sample?: boolean
  pets?: PetSettings
}>()
const positions = computed(() => previewSeats(props.pets, props.panels || []))
const css = computed(() => themeCSS(props.theme))
</script>
<template>
  <div
    class="miniscene"
    :style="css"
    :class="[
      'art-' + theme.art,
      'finish-' + finishFor(theme),
      { 'dark-material': darkPanel(theme), noeffects: !theme.motion },
    ]"
  >
    <Landscape :theme="theme" mini />
    <PetAvatar
      v-for="s in positions"
      :key="s.id"
      :breed="s.id"
      :data-companion="s.id"
      :theme="theme"
      still
      class="mini-friend"
      :style="{
        left: (s.x / poster.width) * 100 + '%',
        top: (s.y / poster.height) * 100 + '%',
        width: (s.w / poster.width) * 100 + '%',
        height: (s.h / poster.height) * 100 + '%',
      }"
    />
    <template v-if="!sample">
      <span
        v-for="p in panels"
        :key="p.id"
        class="mini-tile material"
        :style="{
          ...layoutToPercent(p),
          height: p.collapsed ? '6%' : p.h * 100 + '%',
          '--tile-color': p.tint || undefined,
          '--tile-alpha': p.alpha < 0 ? undefined : p.alpha + '%',
        }"
      >
        <component :is="widgetIcons[p.kind]" :size="14" />
      </span>
    </template>
    <template v-else>
      <div class="preview-tile material">
        <b>10:24</b>
        <div class="tiny-day">12 月 29 日　星期二</div>
        <div class="sample-line">
          <i></i>
          <i></i>
          <i></i>
        </div>
      </div>
    </template>
  </div>
</template>
<style scoped>
.miniscene .mini-friend {
  position: absolute;
  z-index: 1;
  filter: none;
}
.miniscene {
  position: relative;
  width: 100%;
  aspect-ratio: 16/9;
  overflow: hidden;
  container-type: inline-size;
  border-radius: 11px;
  isolation: isolate;
  background: var(--sky);
  color: var(--ink);
  font-family: var(--face);
}
.mini-tile,
.preview-tile {
  position: absolute;
  display: grid;
  place-items: center;
  --tile-color: var(--board);
  --tile-alpha: var(--opacity);
  border-radius: min(2cqw, calc(var(--radius) * 0.24));
  overflow: hidden;
}
.mini-tile svg {
  opacity: 0.72;
  width: min(4.7cqw, 60%);
  height: min(4.7cqw, 76%);
}
.preview-tile {
  padding: 5%;
  place-items: start;
  top: 11%;
  left: 6%;
  width: 41%;
  height: 73%;
  border-radius: calc(var(--radius) * 0.55);
  --blur-multiplier: 0.33;
  font-size: 3cqw;
}
.preview-tile b {
  font-weight: 580;
  letter-spacing: -0.05em;
  font-size: 10.5cqw;
  line-height: 1.2;
}
.sample-line {
  display: flex;
  gap: 2.7cqw;
  align-self: end;
}
.sample-line i {
  height: 4.9cqw;
  width: 4.9cqw;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #ffffff90;
  background: var(--tone);
}
.sample-line i:nth-child(2) {
  background: var(--peak);
}
.sample-line i:nth-child(3) {
  background: var(--horizon);
}
</style>
