<script setup lang="ts">
/** 统一内联 SVG 图标集（24 viewBox，currentColor），替代文本符号控件 */
withDefaults(defineProps<{ name: string; size?: number }>(), { size: 18 })

const F = 'fill="currentColor" stroke="none"'
const paths: Record<string, string> = {
  play: `<path ${F} d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.54-6.86a1.05 1.05 0 0 0 0-1.76L9.56 4.26A1.04 1.04 0 0 0 8 5.14Z"/>`,
  pause: `<rect ${F} x="6" y="4" width="4" height="16" rx="1.2"/><rect ${F} x="14" y="4" width="4" height="16" rx="1.2"/>`,
  prev: `<path ${F} d="M18.5 5.2v13.6c0 .8-.9 1.28-1.57.85L8 13.2v5.3a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v5.3l8.93-6.45c.67-.43 1.57.05 1.57.85Z"/>`,
  next: `<path ${F} d="M5.5 5.2v13.6c0 .8.9 1.28 1.57.85L16 13.2v5.3a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-13a1 1 0 0 0-1-1h-1a1 1 0 0 0-1 1v5.3L7.07 4.35c-.67-.43-1.57.05-1.57.85Z"/>`,
  heart: `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.51 4.04 3 5.5l7 7Z"/>`,
  'heart-fill': `<path ${F} d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.51 4.04 3 5.5l7 7Z"/>`,
  search: `<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>`,
  chart: `<path d="M6 20v-6"/><path d="M12 20V4"/><path d="M18 20v-10"/>`,
  lyric: `<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/>`,
  queue: `<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>`,
  settings: `<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>`,
  login: `<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>`,
  close: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
  trash: `<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>`,
  volume: `<path ${F} d="M11.5 4.6a1 1 0 0 0-1.6-.8L5.6 7.5H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2.6l4.3 3.7a1 1 0 0 0 1.6-.8Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.6 5.4a9.4 9.4 0 0 1 0 13.2"/>`,
  'volume-mute': `<path ${F} d="M11.5 4.6a1 1 0 0 0-1.6-.8L5.6 7.5H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2.6l4.3 3.7a1 1 0 0 0 1.6-.8Z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>`,
  music: `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`,
  refresh: `<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>`,
  check: `<path d="M20 6 9 17l-5-5"/>`,
  alert: `<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>`,
  phone: `<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>`,
  ban: `<circle cx="12" cy="12" r="10"/><path d="m5.5 5.5 13 13"/>`,
  'chevron-down': `<path d="m6 9 6 6 6-6"/>`,
  clock: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  keyboard: `<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01"/><path d="M10 10h.01"/><path d="M14 10h.01"/><path d="M18 10h.01"/><path d="M8 14h8"/>`
}
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="paths[name] ?? ''"
  />
</template>
