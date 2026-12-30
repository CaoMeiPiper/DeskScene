<script setup lang="ts">
import { computed, useId } from 'vue'
import type { PetKind, Theme } from '../model'
import { charms, type PetMood } from './companions'
import PetCharm from './PetCharm.vue'
import PixelPet from './PixelPet.vue'
import type { Pose } from './choreography'
import { rigFor } from './gait'
const props = withDefaults(
  defineProps<{ breed: PetKind; theme: Theme; mood?: PetMood; still?: boolean; pose?: Pose }>(),
  {
    mood: 'idle',
  },
)
const token = 'friend-' + useId().replace(/[^a-z0-9-]/gi, '')
const ident = (name: string) => token + '-' + name
const ink = (name: string) => 'url(#' + ident(name) + ')'
const panda = computed(() => props.breed === 'panda')
const bot = computed(() => props.breed === 'bot')
const rig = computed(() =>
  props.pose && !props.still ? rigFor(props.breed, props.pose, props.theme.art === 'pixel') : undefined,
)
const skin = computed(() => {
  const t = props.theme,
    p = charms[t.art]
  return {
    '--pet-ribbon': 'color-mix(in srgb, ' + p.hue + ' 68%, ' + t.accent + ')',
    '--pet-soft': p.light,
    '--pet-lamp': p.glint,
    '--pet-stagger': bot.value ? '185ms' : panda.value ? '90ms' : '0ms',
  }
})
</script>
<template>
  <svg
    viewBox="0 0 160 128"
    class="friend-art"
    :class="[
      'friend-' + breed,
      'pose-' + mood,
      {
        'paint-pixel': theme.art === 'pixel',
        'paint-ink': theme.art === 'ink',
        'pet-still': still || !theme.motion,
        'on-tour': !!rig,
      },
    ]"
    :style="skin"
    :data-charm="theme.art"
    :data-mood="mood"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="ident('cream')" x1="0" y1="0" x2=".35" y2="1">
        <stop stop-color="#fffef5" />
        <stop offset=".58" stop-color="#fff7e9" />
        <stop offset="1" stop-color="#eacdb8" />
      </linearGradient>
      <linearGradient :id="ident('fur')" x1=".37" y1=".1" x2=".54" y2="1">
        <stop :stop-color="panda ? '#ff9850' : '#ffcc80'" />
        <stop offset=".65" :stop-color="panda ? '#db5329' : '#f8a14c'" />
        <stop offset="1" :stop-color="panda ? '#a33825' : '#e9803d'" />
      </linearGradient>
      <linearGradient :id="ident('paws')" x2=".25" y2="1">
        <stop stop-color="#8e4d40" />
        <stop offset="1" stop-color="#422538" />
      </linearGradient>
      <linearGradient :id="ident('metal')" x1=".2" y1="0" x2=".66" y2="1">
        <stop stop-color="#fff" />
        <stop offset=".53" stop-color="#edf8ff" />
        <stop offset=".86" stop-color="#b7cfe3" />
        <stop offset="1" stop-color="#8ca8bf" />
      </linearGradient>
      <linearGradient :id="ident('visor')" x1=".1" y1="0" x2=".5" y2="1">
        <stop stop-color="#435577" />
        <stop offset=".45" stop-color="#1b2c45" />
        <stop offset="1" stop-color="#0c182d" />
      </linearGradient>
      <linearGradient :id="ident('silk')" x1=".04" y1=".1" x2=".89" y2=".72">
        <stop stop-color="var(--pet-soft)" />
        <stop offset=".72" stop-color="var(--pet-ribbon)" />
      </linearGradient>
      <radialGradient :id="ident('shadow')">
        <stop stop-color="#173064" stop-opacity=".31" />
        <stop offset="1" stop-color="#173064" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="ident('blush')">
        <stop stop-color="#f27879" stop-opacity=".77" />
        <stop offset="1" stop-color="#ff9e82" stop-opacity=".18" />
      </radialGradient>
      <path
        :id="ident('cap')"
        d="M29 49Q25 6 36 11Q46 13 59 25Q73 21 90 25Q109 6 117 11Q123 15 119 49C135 71 114 90 75 90S13 75 29 49Z"
      />
      <clipPath :id="ident('mask')"><use :href="'#' + ident('cap')" /></clipPath>
      <path :id="ident('spark')" d="M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7Z" />
    </defs>
    <ellipse
      class="pet-shadow"
      :style="rig?.style.shadow"
      cx="79"
      cy="123"
      rx="62"
      ry="5"
      :fill="ink('shadow')"
    />
    <g class="pet-pose" :style="rig?.style.pose">
      <PixelPet v-if="theme.art === 'pixel'" :breed="breed" :rig="rig" />
      <g
        v-else-if="!bot"
        :stroke="panda ? '#662d2c' : '#744130'"
        stroke-width="2.15"
        stroke-linejoin="round"
        stroke-linecap="round"
      >
        <g class="pet-tail" :style="rig?.style.tail">
          <g v-if="panda">
            <path
              d="M80 104C132 143 166 102 147 72C132 50 107 61 118 82C130 100 120 104 98 91Z"
              :fill="ink('fur')"
            />
            <path
              d="M118 82C110 67 122 57 135 63Q136 76 118 82M124 91Q143 88 151 78L154 92Q145 101 122 99Z"
              fill="#71333b"
              stroke="none"
            />
            <path d="M119 98Q131 103 140 116Q134 120 126 120L107 102Z" fill="#73343b" stroke="none" />
            <path d="M137 67Q146 72 147 78" fill="none" stroke="#ffca79" stroke-width="3" />
          </g>
          <g v-else fill="none">
            <path d="M100 112C137 126 156 101 137 81" stroke-width="21" />
            <path d="M100 112C137 126 156 101 137 81" stroke="#f8a254" stroke-width="17.2" />
            <path d="M124 108L130 115m11-18 5 2" stroke="#d47137" stroke-width="5.8" />
            <path d="M141 86L137 81" stroke="#ffefd4" stroke-width="17" />
          </g>
        </g>
        <g v-if="rig?.opacity" :opacity="rig.opacity">
          <g v-for="(leg, i) in rig.rear" :key="i">
            <path :d="leg.curve" stroke-width="20" fill="none" />
            <path :d="leg.curve" stroke-width="16" :stroke="panda ? '#683031' : '#dd8241'" fill="none" />
            <ellipse :cx="leg.x" :cy="leg.y + 1" rx="11.5" ry="8" :fill="ink(panda ? 'paws' : 'cream')" />
          </g>
        </g>
        <g class="pet-bob" :style="rig?.style.body">
          <path
            d="M47 75C30 90 19 122 46 123H105C126 122 123 93 103 75Z"
            :fill="ink(panda ? 'paws' : 'fur')"
          />
          <path
            d="M54 90Q44 108 53 121H99Q109 103 94 88Z"
            :fill="ink(panda ? 'fur' : 'cream')"
            stroke="none"
          />
          <path
            d="M42 77Q33 91 49 96Q73 104 101 96Q117 92 108 77Z"
            :stroke="panda ? '#642f26' : '#5b4550'"
            :fill="ink('silk')"
          />
          <path d="M46 90Q65 98 98 91" fill="none" stroke="#fff" opacity=".36" stroke-width="2" />
          <circle
            cx="75"
            cy="100"
            r="6.2"
            :fill="panda ? '#f4cd70' : '#fbc25b'"
            stroke="#985626"
            stroke-width="1.5"
          />
          <path d="M71 99H79M75 100V104" stroke="#ae692d" stroke-width="1.4" />
          <g class="pet-head" :style="rig?.style.head">
            <template v-if="panda">
              <g
                v-for="mirror in [false, true]"
                :key="String(mirror)"
                :transform="mirror ? 'translate(150 0) scale(-1 1)' : ''"
              >
                <g class="pet-ear">
                  <path d="M24 49Q7 30 14 16Q24 4 51 27L48 46Z" :fill="ink('cream')" />
                  <path
                    d="M27 44Q14 26 20 21Q23 17 42 31L37 41Z"
                    fill="#663435"
                    stroke="#ecb18c"
                    stroke-width="2"
                  />
                </g>
              </g>
              <path
                d="M21 49C29 20 55 18 66 19L62 13Q73 14 78 19L84 13L86 19Q121 20 129 49L136 55L132 58L138 68Q114 94 75 93C45 94 25 84 12 68L18 58L14 55Z"
                :fill="ink('fur')"
              />
              <g
                v-for="mirror in [false, true]"
                :key="'patch' + mirror"
                :transform="mirror ? 'translate(150 0) scale(-1 1)' : ''"
                stroke="none"
              >
                <path d="M18 67Q32 49 44 47Q55 47 64 62L77 65V91Q43 94 18 67" :fill="ink('cream')" />
                <path d="M36 67Q40 48 52 49Q64 51 60 62Q58 74 49 84Q37 80 36 67" fill="#803733" />
                <path d="M38 40Q47 28 57 38Q60 43 52 43Q35 48 38 40" fill="#fff4dc" />
                <ellipse cx="28" cy="68" rx="8" ry="4" :fill="ink('blush')" />
              </g>
              <ellipse cx="75" cy="75" rx="20" ry="13.9" :fill="ink('cream')" stroke="none" />
            </template>
            <template v-else>
              <use :href="'#' + ident('cap')" :fill="ink('cream')" />
              <g :clip-path="ink('mask')" stroke="none">
                <path
                  d="M22 68C57 52 56 24 75 18L21 0ZM82 20Q105 24 103 36Q107 56 125 52L128 0Z"
                  :fill="ink('fur')"
                />
                <path
                  d="M42 38L50 28M55 32L61 23M90 22L95 30M101 20L110 28"
                  fill="none"
                  stroke="#df7934"
                  stroke-width="4.6"
                />
              </g>
              <path
                class="pet-ear"
                d="M34 41Q30 13 36 16Q41 17 53 28Q43 32 34 41Z"
                fill="#f99d8c"
                stroke="#da7a58"
                stroke-width="1.3"
              />
              <path
                class="pet-ear pet-near-ear"
                d="M97 28Q113 10 115 19L115 40Q108 33 97 28"
                fill="#f99d8c"
                stroke="#da7a58"
                stroke-width="1.3"
              />
              <path
                d="M35 64L19 62M35 69L21 73M113 64L130 62M113 69L128 73"
                stroke-width="1.55"
                stroke="#754437"
              />
              <ellipse cx="40" cy="68" rx="10" ry="5.8" :fill="ink('blush')" stroke="none" />
              <ellipse cx="110" cy="68" rx="10" ry="5.8" :fill="ink('blush')" stroke="none" />
            </template>
            <g class="pet-open" :style="rig?.style.open" stroke="none">
              <g class="pet-sight" :style="rig?.style.eyes">
                <g class="pet-eyes">
                  <g
                    v-for="x in panda ? [50, 100] : [52, 98]"
                    :key="x"
                    :transform="'translate(' + x + ' ' + (panda ? 60 : 56) + ')'"
                  >
                    <ellipse rx="6.8" ry="8.6" fill="#332534" />
                    <ellipse cy="4" rx="4.5" ry="3" fill="#653929" />
                    <circle cx="-2.2" cy="-3.2" r="2.5" fill="#fff" />
                    <circle cx="2.7" cy="1" r="1.1" fill="#ffeaba" />
                  </g>
                </g>
              </g>
            </g>
            <path
              class="pet-asleep"
              :style="rig?.style.asleep"
              :transform="panda ? 'translate(0 3)' : ''"
              stroke="#472b2f"
              fill="none"
              stroke-width="3.1"
              d="M43 57q8 7 17 0M90 57q8 7 17 0"
            />
            <g :transform="panda ? 'translate(0 5)' : ''">
              <path
                d="M70 63Q75 60 80 63Q78 68 75 68Q72 68 70 63"
                :fill="panda ? '#4c2732' : '#d3786a'"
                stroke="none"
              />
              <path d="M75 67v2m-8 0q4 7 8 0q4 7 8 0" stroke-width="1.95" fill="none" stroke="#643736" />
            </g>
            <g :transform="panda ? 'translate(119 33) rotate(17)' : 'translate(109 35) rotate(13)'">
              <PetCharm :key="theme.art" :art="theme.art" />
            </g>
          </g>
        </g>
        <g
          v-if="rig && (rig.opacity || rig.reach || pose?.air)"
          :opacity="Math.max(rig.opacity, rig.reach, pose?.air || 0)"
        >
          <g v-for="(leg, i) in rig.front" :key="i">
            <path :d="leg.curve" stroke-width="20" fill="none" />
            <path :d="leg.curve" stroke-width="16.5" :stroke="panda ? '#713833' : '#ffefd4'" fill="none" />
          </g>
        </g>
        <g v-for="(x, i) in [51, 98]" :key="x" :transform="'translate(' + x + ' 116)'">
          <g :class="i ? 'pet-right' : 'pet-left'" :style="rig?.style.paws[i]">
            <path
              d="M-13 1Q-12-10 0-10Q13-10 13 2Q13 10 0 10Q-13 10-13 1Z"
              :fill="ink(panda ? 'paws' : 'cream')"
            />
            <path d="M-4 5V9M3 5V9" stroke-width="1.3" :stroke="panda ? '#ca7c68' : '#b98675'" />
            <g class="pet-pad" :style="rig?.style.pads[i]" fill="#ffa493" stroke="none">
              <ellipse cy="3" rx="5" ry="3.4" />
              <circle v-for="c in [-5, 0, 5]" :key="c" :cx="c" cy="-3" r="1.9" />
            </g>
          </g>
        </g>
      </g>
      <g
        v-else
        class="pet-machine"
        stroke="#28425a"
        stroke-width="2.1"
        stroke-linejoin="round"
        stroke-linecap="round"
      >
        <g v-if="rig" stroke="none" class="jet" :style="rig?.style.jet" opacity=".75">
          <ellipse cx="77" cy="120" rx="17" ry="4" :fill="ink('silk')" />
          <path d="M66 114 L70 125 Q76 132 84 125 L88 114Z" fill="var(--pet-lamp)" />
          <path d="M70 115 L74 123 Q77 126 80 123 L84 115Z" fill="#fff" />
        </g>
        <g v-if="rig?.reach" :opacity="rig.reach" fill="none">
          <g v-for="(hand, i) in rig.front" :key="i">
            <path :d="hand.curve" stroke-width="12" />
            <path :d="hand.curve" stroke-width="7.5" stroke="#aecbdc" />
          </g>
        </g>
        <g class="pet-bob" :style="rig?.style.body">
          <path d="M52 82C40 89 44 118 58 120L94 120C111 118 116 90 101 82Z" :fill="ink('metal')" />
          <path d="M62 111H91Q94 119 88 124H66Q59 120 62 111" :fill="ink('visor')" />
          <path class="pet-charge" d="M66 121H87" stroke="var(--pet-lamp)" stroke-width="3" />
          <g class="pet-head" :style="rig?.style.head">
            <g class="pet-ear sensor" :style="rig?.style.sensor">
              <path d="M77 30V13" stroke-width="5" />
              <circle cx="77" cy="11" r="6.3" :fill="ink('silk')" />
              <circle class="pet-charge" cx="76" cy="10" r="3.6" fill="var(--pet-lamp)" stroke="none" />
            </g>
            <path d="M22 48Q10 45 10 59Q8 77 25 73M133 48Q145 46 145 60Q146 76 131 73" :fill="ink('silk')" />
            <path
              d="M20 57C20 26 40 22 77 22Q135 20 135 57C135 82 123 92 77 92Q19 93 20 57"
              :fill="ink('metal')"
            />
            <path d="M30 58C30 40 39 34 77 34Q125 33 125 58Q126 83 77 82Q30 84 30 58" :fill="ink('visor')" />
            <path
              v-if="mood === 'scan'"
              class="scan-lens"
              d="M42 58Q72 53 112 58"
              stroke="var(--pet-lamp)"
              stroke-width="2.5"
              opacity=".45"
              fill="none"
            />
            <path d="M36 54Q37 39 67 39" stroke-width="3.5" stroke="#90bde3" opacity=".45" fill="none" />
            <g stroke="none" class="pet-open" :style="rig?.style.open">
              <g class="pet-sight" :style="rig?.style.eyes">
                <g class="pet-eyes">
                  <rect
                    v-for="x in [52, 93]"
                    :key="x"
                    :x="x"
                    y="47"
                    width="10"
                    height="18"
                    rx="5"
                    fill="var(--pet-lamp)"
                  />
                  <rect
                    v-for="x in [54, 95]"
                    :key="x"
                    :x="x"
                    y="48"
                    width="5"
                    height="9"
                    rx="3"
                    fill="#f1fffb"
                  />
                </g>
              </g>
            </g>
            <path
              class="pet-asleep"
              :style="rig?.style.asleep"
              stroke="var(--pet-lamp)"
              d="M49 60Q57 66 65 60M90 60Q98 66 106 60"
              stroke-width="3.2"
              fill="none"
            />
            <path d="M71 65Q77 72 84 65" fill="none" stroke="var(--pet-lamp)" stroke-width="2.6" />
            <path d="M45 67H52M103 67H110" stroke="#ff99a3" stroke-width="3.4" />
            <g transform="translate(124 31) scale(.91)"><PetCharm :key="theme.art" :art="theme.art" /></g>
          </g>
          <g transform="translate(39 100) rotate(24)">
            <g class="pet-left" :style="rig?.style.paws[0]">
              <rect x="-8" y="-11" width="15" height="25" rx="7.4" :fill="ink('metal')" />
              <path d="M-4 6H3" stroke="var(--pet-ribbon)" stroke-width="3" />
            </g>
          </g>
          <g transform="translate(116 100) rotate(-24)">
            <g class="pet-right" :style="rig?.style.paws[1]">
              <rect x="-8" y="-11" width="15" height="25" rx="7.4" :fill="ink('metal')" />
              <path d="M-4 6H3" stroke="var(--pet-ribbon)" stroke-width="3" />
            </g>
          </g>
          <rect x="64" y="96" width="26" height="11" rx="5.5" :fill="ink('silk')" />
          <path class="pet-charge" d="M70 101.5H84" stroke="var(--pet-lamp)" stroke-width="3.5" />
        </g>
      </g>
    </g>
    <g
      class="pet-fx"
      fill="var(--pet-lamp)"
      stroke="#fff"
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <g v-if="mood === 'sleep'" class="pet-zzz">
        <path
          d="M126 32H134L126 40H134M135 17H146L135 27H146"
          stroke="#364566"
          opacity=".28"
          stroke-width="6"
          fill="none"
        />
        <path d="M126 32H134L126 40H134M135 17H146L135 27H146" stroke-width="3.5" fill="none" />
      </g>
      <path
        v-else-if="mood === 'happy' || mood === 'greet'"
        class="pet-love"
        d="M36 24C11 9 31 0 36 11C43 0 61 10 36 24Z"
        fill="#ff557e"
        stroke="#ffe3ec"
      />
      <g v-else-if="mood === 'dance'" fill="var(--pet-soft)" class="pet-notes">
        <path
          d="M135 10V29C132 26 123 29 124 34S139 39 139 30V17L150 14V25C146 23 139 26 140 31S154 35 154 26V5Z"
        />
        <path d="M11 32V17Q18 24 22 20L21 14L8 8V29C0 28-2 35 2 37Q10 39 11 32Z" />
      </g>
      <g v-else-if="mood === 'cheer' || mood === 'play' || mood === 'wake'" class="pet-stars">
        <use :href="'#' + ident('spark')" transform="translate(12 37) scale(1.3)" />
        <use :href="'#' + ident('spark')" transform="translate(145 22) scale(1.5)" />
        <use :href="'#' + ident('spark')" transform="translate(123 5)" />
      </g>
      <g v-else-if="mood === 'think'" class="pet-thought">
        <circle cx="130" cy="33" r="3.5" />
        <circle cx="140" cy="21" r="6" />
        <circle cx="148" cy="6" r="7" />
      </g>
      <g v-else-if="mood === 'scan'" stroke="var(--pet-lamp)" fill="none" stroke-width="3.5" class="pet-scan">
        <path d="M3 35V22H16M144 22H157V35M3 93V106H16M144 106H157V93" />
      </g>
    </g>
  </svg>
</template>
<style src="./avatar.css"></style>
