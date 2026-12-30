<script setup lang="ts">
import type { PetKind } from '../model'
import type { rigFor } from './gait'
defineProps<{ breed: PetKind; rig?: ReturnType<typeof rigFor> }>()
</script>
<template>
  <g shape-rendering="crispEdges" fill="#392e3b">
    <g v-if="breed === 'bot' && rig?.reach" :opacity="rig.reach" fill="none">
      <g v-for="(a, i) in rig.front" :key="i">
        <path :d="a.curve" stroke="#392e3b" stroke-width="14" />
        <path :d="a.curve" stroke="#b4dadd" stroke-width="6" />
      </g>
    </g>
    <g v-if="breed === 'bot'" class="pet-bob" :style="rig?.style.body">
      <path d="M43 82H110V122H42Z" />
      <path d="M49 85H103V116H49Z" fill="#f2fffa" />
      <path d="M53 86H100V95H53ZM65 99H88V110H65Z" fill="var(--pet-ribbon)" />
      <g class="pet-left" :style="rig?.style.paws[0]">
        <path d="M29 94H45V116H29Z" />
        <path d="M34 99H41V110H34Z" fill="#d8f2fa" />
      </g>
      <g class="pet-right" :style="rig?.style.paws[1]">
        <path d="M108 94H124V116H108Z" />
        <path d="M113 99H120V110H113Z" fill="#d8f2fa" />
      </g>
      <g class="pet-head" :style="rig?.style.head">
        <path d="M70 4H84V17H80V28H74V17H70Z" />
        <path d="M74 7H81V13H74Z" fill="#ff8c3d" />
        <path d="M30 21H124V28H132V45H141V71H132V82H124V90H30V82H22V71H13V45H22V28H30Z" />
        <path d="M33 28H121V34H126V78H120V84H33V78H28V34H33Z" fill="#fffbe6" />
        <path d="M36 38H117V75H36Z" fill="#203654" />
        <g class="pet-open" :style="rig?.style.open">
          <g class="pet-sight" :style="rig?.style.eyes">
            <path class="pet-eyes" fill="#68fff1" d="M48 47H59V64H48ZM94 47H105V64H94Z" />
          </g>
        </g>
        <path
          class="pet-asleep"
          :style="rig?.style.asleep"
          fill="#6bffef"
          d="M45 57H62V61H45ZM91 57H108V61H91Z"
        />
        <path fill="#bffffe" d="M69 59H74V64H80V59H85V65H80V69H74V65H69Z" />
        <path fill="var(--pet-ribbon)" d="M17 50H22V66H17ZM132 50H137V66H132Z" />
      </g>
    </g>
    <g v-else>
      <g class="pet-tail" :style="rig?.style.tail">
        <path d="M99 91H119V85H126V59H133V52H147V59H154V93H147V105H138V112H127V118H99Z" />
        <path
          d="M106 97H125V91H133V61H147V90H141V99H132V106H121V112H106Z"
          :fill="breed === 'panda' ? '#cb532e' : '#ffb655'"
        />
        <path
          d="M133 61H147V74H133ZM133 83H147V89H133ZM119 97H130V106H119Z"
          :fill="breed === 'panda' ? '#60323a' : '#ffe2ab'"
        />
      </g>
      <g v-if="rig?.opacity" :opacity="rig.opacity">
        <g v-for="(a, i) in rig.rear" :key="i">
          <path :d="a.curve" stroke="#392e3b" stroke-width="17" fill="none" />
          <rect :x="a.x - 12" :y="a.y - 6" width="25" height="14" />
          <rect
            :x="a.x - 8"
            :y="a.y - 3"
            width="17"
            height="7"
            :fill="breed === 'cat' ? '#da8f41' : '#68343a'"
          />
        </g>
      </g>
      <g class="pet-bob" :style="rig?.style.body">
        <path d="M36 80H115V98H123V122H28V98H36Z" />
        <path d="M42 89H109V115H42Z" :fill="breed === 'panda' ? '#653434' : '#f69444'" />
        <path d="M52 92H100V117H52Z" fill="#fff6dd" />
        <path d="M44 83H107V100H44Z" fill="var(--pet-ribbon)" />
        <path d="M67 98H83V108H67Z" fill="#ffcc55" />
        <g class="pet-head" :style="rig?.style.head">
          <path
            d="M25 10H40V16H48V22H55V28H96V22H103V16H111V10H126V54H133V77H127V84H117V90H34V84H24V77H18V54H25Z"
          />
          <path
            d="M31 17H38V23H44V29H51V35H100V29H107V23H114V17H120V58H126V75H119V80H112V84H39V80H32V75H25V58H31Z"
            :fill="breed === 'cat' ? '#fff6db' : '#db6335'"
          />
          <path
            v-if="breed === 'cat'"
            d="M31 17H38V23H44V29H51V35H63V43H55V49H49V54H31ZM120 17H114V23H107V29H100V35H88V43H96V49H102V54H120Z"
            fill="#ffb455"
          />
          <path
            v-else
            d="M29 55H39V50H59V55H66V65H86V55H92V50H111V55H122V74H109V79H102V84H49V79H42V74H29ZM45 38H59V44H45ZM92 38H106V44H92Z"
            fill="#ffecc9"
          />
          <path d="M36 28H41V34H46V40H36ZM115 28H110V34H105V40H115Z" fill="#fa8c88" />
          <path d="M31 65H45V72H31ZM107 65H121V72H107Z" fill="#ff9e87" />
          <g class="pet-open" :style="rig?.style.open">
            <g class="pet-sight" :style="rig?.style.eyes">
              <path class="pet-eyes" d="M45 53H55V67H45ZM96 53H106V67H96Z" />
            </g>
          </g>
          <path class="pet-asleep" :style="rig?.style.asleep" d="M42 60H59V65H42ZM92 60H109V65H92Z" />
          <path d="M70 65H81V70H78V75H88V79H78V75H73V79H63V75H73V70H70Z" />
        </g>
      </g>
      <g v-if="rig && (rig.opacity || rig.reach)" :opacity="Math.max(rig.opacity, rig.reach)" fill="none">
        <g v-for="(a, i) in rig.front" :key="i">
          <path :d="a.curve" stroke="#392e3b" stroke-width="22" />
          <path :d="a.curve" :stroke="breed === 'cat' ? '#fff6da' : '#774039'" stroke-width="13" />
        </g>
      </g>
      <g v-for="(x, i) in [0, 55]" :key="x" :transform="'translate(' + x + ' 0)'">
        <g :class="i ? 'pet-right' : 'pet-left'" :style="rig?.style.paws[i]">
          <path d="M37 108H59V114H64V125H32V113H37Z" />
          <path d="M38 114H58V120H38Z" :fill="breed === 'cat' ? '#fff6da' : '#90503b'" />
        </g>
      </g>
    </g>
    <path d="M100 9H109V14H113V9H122V14H126V23H122V28H117V33H105V28H100V23H96V14H100Z" fill="#ff4360" />
    <path d="M101 14H106V19H101Z" fill="white" />
  </g>
</template>
