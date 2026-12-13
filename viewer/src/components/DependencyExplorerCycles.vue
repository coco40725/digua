<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ExplorerCycle } from '../layout/dependency-explorer';
import MatrixRowName from './MatrixRowName.vue';

const props = defineProps<{ cycles: readonly ExplorerCycle[]; focusId?: string }>();
const emit = defineEmits<{ pick: [unitId: string]; inspect: [cycleIndex: number] }>();
const { t } = useI18n();

function isFocused(unitId: string): boolean {
  return props.focusId === unitId;
}

function selectMember(unitId: string): void {
  emit('pick', unitId);
}

function inspectCycle(cycleIndex: number): void {
  emit('inspect', cycleIndex);
}
</script>

<template>
  <section v-if="cycles.length > 0" class="cycle-banner" :aria-label="t('canvas.dependency.explorer.cyclesRegion')">
    <div v-for="cycle in cycles" :key="cycle.index" class="cycle-card">
      <div class="cycle-head">
        <button type="button" class="cycle-title" @click="inspectCycle(cycle.index)">
          {{ t('canvas.dependency.cycleFrame', { number: cycle.index + 1, count: cycle.members.length }, cycle.members.length) }}
        </button>
        <span class="cycle-meta">{{ t('canvas.dependency.explorer.cycleEdges', { count: cycle.edgeCount }, cycle.edgeCount) }}</span>
      </div>
      <div class="cycle-members">
        <button
          v-for="member in cycle.members"
          :key="member.id"
          type="button"
          class="member-chip"
          :class="{ active: isFocused(member.id) }"
          :aria-pressed="isFocused(member.id)"
          :title="member.card.unit.name"
          @click="selectMember(member.id)"
        >
          <MatrixRowName :name="member.shortName" />
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cycle-banner {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--problem) 6%, var(--surface));
}

.cycle-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px dashed var(--problem);
  border-radius: var(--radius-md);
  background: var(--card);
}

.cycle-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.cycle-title {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--problem);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
}

.cycle-title:hover {
  text-decoration: underline;
}

.cycle-meta {
  color: var(--muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.cycle-members {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.member-chip {
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-xs);
  line-height: 20px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.member-chip:hover {
  border-color: var(--problem);
  background: var(--card-hover);
}

.member-chip.active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--ink-strong);
  box-shadow: 0 0 0 1px var(--accent);
}

.member-chip:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .member-chip {
    transition: none;
  }
}
</style>
