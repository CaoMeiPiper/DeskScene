<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { wallpaper } from '../bridge'
import { type Theme } from '../model'
import { themeCSS } from '../themes'
import { ranges, stars, flashes, reflection, city, pixels, blooms, petals } from '../artwork'
const props = defineProps<{ theme: Theme; mini?: boolean }>()
const small = computed(() => props.mini)
const seed = 'ds' + useId().replace(/[^a-zA-Z0-9]/g, '')
const link = (name: string) => 'url(#' + seed + name + ')'
const image = ref('')
const element = ref<HTMLElement>()
defineExpose({ element, image })
watch(
  () => props.theme.image,
  async (id, _, cancel) => {
    let stopped = false
    cancel(() => (stopped = true))
    image.value = ''
    if (id)
      try {
        const src = await wallpaper(id)
        if (!stopped) image.value = src
      } catch {
        /* Keep the built-in drawing if the local file is unavailable. */
      }
  },
  { immediate: true },
)
const art = computed(() => props.theme.art)
const celestial = computed(() => ['night', 'orbit', 'grid'].includes(art.value))
const night = computed(() => art.value === 'night')
const lake = computed(() => art.value === 'lake')
const skyPosition = computed(() => (art.value === 'night' ? 0.71 : art.value === 'lake' ? 0.47 : 0.54))
</script>
<template>
  <div
    ref="element"
    class="landscape"
    :style="themeCSS(theme)"
    :class="[art, { mini: small, photo: image }]"
    aria-hidden="true"
  >
    <img v-if="image" :src="image" alt="" />
    <svg
      v-else
      viewBox="0 0 1200 680"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient :id="seed + 'sky'" x2="0" y2="1">
          <stop stop-color="var(--sky)" />
          <stop :offset="skyPosition" stop-color="var(--haze)" />
          <stop offset=".86" stop-color="var(--horizon)" />
        </linearGradient>
        <radialGradient :id="seed + 'glow'">
          <stop stop-color="#fff9bd" stop-opacity=".86" />
          <stop offset=".43" stop-color="var(--horizon)" stop-opacity=".42" />
          <stop offset="1" stop-color="var(--horizon)" stop-opacity="0" />
        </radialGradient>
        <radialGradient :id="seed + 'mist'">
          <stop stop-color="var(--horizon)" stop-opacity=".91" />
          <stop offset="1" stop-color="var(--horizon)" stop-opacity="0" />
        </radialGradient>
        <linearGradient :id="seed + 'ridge'" x2=".14" y2="1">
          <stop stop-color="var(--peak)" />
          <stop offset="1" stop-color="var(--horizon)" />
        </linearGradient>
        <linearGradient :id="seed + 'shadow'" x2="0" y2="1">
          <stop stop-color="var(--peak)" />
          <stop offset="1" stop-color="var(--foot)" />
        </linearGradient>
        <linearGradient v-if="!celestial" :id="seed + 'lake'" x2=".035" y2="1">
          <stop stop-color="var(--horizon)" />
          <stop offset=".22" stop-color="var(--haze)" />
          <stop offset=".69" stop-color="var(--peak)" />
          <stop offset="1" stop-color="var(--foot)" />
        </linearGradient>
        <linearGradient :id="seed + 'sun'" x2="0" y2="1">
          <stop stop-color="#ffffed" />
          <stop offset="1" stop-color="var(--horizon)" />
        </linearGradient>
        <path
          :id="seed + 'birds'"
          d="M17 28q11-1 17 6 7-9 16-11M63 7q7-1 12 4 5-6 11-7M68 49q6-1 11 4 4-5 10-6"
          fill="none"
          stroke="var(--foot)"
          stroke-width="2.2"
          stroke-linecap="round"
        />
        <g :id="seed + 'boat'">
          <path d="M0 37q18 2 36 0l-6 4H5Z" fill="var(--foot)" />
          <path d="M6 35L20 3v32ZM22 14l11 21H22Z" fill="#fffae3" />
          <path d="M20 2v37" stroke="var(--foot)" stroke-width=".9" />
          <path d="M1 42h38m-32 2h21m-14 3h11" stroke="var(--foot)" stroke-width=".85" opacity=".57" />
        </g>
        <g v-if="celestial">
          <radialGradient :id="seed + 'moonGlow'">
            <stop stop-color="#d4f3ff" stop-opacity=".63" />
            <stop offset=".26" stop-color="#bde4ff" stop-opacity=".23" />
            <stop offset="1" stop-color="#71abff" stop-opacity="0" />
          </radialGradient>
          <linearGradient :id="seed + 'comet'" x2="1" y2="0">
            <stop stop-color="#fff" />
            <stop offset="1" stop-color="#d9fcff" stop-opacity="0" />
          </linearGradient>
          <path :id="seed + 'glint'" d="M0-7Q.7-1 1.3-1L6 0 1.2 1 0 7-1.2 1-6 0-1.1-1Z" />
        </g>
      </defs>
      <path d="M0 0H1200V680H0Z" :fill="link('sky')" />
      <g v-if="celestial" fill="#fff">
        <path v-if="!small" :d="stars[0]" opacity=".44" />
        <path :d="stars[1]" opacity=".67" />
        <path :d="stars[2]" opacity=".87" />
        <use
          v-for="([x, y, s], i) in flashes"
          :key="i"
          :href="'#' + seed + 'glint'"
          :transform="'translate(' + x + ' ' + y + ') scale(' + s + ')'"
          :opacity="i % 3 === 0 ? 0.88 : 0.5"
        />
      </g>

      <g v-if="lake">
        <ellipse cx="634" cy="306" rx="478" ry="340" :fill="link('glow')" />
        <g fill="#fff2da" opacity=".29">
          <path d="M-5 109Q180 106 362 152T756 192Q536 211 295 158T-5 139Z" />
          <path d="M1210 88Q989 109 856 175T601 236Q784 231 879 190T1210 119Z" />
          <path d="M278 235q115-22 311 11-145-13-311-11M544 131q79-11 139-9t138-15q-29 12-79 17t-80 3Z" />
        </g>
        <circle cx="635" cy="279" r="71" :fill="link('sun')" />
        <path d="M255 269Q534 267 620 279T903 274Q766 297 595 281T255 269Z" fill="#fff0d2" opacity=".42" />
        <use :href="'#' + seed + 'birds'" transform="translate(423 166) scale(.86)" opacity=".78" />
        <path :d="ranges.lake[0]" :fill="link('ridge')" opacity=".59" />
        <path :d="ranges.lake[1]" :fill="link('shadow')" opacity=".75" />
        <ellipse cx="630" cy="399" rx="544" ry="83" :fill="link('mist')" opacity=".52" />
        <path :d="ranges.lake[2]" fill="var(--foot)" opacity=".37" />
        <path :d="ranges.lake[3]" fill="var(--foot)" opacity=".7" />
        <path d="M0 450H1200V700H0Z" :fill="link('lake')" />
        <path d="M180 450L563 477 714 472 1010 450" fill="var(--peak)" opacity=".23" />
        <ellipse cx="635" cy="452" rx="113" ry="261" :fill="link('glow')" opacity=".7" />
        <g stroke="#fffbd9" stroke-linecap="round">
          <path
            v-for="(d, j) in reflection"
            :key="j"
            :d="d"
            :opacity="[0.91, 0.51, 0.33][j]"
            :stroke-width="j === 0 ? 1.7 : 1.1"
          />
        </g>
        <defs>
          <clipPath :id="seed + 'banks'">
            <path d="M0 0H1200V480H734L730 477 734 452H530V475L510 482H0Z" />
          </clipPath>
        </defs>
        <g :clip-path="link('banks')" fill="var(--foot)" opacity=".92">
          <path :d="ranges.hills" />
          <path v-if="!small" :d="ranges.grove" />
        </g>
        <path
          d="M0 482L530 482 480 491 290 516 0 563ZM1200 480L727 480 779 496 944 532 1200 578Z"
          fill="var(--foot)"
          opacity=".44"
        />
        <path
          d="M0 411L248 460 384 466 549 482H438L241 504 0 575ZM1200 413L888 451 795 469 710 480H810L1010 509 1200 544Z"
          fill="var(--foot)"
        />
        <use :href="'#' + seed + 'boat'" transform="translate(568 486) scale(.87)" />
        <g fill="var(--foot)">
          <path :d="ranges.mist[5]" />
          <path v-if="!small" :d="ranges.pines[2]" />
        </g>
      </g>
      <g v-else-if="art === 'forest'">
        <ellipse cx="596" cy="262" rx="483" ry="316" :fill="link('glow')" />
        <circle cx="631" cy="238" r="55" fill="#ffffec" opacity=".89" />
        <path :d="ranges.mist[0]" :fill="link('ridge')" opacity=".39" />
        <path :d="ranges.mist[1]" :fill="link('shadow')" opacity=".48" />
        <ellipse cx="673" cy="340" rx="656" ry="102" :fill="link('mist')" />
        <path :d="ranges.mist[2]" :fill="link('shadow')" opacity=".83" />
        <g :fill="link('mist')">
          <ellipse cx="481" cy="452" rx="558" ry="86" />
          <ellipse cx="1040" cy="403" rx="380" ry="46" opacity=".6" />
          <ellipse cx="119" cy="339" rx="470" ry="35" opacity=".62" />
        </g>
        <g fill="var(--foot)" opacity=".68">
          <path :d="ranges.mist[3]" />
          <path v-if="!small" :d="ranges.pines[0]" />
        </g>
        <ellipse cx="721" cy="557" rx="582" ry="103" :fill="link('mist')" opacity=".72" />
        <g fill="var(--foot)" opacity=".86">
          <path :d="ranges.mist[4]" />
          <path v-if="!small" :d="ranges.pines[1]" />
        </g>
        <ellipse cx="490" cy="656" rx="648" ry="89" :fill="link('mist')" opacity=".33" />
        <g fill="var(--foot)">
          <path :d="ranges.mist[5]" />
          <path v-if="!small" :d="ranges.pines[2]" />
        </g>
        <use :href="'#' + seed + 'birds'" transform="translate(756 195) scale(.68)" opacity=".72" />
        <g v-if="!small" opacity=".26" :fill="link('mist')">
          <ellipse
            v-for="i in 5"
            :key="i"
            :cx="480 + i * 72"
            cy="217"
            rx="24"
            ry="529"
            transform="rotate(38 595 200)"
          />
        </g>
      </g>
      <g v-else-if="night">
        <defs>
          <linearGradient :id="seed + 'halo'" x2="0" y2="1">
            <stop stop-color="#2364ed" stop-opacity="0" />
            <stop offset=".65" stop-color="#8183ff" stop-opacity=".37" />
            <stop offset="1" stop-color="#62fff4" stop-opacity=".82" />
          </linearGradient>
          <mask :id="seed + 'lunar'">
            <rect width="1200" height="680" fill="white" />
            <circle cx="672" cy="107" r="49" fill="black" />
          </mask>
        </defs>
        <path
          d="M0 0H1200V25Q1050 145 910 134T655 181C421 297 213 78 0 255Z"
          :fill="link('halo')"
          opacity=".45"
        />
        <path
          d="M0 0H1200V87Q1082 203 854 164C633 135 628 337 344 233Q168 164 0 332Z"
          :fill="link('halo')"
          opacity=".26"
        />
        <ellipse cx="641" cy="137" rx="167" ry="147" :fill="link('moonGlow')" />
        <circle cx="643" cy="132" r="43" :mask="link('lunar')" fill="#fff8d7" />
        <path d="M447 136l108-61-107 63ZM806 83l58-41-56 42Z" :fill="link('comet')" />
        <ellipse cx="618" cy="415" rx="599" ry="213" :fill="link('mist')" />
        <path :d="ranges.snow" :fill="link('shadow')" />
        <path
          d="M403 359L555 223 537 274 492 308 503 285 446 343ZM587 283L665 214 693 246 659 231 646 273 631 262 573 311ZM697 248L803 343 749 309Z"
          fill="#fbeaff"
          opacity=".65"
        />
        <path
          d="M0 391L163 280 395 412 520 357 790 427 967 326 1200 282V680H0Z"
          fill="var(--sky)"
          opacity=".48"
        />
        <path d="M0 461H1200V680H0Z" :fill="link('shadow')" />
        <path :d="reflection[1]" stroke="#bbddff" opacity=".6" stroke-width="1.5" />
        <g fill="var(--foot)" opacity=".77">
          <path :d="ranges.mist[3]" />
          <path v-if="!small" :d="ranges.pines[0]" />
        </g>
        <g fill="var(--sky)">
          <path :d="ranges.mist[4]" />
          <path v-if="!small" :d="ranges.pines[1]" />
        </g>
        <g fill="#040b21">
          <path :d="ranges.mist[5]" />
          <path v-if="!small" :d="ranges.pines[2]" />
        </g>
        <g transform="translate(699 527)">
          <path d="M-6 24L22-7 54 24H46V56H0V24Z" fill="#090e22" />
          <path d="M-6 24L22-7 54 24" fill="none" stroke="#9cb6e9" stroke-width="3" />
          <circle cx="22" cy="29" r="40" :fill="link('glow')" opacity=".36" />
          <path d="M12 27h8v10h-8Zm11 0h8v10h-8Z" fill="#ffd988" />
        </g>
      </g>
      <g v-else-if="art === 'aurora'">
        <defs>
          <linearGradient :id="seed + 'prism'" x1=".15" y1=".1" x2="1" y2=".88">
            <stop stop-color="var(--sky)" />
            <stop offset=".34" stop-color="var(--peak)" />
            <stop offset=".64" stop-color="var(--horizon)" />
            <stop offset=".95" stop-color="var(--haze)" />
          </linearGradient>
          <linearGradient :id="seed + 'ribbon'" x1=".33" y1="0" x2=".68" y2=".91">
            <stop stop-color="#fff" stop-opacity=".26" />
            <stop offset=".35" stop-color="var(--haze)" stop-opacity=".86" />
            <stop offset=".58" stop-color="#f1efff" />
            <stop offset=".7" stop-color="var(--horizon)" />
            <stop offset=".94" stop-color="var(--peak)" stop-opacity=".75" />
          </linearGradient>
          <radialGradient :id="seed + 'lightwell'">
            <stop stop-color="#ecfff9" stop-opacity=".91" />
            <stop offset=".42" stop-color="var(--haze)" stop-opacity=".56" />
            <stop offset="1" stop-color="var(--haze)" stop-opacity="0" />
          </radialGradient>
          <radialGradient :id="seed + 'indigo'">
            <stop stop-color="var(--foot)" stop-opacity=".66" />
            <stop offset=".63" stop-color="var(--peak)" stop-opacity=".19" />
            <stop offset="1" stop-color="var(--peak)" stop-opacity="0" />
          </radialGradient>
          <linearGradient :id="seed + 'fold'" x1=".59" y1=".35" x2=".38" y2=".72">
            <stop stop-color="#f3ffff" stop-opacity=".65" />
            <stop offset=".24" stop-color="var(--haze)" stop-opacity=".51" />
            <stop offset=".96" stop-color="var(--sky)" stop-opacity=".79" />
          </linearGradient>
          <linearGradient :id="seed + 'vein'" x2="1" y2=".62">
            <stop stop-color="var(--foot)" />
            <stop offset=".41" stop-color="var(--sky)" stop-opacity=".86" />
            <stop offset=".77" stop-color="var(--peak)" stop-opacity=".55" />
            <stop offset="1" stop-color="#fac5ff" />
          </linearGradient>
        </defs>
        <path d="M0 0H1200V680H0Z" :fill="link('prism')" />
        <ellipse cx="1050" cy="211" rx="620" ry="590" :fill="link('mist')" />
        <ellipse cx="452" cy="295" rx="544" ry="310" :fill="link('indigo')" />
        <ellipse cx="244" cy="-140" rx="611" ry="336" :fill="link('lightwell')" />
        <path
          d="M-120 33C534 651 575-205 1420-30V805H-120Z"
          :fill="link('ribbon')"
          stroke="#eefffe"
          stroke-opacity=".59"
        />
        <path d="M-50 116C466 670 842-281 1250 141V831H-60Z" :fill="link('fold')" />
        <path d="M-75 624C285 489 419 755 770 333S1159 32 1340 91V728H-75Z" fill="var(--foot)" opacity=".2" />
        <path
          d="M-42 604C325 482 453 784 779 344S1184 52 1320 114V710H-42Z"
          :fill="link('vein')"
          stroke="#edfcff"
          stroke-opacity=".62"
          stroke-width="2"
        />
        <path
          d="M-80 346C238 653 450 223 773 224S1113 383 1312 66V703H-80Z"
          :fill="link('ribbon')"
          opacity=".78"
        />
        <path
          d="M-13 431C229 627 559 189 798 248S1077 411 1266 201V770H-13Z"
          :fill="link('vein')"
          opacity=".64"
          stroke="#fff"
          stroke-width="2.4"
        />
        <path d="M-74 705C248 701 389 318 791 379S1178 600 1384 381V810H-74Z" :fill="link('fold')" />
        <path
          d="M-65 775C323 672 369 397 640 484S997 769 1298 430"
          fill="none"
          stroke-width="146"
          :stroke="link('ribbon')"
          opacity=".59"
        />
        <ellipse
          cx="571"
          cy="253"
          rx="371"
          ry="108"
          :fill="link('lightwell')"
          transform="rotate(-25 571 253)"
          opacity=".79"
        />
        <ellipse cx="749" cy="773" rx="544" ry="372" :fill="link('indigo')" />
        <g fill="none" stroke="#fff" stroke-opacity=".36">
          <path
            v-for="i in small ? 2 : 9"
            :key="i"
            :d="
              'M-32 ' +
              (513 + 7 * i) +
              'C320 624 402 ' +
              (175 + i * 22) +
              ' 862 ' +
              (261 + i * 8) +
              'S1184 158 1302 168'
            "
            stroke-width=".86"
          />
        </g>
      </g>
      <g v-else-if="art === 'orbit'">
        <defs>
          <radialGradient :id="seed + 'orb'" cx=".39" cy=".61" r=".62">
            <stop stop-color="var(--foot)" />
            <stop offset=".70" stop-color="var(--sky)" />
            <stop offset=".93" stop-color="var(--peak)" />
            <stop offset=".986" stop-color="var(--horizon)" />
            <stop offset="1" stop-color="#eeffff" />
          </radialGradient>
          <linearGradient :id="seed + 'rings'" x2="1" y2=".32">
            <stop stop-color="var(--haze)" />
            <stop offset=".28" stop-color="var(--horizon)" />
            <stop offset=".49" stop-color="#effff2" />
            <stop offset=".83" stop-color="var(--peak)" />
            <stop offset="1" stop-color="#dffffa" />
          </linearGradient>
          <radialGradient :id="seed + 'eclipse'" cx=".37" cy=".65" r=".69">
            <stop stop-color="#01040c" stop-opacity=".92" />
            <stop offset=".78" stop-color="var(--sky)" stop-opacity=".73" />
            <stop offset="1" stop-color="#011226" stop-opacity="0" />
          </radialGradient>
        </defs>
        <circle cx="679" cy="257" r="487" :fill="link('moonGlow')" />
        <g transform="rotate(-21 620 343)" fill="none" :stroke="link('rings')">
          <ellipse
            v-for="n in small ? 4 : 10"
            :key="n"
            cx="620"
            cy="343"
            :rx="332 + n * 22"
            :ry="84 + n * 7"
            :stroke-width="n === 3 ? 12 : n === 6 ? 4 : 1"
            :opacity="n % 2 ? 0.38 : 0.51"
          />
          <ellipse cx="620" cy="343" rx="647" ry="191" stroke-width="1.3" opacity=".43" />
          <circle cx="620" cy="343" r="203" :fill="link('orb')" stroke-width="2" />
          <circle cx="620" cy="343" r="203" :fill="link('eclipse')" stroke="none" />
          <path
            v-for="n in 12"
            :key="'r' + n"
            :d="
              'M' +
              (620 - 330 - n * 14) +
              ' 343a' +
              (330 + n * 14) +
              ' ' +
              (87 + n * 4.8) +
              ' 0 0 0 ' +
              (660 + n * 28) +
              ' 0'
            "
            :stroke-width="n === 3 ? 12 : n === 6 ? 5 : 1.5"
            :opacity="n % 2 ? 0.7 : 0.44"
          />
          <circle cx="620" cy="343" r="250" stroke-width=".6" stroke-dasharray="1 8" opacity=".7" />
        </g>
        <circle cx="754" cy="191" r="88" :fill="link('moonGlow')" />
        <path d="M694 191H826M754 158V224" stroke="#f3ffff" stroke-width=".8" opacity=".68" />
        <circle cx="754" cy="191" r="4" fill="#fff" />
        <circle cx="842" cy="124" r="25" :fill="link('orb')" />
        <circle cx="395" cy="545" r="37" :fill="link('orb')" />
      </g>
      <g v-else-if="art === 'grid'">
        <defs>
          <linearGradient :id="seed + 'disk'" x2="0" y2="1">
            <stop stop-color="#ffdd7c" />
            <stop offset=".52" stop-color="var(--horizon)" />
            <stop offset="1" stop-color="#ef20bc" />
          </linearGradient>
          <mask :id="seed + 'scan'">
            <rect width="1200" height="680" fill="white" />
            <path
              v-for="n in 14"
              :key="n"
              :d="'M415 ' + (167 + 17 * n) + 'H785'"
              stroke="black"
              :stroke-width="0.92 * n"
            />
          </mask>
          <linearGradient :id="seed + 'road'" x2="0" y2="1">
            <stop stop-color="var(--haze)" />
            <stop offset=".48" stop-color="var(--sky)" />
            <stop offset="1" stop-color="var(--foot)" />
          </linearGradient>
        </defs>
        <ellipse cx="600" cy="323" rx="481" ry="343" :fill="link('mist')" opacity=".68" />
        <circle cx="600" cy="248" r="157" :fill="link('disk')" :mask="link('scan')" />
        <g v-for="(c, i) in city" :key="i" :opacity="i === 0 ? 0.66 : 1">
          <path
            :d="c.buildings"
            :fill="i === 0 ? theme.haze : theme.foot"
            :stroke="i === 0 ? theme.horizon : theme.peak"
            stroke-width=".7"
          />
          <path
            v-if="!small"
            :d="c.lights"
            :stroke="i === 0 ? '#ff80ed' : '#5ceaff'"
            stroke-width="1.2"
            opacity=".78"
          />
        </g>
        <path d="M0 395H1200V680H0Z" :fill="link('road')" />
        <g stroke="var(--peak)" fill="none" stroke-width="1.7">
          <path
            v-for="n in 49"
            :key="n"
            :d="'M' + (600 + 18 * (n - 25)) + ' 395L' + (600 + (n - 25) * 141) + ' 680'"
          />
          <path v-for="n in 12" :key="'h' + n" :d="'M0 ' + (395 + 1.96 * n * n) + 'H1200'" />
        </g>
        <path
          d="M0 396H1200M581 396L335 680M619 396L865 680"
          stroke="#ff66de"
          stroke-width="2.4"
          opacity=".88"
          fill="none"
        />
        <ellipse cx="600" cy="397" rx="358" ry="23" :fill="link('mist')" />
      </g>
      <g v-else-if="art === 'pixel'" shape-rendering="crispEdges">
        <ellipse cx="610" cy="190" rx="334" ry="288" :fill="link('glow')" />
        <path
          fill="#fff8c5"
          d="M580 137h68v10h20v20h10v66h-10v20h-20v10h-68v-10h-20v-20h-10v-66h10v-20h20Z"
        />
        <g fill="#fcfff3">
          <path
            d="M83 155h43v-25h78v-20h72v28h38v17h73v19H83ZM754 105h42V84h41V64h79v22h43v20h79v15H754ZM701 207h46v-14h68v14h69v14H701Z"
          />
          <path d="M95 183h183v8H95ZM846 128h117v7H846ZM409 103h62v8h-62M325 259h171v11H325Z" opacity=".68" />
        </g>
        <path
          v-for="(d, i) in pixels"
          :key="i"
          :d="d"
          :fill="i === 2 ? theme.foot : theme.peak"
          :opacity="0.42 + i * 0.29"
        />
        <path d="M0 449H1200V680H0Z" :fill="link('lake')" />
        <path v-if="!small" :d="reflection[1]" stroke="#fff2c6" stroke-width="4" opacity=".59" />
        <path
          d="M0 420H304V447H405V464H491V481H371V512H232V534H0ZM1200 388H934V415H899V449H789V471H730V501H901V536H1200Z"
          fill="var(--foot)"
        />
        <g
          v-for="n in 15"
          :key="n"
          :transform="
            'translate(' +
            (n % 2 === 0 ? n * 24 : 1190 - n * 24) +
            ' ' +
            (n % 2 === 0 ? 420 : 415) +
            ') scale(' +
            ((n % 4) * 0.33 + 0.57) +
            ')'
          "
        >
          <path
            d="M-5-106H6V-88H17V-68H26V-52H12V-40H27V-28H34V-14H6V14H-6V-14H-34V-28H-27V-40H-12V-52H-26V-68H-17V-88H-5Z"
            fill="var(--foot)"
          />
        </g>
        <path
          d="M0 516H165V548H295V576H395V605H498V638H716V605H806V567H962V534H1200V680H0Z"
          fill="var(--foot)"
        />
        <path d="M423 356v-18h10v23M842 358v-31h11v26" fill="var(--foot)" />
        <path d="M423 329h10v-6h-10ZM432 316h12v-7h-12ZM841 319h12v-6h-12Z" fill="#fff9e7" opacity=".74" />
        <path d="M382 439v-54h60v54M837 417v-47h68v47" fill="#ffd5a5" />
        <path
          d="M370 391v-13h14v-12h13v-13h29v13h13v12h14v13ZM825 378v-14h14v-14h13v-12h35v12h13v14h14v14Z"
          fill="#cb5543"
        />
        <path
          d="M392 401h11v15h-11ZM416 401h13v38h-13ZM847 390h13v16h-13ZM875 390h17v27h-17Z"
          fill="var(--foot)"
        />
        <path d="M366 434H457V447H460V464H366ZM816 412H945V449H816Z" fill="var(--foot)" />
      </g>
      <g v-else-if="art === 'plain'">
        <defs>
          <pattern :id="seed + 'paper'" width="26" height="26" patternUnits="userSpaceOnUse">
            <path d="M0 26V0H26" fill="none" stroke="var(--peak)" stroke-width="1.1" opacity=".35" />
          </pattern>
        </defs>
        <path d="M0 0H1200V680H0Z" :fill="link('paper')" />
        <circle cx="602" cy="324" r="152" fill="var(--horizon)" />
        <g stroke="var(--foot)" stroke-width=".95" fill="none" opacity=".43">
          <circle cx="602" cy="324" r="153" />
          <circle cx="602" cy="324" r="143" stroke-dasharray="1 8" />
          <path d="M600 134V513M420 416H845M603 324L780 210M569 227L676 493" />
        </g>
        <path d="M496 416V322a107 107 0 0 1 214 0v94Z" fill="var(--peak)" opacity=".59" />
        <path d="M602 416V215a107 107 0 0 1 108 107v94Z" fill="var(--foot)" opacity=".93" />
        <path d="M546 416v-63a56 56 0 0 1 112 0v63Z" fill="var(--horizon)" />
        <circle cx="716" cy="247" r="39" fill="#cc683b" />
        <path
          v-for="i in 12"
          :key="i"
          :d="'M462 ' + (416 + 4 * i) + 'h281'"
          stroke="var(--foot)"
          stroke-width="1.4"
          :opacity="0.82 - i * 0.053"
        />
      </g>
      <g v-else-if="art === 'ink'">
        <defs>
          <linearGradient :id="seed + 'wash'" x2="0" y2="1">
            <stop stop-color="var(--foot)" />
            <stop offset=".6" stop-color="var(--peak)" stop-opacity=".18" />
            <stop offset="1" stop-color="var(--horizon)" stop-opacity="0" />
          </linearGradient>
          <g :id="seed + 'pagoda'" fill="var(--foot)">
            <rect x="-12" y="-65" width="24" height="68" />
            <path
              v-for="j in 4"
              :key="j"
              :d="'M-12 -12Q-21 -5 -33 -6L-26 -1H26L33 -6Q21 -5 12 -12Z'"
              :transform="'translate(0 ' + -j * 18 + ') scale(' + (1.19 - j * 0.113) + ')'"
            />
            <path d="M0 -101L3-90 15-78H-16L-3-90Z" />
            <path d="M0-109V-91" stroke="var(--foot)" stroke-width="1.5" />
          </g>
        </defs>
        <ellipse cx="620" cy="230" rx="430" ry="251" fill="#fffaec" opacity=".29" />
        <circle cx="647" cy="199" r="45" fill="#c44533" />
        <path d="M443 206q192 11 325-5-45 18-309 13Z" fill="var(--haze)" opacity=".86" />
        <path :d="ranges.ink[0]" :fill="link('wash')" opacity=".31" />
        <path :d="ranges.ink[1]" :fill="link('wash')" opacity=".49" />
        <ellipse cx="654" cy="323" rx="510" ry="73" :fill="link('mist')" />
        <path :d="ranges.ink[2]" :fill="link('wash')" opacity=".78" />
        <g :fill="link('mist')">
          <ellipse cx="363" cy="441" rx="513" ry="72" />
          <ellipse cx="923" cy="459" rx="559" ry="83" />
        </g>
        <use :href="'#' + seed + 'pagoda'" transform="translate(777 407) scale(.69)" opacity=".75" />
        <use :href="'#' + seed + 'birds'" transform="translate(453 239) scale(.78)" opacity=".83" />
        <path
          d="M0 474Q155 337 232 388T376 422Q412 434 478 481L610 510 295 493 43 528H0ZM1200 369L941 359 864 410 780 396 749 407 725 442 689 465 614 501 925 485 1200 573Z"
          :fill="link('shadow')"
          opacity=".75"
        />
        <path
          d="M0 462L171 513 369 539 189 569 0 633M1200 460L947 487 787 524 976 545 1200 621"
          fill="var(--foot)"
          opacity=".81"
        />
        <path :d="reflection[2]" stroke="var(--peak)" opacity=".49" />
        <path
          d="M0 533Q226 616 367 600L191 632 130 680H0ZM1200 571Q1025 545 816 608L1034 634 1046 680H1200Z"
          fill="var(--foot)"
        />
        <g transform="translate(539 530)" fill="var(--foot)">
          <path d="M0 13q24 4 59-2l-9 7H9Z M28 13V1q-10 3-18 0L23-6l12 5h-7l8 15Z" />
          <path d="M29 0L53 25M7 23H42M15 28H29" stroke="var(--foot)" stroke-width="1.35" />
        </g>
      </g>
      <g v-else-if="art === 'dunes'">
        <defs>
          <linearGradient :id="seed + 'sand'" x1=".15" y1=".03" x2=".8" y2=".79">
            <stop stop-color="var(--horizon)" />
            <stop offset=".46" stop-color="var(--haze)" />
            <stop offset=".8" stop-color="var(--peak)" />
          </linearGradient>
          <linearGradient :id="seed + 'clay'" x1=".37" y1=".13" x2=".77" y2=".86">
            <stop stop-color="var(--peak)" />
            <stop offset=".86" stop-color="var(--foot)" />
          </linearGradient>
        </defs>
        <circle cx="726" cy="297" r="317" :fill="link('glow')" />
        <circle cx="726" cy="297" r="114" :fill="link('sun')" />
        <path d="M0 278C301 166 411 364 672 345S917 187 1200 219V680H0Z" :fill="link('sand')" />
        <path d="M0 318C341 298 345 486 641 426S953 245 1200 290V680H0Z" :fill="link('clay')" />
        <path d="M0 456C305 542 526 367 739 321S1015 470 1200 402V680H0Z" :fill="link('sand')" />
        <path
          d="M0 456C305 542 526 367 739 321C623 365 808 416 978 478L800 540 0 603Z"
          :fill="link('clay')"
        />
        <path d="M0 441C214 290 405 556 743 539S1044 356 1200 402V680H0Z" :fill="link('sand')" />
        <path d="M0 519C234 406 477 719 810 561S1107 365 1200 412V680H0Z" :fill="link('clay')" />
        <path d="M0 570C301 352 425 779 827 579S1111 531 1200 531V680H0Z" :fill="link('sand')" />
        <path d="M0 581C251 497 432 695 676 636S899 498 1083 574L1200 623V680H0Z" fill="var(--foot)" />
        <g v-if="!small" fill="none" stroke="#ffe6c3" opacity=".28">
          <path
            v-for="i in 15"
            :key="i"
            :d="'M13 ' + (420 + i * 5) + ' C171 302 540 ' + (647 + i * 5) + ' 849 ' + (524 + i * 2)"
          />
        </g>
      </g>
      <g v-else-if="art === 'sakura'">
        <defs>
          <g :id="seed + 'flower'">
            <path
              v-for="j in 5"
              :key="j"
              d="M0 2Q-16-9-5-19L0-16 4-20C17-13 11-4 0 2Z"
              :transform="'rotate(' + 72 * j + ')'"
            />
            <circle r="3.4" fill="#fff8cc" />
          </g>
        </defs>
        <circle cx="710" cy="243" r="123" :fill="link('sun')" opacity=".88" />
        <path
          d="M0 389Q251 440 412 322T550 221L611 216Q784 398 1015 371L1200 357V680H0Z"
          :fill="link('shadow')"
        />
        <path
          d="M295 383Q435 316 550 221L611 216Q674 283 788 333L655 295 668 317 608 271 576 320 576 273 552 298 548 257 484 312 491 290Z"
          fill="#fff0f7"
        />
        <path :d="ranges.lake[2]" fill="var(--peak)" opacity=".87" />
        <path d="M0 353C332 338 565 501 805 419S1098 375 1200 336V680H0Z" fill="var(--foot)" opacity=".73" />
        <path d="M0 445H1200V692H0Z" :fill="link('lake')" />
        <path :d="reflection[1]" stroke="#fff5ef" opacity=".83" stroke-width="2" />
        <path
          d="M0 423Q437 451 491 489L123 606 0 651ZM1200 383L801 447 720 474 1095 536 1200 552Z"
          fill="var(--foot)"
          opacity=".94"
        />
        <path :d="ranges.mist[5]" fill="var(--foot)" />
        <g fill="none" stroke="var(--foot)" stroke-linecap="round">
          <path d="M-22 181Q190 96 271 92T506-8M1235 246Q992 76 954 103T761 -9" stroke-width="15" />
          <path
            d="M75 147Q121 138 140 38T286 17M197 94Q309 139 403 80T550 73M1210 183Q1034 134 996 36M1073 133Q923 147 882 118T737 94"
            stroke-width="5"
          />
        </g>
        <use
          v-for="(b, i) in blooms"
          :key="i"
          :href="'#' + seed + 'flower'"
          :transform="'translate(' + b.x + ' ' + b.y + ') rotate(' + b.a + ') scale(' + b.r + ')'"
          :fill="['#ffb4d5', '#ffedf2', '#f886b5', '#fff9e7', '#ffdeeb'][i % 5]"
        />
        <path
          v-for="(p, i) in petals"
          :key="'p' + i"
          :transform="'translate(' + p.x + ' ' + p.y + ') rotate(' + p.angle + ') scale(' + p.r + ')'"
          d="M0 1Q-15-3-3-16L0-13 5-18Q11-1 0 1"
          :fill="i % 3 === 0 ? '#ffadd3' : '#ffedf5'"
          opacity=".83"
        />
      </g>
    </svg>
  </div>
</template>
<style scoped>
.landscape,
.landscape > img,
.landscape > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  display: block;
  overflow: hidden;
  object-fit: cover;
}
.landscape {
  background: var(--sky);
}
.landscape:not(.photo, .mini):after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: var(--paper-grain);
  opacity: 0.062;
  mix-blend-mode: soft-light;
}
.landscape:is(.plain, .ink, .dunes):not(.photo, .mini):after {
  opacity: 0.099;
  mix-blend-mode: multiply;
}
.landscape.pixel:after {
  display: none;
}
</style>
