<script setup lang="ts">
import { formatSavedAt, listChangeBadges, type SavedReport } from '../lib/saved-reports';

defineProps<{ reports: SavedReport[]; error: string; opening: string | undefined; locked: boolean }>();
const emit = defineEmits<{ open: [label: string] }>();
const now = Math.floor(Date.now() / 1000);
</script>

<template>
  <section class="panel recent" aria-labelledby="recent-heading">
    <h2 id="recent-heading" class="panel-title">最近開過的報告</h2>
    <p v-if="error" class="error panel-body" role="alert">{{ error }}</p>
    <ul v-else-if="reports.length > 0" class="recent-list">
      <li v-for="report in reports" :key="report.label">
        <button type="button" class="recent-item" :disabled="locked || opening !== undefined" @click="emit('open', report.label)">
          <span class="recent-head">
            <span class="recent-title">{{ report.title }}</span>
            <span class="recent-time">{{ opening === report.label ? '打開中…' : formatSavedAt(report.savedAt, now) }}</span>
          </span>
          <span v-if="report.summary && !report.architectureOnly && listChangeBadges(report.summary).length > 0" class="recent-meta">
            <span v-for="badge in listChangeBadges(report.summary)" :key="badge.kind" class="badge" :class="badge.kind">{{ badge.label }}</span>
          </span>
        </button>
      </li>
    </ul>
    <p v-else class="hint panel-body">這個專案還沒開過報告。做好的報告會列在這裡，點了直接打開，不用重跑。</p>
  </section>
</template>
