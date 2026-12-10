<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { RerunJob } from '../start/freshness';
import { formatSavedAt, listChangeBadges, type SavedReport } from '../start/saved-reports';
import IconButton from './IconButton.vue';

const props = defineProps<{ reports: SavedReport[]; error: string; opening: string | undefined; locked: boolean }>();
const emit = defineEmits<{ open: [label: string]; rerun: [job: RerunJob] }>();
const { t } = useI18n();
const now = Math.floor(Date.now() / 1000);

function describeReportTime(report: SavedReport): string {
  return props.opening === report.label ? t('start.recentReports.opening') : formatSavedAt(report.savedAt, now);
}

function analyzeReportAgain(report: SavedReport): void {
  if (report.rerun) {
    emit('rerun', report.rerun);
  }
}
</script>

<template>
  <section class="panel recent" aria-labelledby="recent-heading">
    <h2 id="recent-heading" class="panel-title">{{ t('start.recentReports.title') }}</h2>
    <p v-if="error" class="error panel-body" role="alert">{{ error }}</p>
    <ul v-else-if="reports.length > 0" class="recent-list">
      <li v-for="report in reports" :key="report.label" class="recent-row">
        <button type="button" class="recent-item" :disabled="locked || opening !== undefined" @click="emit('open', report.label)">
          <span class="recent-head">
            <span class="recent-title">{{ report.title }}</span>
            <span class="recent-time">{{ describeReportTime(report) }}</span>
          </span>
          <span v-if="report.summary && !report.architectureOnly && listChangeBadges(report.summary).length > 0" class="recent-meta">
            <span v-for="badge in listChangeBadges(report.summary)" :key="badge.kind" class="badge" :class="badge.kind">{{ badge.label }}</span>
          </span>
          <span v-if="report.outdated" class="recent-meta recent-outdated">{{ t('freshness.recentOutdated') }}</span>
        </button>
        <IconButton
          v-if="report.rerun"
          class="recent-rerun"
          icon="restart"
          :size="14"
          :label="t('freshness.recentRerun', { title: report.title })"
          :title="t('freshness.recentRerun', { title: report.title })"
          :disabled="locked || opening !== undefined"
          @click="analyzeReportAgain(report)"
        />
      </li>
    </ul>
    <p v-else class="hint panel-body">{{ t('start.recentReports.empty') }}</p>
  </section>
</template>
