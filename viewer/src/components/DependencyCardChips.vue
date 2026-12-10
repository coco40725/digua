<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { BoundaryChip, BoundaryDirection } from '../filter/dependency-boundary';
import { describeBoundaryName, describeBoundaryTone } from '../layout/boundary-layout';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ chips: { users: BoundaryChip[]; used: BoundaryChip[] }; litKey?: string; describeId: string }>();
const { t } = useI18n();
const ROWS: readonly { direction: BoundaryDirection; icon: 'arrow-up' | 'arrow-down' }[] = [{ direction: 'users', icon: 'arrow-up' }, { direction: 'used', icon: 'arrow-down' }];

function describeChipTitle(chip: BoundaryChip): string {
  const key = chip.item.direction === 'users' ? 'canvas.dependency.boundary.chipUsers' : 'canvas.dependency.boundary.chipUsed';

  return t(key, { name: describeBoundaryName(chip.item), count: chip.edge.count }, chip.edge.count);
}

function describeChipClasses(chip: BoundaryChip): Record<string, boolean> {
  return { [describeBoundaryTone(chip.item)]: true, violation: chip.edge.violation === true, lit: props.litKey === `${chip.item.direction}:${chip.item.id}` };
}

function describeSummary(direction: BoundaryDirection): string {
  const chips = props.chips[direction];
  const names = chips.map(describeChipTitle).join(t('canvas.listSeparator'));

  if (chips.length === 0) {
    return '';
  }

  return t(direction === 'users' ? 'canvas.dependency.boundary.cardUsers' : 'canvas.dependency.boundary.cardUsed', { names });
}
</script>

<template>
  <span class="chips">
    <template v-for="row in ROWS" :key="row.direction">
      <span v-if="chips[row.direction].length > 0" class="chip-row" :class="row.direction">
        <UiIcon :name="row.icon" :size="12" class="chip-icon" />
        <span v-for="chip in chips[row.direction]" :key="chip.item.id" class="chip" :class="describeChipClasses(chip)" :title="describeChipTitle(chip)">{{ describeBoundaryName(chip.item) }}</span>
      </span>
    </template>
    <span :id="describeId" class="sr-only">{{ describeSummary('users') }} {{ describeSummary('used') }}</span>
  </span>
</template>

<style scoped>
.chips {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
  padding-left: 18px;
  position: relative;
}

.chip-icon {
  position: absolute;
  top: 4px;
  left: 0;
  color: var(--faint);
}

.chip {
  box-sizing: border-box;
  max-width: 100%;
  height: 20px;
  padding: 0 7px;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.chip.database {
  border-color: var(--database-line);
  color: var(--database-ink);
}

.chip.external {
  border-color: var(--external-line);
  color: var(--external-ink);
}

.chip.violation {
  border-color: var(--problem);
  color: var(--problem);
}

.chip.lit {
  border-color: var(--ink-strong);
  background: var(--card-hover);
  color: var(--ink-strong);
}

@media (prefers-reduced-motion: reduce) {
  .chip {
    transition: none;
  }
}
</style>
