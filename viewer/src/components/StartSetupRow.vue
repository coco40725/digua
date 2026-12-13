<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { splitFoundDetail, type SetupCheck } from '../start/setup-checks';

const props = defineProps<{ check: SetupCheck }>();
const { t } = useI18n();
const detail = computed(() => splitFoundDetail(props.check.found));
const statusLabel = computed(() => {
  if (!props.check.available) return t('start.setupPanel.notFound');

  return detail.value.version ?? t('start.setupPanel.ready');
});
</script>

<template>
  <li class="setup-row" :class="{ missing: !check.available }">
    <svg v-if="check.available" class="row-icon ready" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
    <svg v-else class="row-icon missing" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
    <span class="row-name">{{ check.name }}</span>
    <span class="row-status" :class="{ missing: !check.available }">{{ statusLabel }}</span>
    <span v-if="detail.path" class="row-path">{{ detail.path }}</span>
    <div v-if="!check.available" class="row-fix">
      <p class="row-purpose">{{ check.purpose }}</p>
      <p v-if="check.hint" class="row-hint">{{ check.hint }}</p>
    </div>
  </li>
</template>

<style scoped>
.setup-row {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  align-items: start;
  gap: 4px var(--space-3);
  padding: var(--space-3) var(--space-4);
}

.setup-row + .setup-row {
  border-top: 1px solid var(--border);
}

.row-icon {
  width: 16px;
  height: 16px;
  margin-top: 2px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.row-icon.ready {
  color: var(--added);
}

.row-icon.missing {
  color: var(--write);
}

.row-name {
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}

.row-path {
  grid-column: 2 / -1;
  color: var(--faint);
  font-family: var(--font-code);
  font-size: 11px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.row-status {
  color: var(--muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.row-status.missing {
  color: var(--write);
  font-weight: 600;
}

.row-fix {
  grid-column: 2 / -1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--subtle);
  font-size: var(--text-xs);
  line-height: 1.5;
}

.row-purpose {
  margin: 0;
  color: var(--muted);
}

.row-hint {
  margin: 0;
  color: var(--ink);
  font-family: var(--font-code);
  overflow-wrap: anywhere;
}
</style>
