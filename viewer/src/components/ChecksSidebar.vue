<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheck } from '../filter/architecture-guards';
import { useReviewContext } from '../composables/useReviewState';

const state = useReviewContext();
const { t } = useI18n();
const checks = computed(() => state.guards.value.checks);

function selectCheck(check: GuardCheck): void {
  state.selectCheck(check.id);
}

function describeCurrent(check: GuardCheck): 'page' | undefined {
  return check.id === state.selectedCheckId.value ? 'page' : undefined;
}
</script>

<template>
  <nav class="checks-sidebar" :aria-label="t('guards.tab')">
    <button v-for="check in checks" :key="check.id" type="button" class="check-row" :class="{ active: describeCurrent(check) }" :aria-current="describeCurrent(check)" @click="selectCheck(check)">
      <span class="check-head">
        <span class="check-name">{{ t(`guards.checks.${check.id}`) }}</span>
        <span v-if="check.needsAttention" class="check-attention">{{ t('guards.attention') }}</span>
      </span>
      <span class="check-summary">{{ check.summary }}</span>
    </button>
  </nav>
</template>

<style scoped>
.checks-sidebar {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-1);
  min-height: 0;
  padding: var(--space-2);
  overflow: auto;
}

.check-row {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.check-row:hover {
  background: var(--card-hover);
}

.check-row.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.check-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.check-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2);
}

.check-name {
  color: var(--ink-strong);
  font-size: var(--text-md);
  font-weight: 600;
}

.check-attention {
  color: var(--change);
  font-size: var(--text-sm);
  font-weight: 600;
}

.check-summary {
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
</style>
