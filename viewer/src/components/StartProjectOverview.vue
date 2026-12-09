<script setup lang="ts">
import { computed } from 'vue';
import { findLatestArchitecture, formatSavedAt, listOverviewRegions, type SavedReport } from '../lib/saved-reports';
import type { StartView } from '../lib/start-page';

const props = defineProps<{ reports: SavedReport[]; locked: boolean; opening: string | undefined; view: StartView }>();
const emit = defineEmits<{ open: [label: string]; showArchitecture: [] }>();
const latest = computed(() => findLatestArchitecture(props.reports));
const staleArchitecture = computed(() => props.reports.find((report) => report.architectureOnly && report.summary === null));
const regions = computed(() => (latest.value?.summary ? listOverviewRegions(latest.value.summary) : []));
const hasFrontend = computed(() => regions.value.some((region) => region.key === 'frontend' && region.count > 0));
const now = Math.floor(Date.now() / 1000);
</script>

<template>
  <section class="panel overview" aria-labelledby="overview-heading">
    <h2 id="overview-heading" class="panel-title">
      專案概況
      <span v-if="latest" class="panel-note">{{ formatSavedAt(latest.savedAt, now) }}的架構</span>
    </h2>
    <div v-if="latest" class="panel-body overview-body">
      <ol class="region-strip" :class="{ 'no-frontend': !hasFrontend }" aria-label="架構圖上的四個區">
        <li v-for="region in regions" :key="region.key" class="region-tile" :class="[`region-${region.key}`, { empty: region.count === 0, linked: region.linked }]">
          <span class="region-label">{{ region.label }}</span>
          <span v-if="region.count > 0" class="region-count">{{ region.count }}<small>{{ region.unit }}</small></span>
          <span v-else class="region-none">沒有</span>
          <span v-if="region.note" class="region-note">{{ region.note }}</span>
        </li>
      </ol>
      <button type="button" class="secondary" :disabled="locked || opening !== undefined" @click="emit('open', latest.label)">{{ opening === latest.label ? '打開中…' : '打開這份架構' }}</button>
    </div>
    <div v-else-if="staleArchitecture" class="panel-body overview-empty">
      <p class="hint">「{{ staleArchitecture.title }}」是舊版 digua 做的，沒有記下各區的數量。{{ view === 'architecture' ? '用上面的「打開架構」重新做一次' : '到系統架構分頁重新打開一次' }}，這裡就會畫出前端、後端、資料庫和外部服務。</p>
      <button v-if="view !== 'architecture'" type="button" class="secondary" @click="emit('showArchitecture')">到系統架構分頁</button>
    </div>
    <div v-else class="panel-body overview-empty">
      <p class="hint">還沒看過這個專案的系統架構。{{ view === 'architecture' ? '用上面的「打開架構」做一次' : '到系統架構分頁打開一次' }}，這裡就會畫出前端、後端、資料庫和外部服務各有多少。</p>
      <button v-if="view !== 'architecture'" type="button" class="secondary" @click="emit('showArchitecture')">到系統架構分頁</button>
    </div>
  </section>
</template>
