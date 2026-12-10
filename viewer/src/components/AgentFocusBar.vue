<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import UiIcon from './UiIcon.vue';

const state = useReviewContext();
const { t } = useI18n();
const restricted = computed(() => state.agentRestriction.value?.focus);
const notices = computed(() => {
  const focus = restricted.value;

  if (focus === undefined) {
    return [];
  }

  return [
    focus.unresolved.length > 0 ? t('canvas.agentFocus.unresolved', { count: focus.unresolved.length }, focus.unresolved.length) : '',
    focus.unreached.length > 0 ? t('canvas.agentFocus.unreached', { count: focus.unreached.length }, focus.unreached.length) : '',
    focus.truncated ? t('canvas.agentFocus.truncated', { limit: focus.node_limit }) : '',
  ].filter((notice) => notice !== '');
});
const unresolvedTitle = computed(() => {
  const targets = restricted.value?.unresolved.map((entry) => entry.target) ?? [];

  return targets.length > 0 ? t('canvas.agentFocus.unresolvedTitle', { targets: targets.join(t('canvas.listSeparator')) }) : undefined;
});

function moveFocusBack(): void {
  state.moveFocusHistory(-1);
}

function moveFocusForward(): void {
  state.moveFocusHistory(1);
}
</script>

<template>
  <div class="agent-bar">
    <span v-if="restricted" class="agent-chip" :title="t('canvas.agentFocus.chipTitle')">{{ t('canvas.agentFocus.chip', { name: restricted.name }) }}</span>
    <span v-else-if="state.latestAgentFocus.value" class="agent-left">{{ t('canvas.agentFocus.left', { name: state.latestAgentFocus.value.name }) }}</span>
    <span v-if="notices.length > 0" class="agent-notice" :title="unresolvedTitle">{{ notices.join(t('canvas.clauseSeparator')) }}</span>
    <div class="agent-actions" role="group" :aria-label="t('canvas.agentFocus.history')">
      <button type="button" class="agent-step" :disabled="!state.canStepBack.value" :aria-label="t('canvas.agentFocus.back')" :title="t('canvas.agentFocus.back')" @click="moveFocusBack"><UiIcon name="chevron-left" /></button>
      <button type="button" class="agent-step" :disabled="!state.canStepForward.value" :aria-label="t('canvas.agentFocus.forward')" :title="t('canvas.agentFocus.forward')" @click="moveFocusForward"><UiIcon name="chevron-right" /></button>
      <button v-if="restricted" type="button" class="agent-show-all" :title="t('canvas.agentFocus.showAllTitle')" @click="state.showAllFocus">{{ t('canvas.agentFocus.showAll') }}</button>
    </div>
  </div>
</template>

<style scoped>
.agent-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-3) var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  font-size: 12px;
}

.agent-chip {
  min-width: 0;
  padding: 2px var(--space-2);
  border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--ink-strong);
  font-weight: 600;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.agent-left {
  min-width: 0;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.agent-notice {
  min-width: 0;
  color: var(--change);
  overflow-wrap: anywhere;
}

.agent-actions {
  display: flex;
  gap: var(--space-1);
  margin-left: auto;
}

.agent-step,
.agent-show-all {
  height: 28px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.agent-step {
  display: inline-grid;
  place-items: center;
  width: 28px;
  padding: 0;
}

.agent-show-all {
  padding: 0 var(--space-3);
}

.agent-step:hover:not(:disabled),
.agent-show-all:hover {
  border-color: var(--accent);
  color: var(--ink);
}

.agent-step:disabled {
  color: var(--disabled);
  cursor: default;
}
</style>
