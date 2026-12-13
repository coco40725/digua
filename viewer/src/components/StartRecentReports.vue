<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RerunJob } from '../start/freshness';
import { formatSavedAt, listChangeBadges, type SavedReport } from '../start/saved-reports';
import IconButton from './IconButton.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ currentReportTitle: string | null; reports: SavedReport[]; error: string; opening: string | undefined; locked: boolean; analyzing?: boolean }>();
const emit = defineEmits<{ open: [label: string]; rerun: [job: RerunJob] }>();
const { t } = useI18n();
const now = Math.floor(Date.now() / 1000);
const lockedTitle = computed(() => (props.analyzing ? t('start.page.analyzingLocked') : undefined));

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
    <div v-if="currentReportTitle && analyzing" class="recent-current locked" aria-disabled="true" :title="lockedTitle">
      <span class="recent-current-head">
        <span class="recent-current-tag"><span class="live-dot" aria-hidden="true" />{{ t('start.recentReports.currentLabel') }}</span>
        <span class="recent-current-go">{{ t('start.page.back') }}<UiIcon name="arrow-right" :size="12" /></span>
      </span>
      <span class="recent-title">{{ currentReportTitle }}</span>
    </div>
    <a v-else-if="currentReportTitle" href="/" class="recent-current">
      <span class="recent-current-head">
        <span class="recent-current-tag"><span class="live-dot" aria-hidden="true" />{{ t('start.recentReports.currentLabel') }}</span>
        <span class="recent-current-go">{{ t('start.page.back') }}<UiIcon name="arrow-right" :size="12" /></span>
      </span>
      <span class="recent-title">{{ currentReportTitle }}</span>
    </a>
    <p v-if="error" class="error panel-body" role="alert">{{ error }}</p>
    <ul v-else-if="reports.length > 0" class="recent-list">
      <li v-for="report in reports" :key="report.label" class="recent-row">
        <button type="button" class="recent-item" :disabled="locked || opening !== undefined" :title="lockedTitle" @click="emit('open', report.label)">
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
