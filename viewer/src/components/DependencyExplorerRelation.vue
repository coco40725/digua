<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { hasSelectedText } from '../composables/text-selection';
import type { ExplorerRelation } from '../layout/dependency-explorer';
import MatrixRowName from './MatrixRowName.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ relation: ExplorerRelation; kindsText: string; active: boolean; located?: boolean }>();
const emit = defineEmits<{ pick: [relation: ExplorerRelation]; inspect: [relation: ExplorerRelation]; inspectCycle: [relation: ExplorerRelation]; open: [relation: ExplorerRelation]; hover: [key: string | undefined] }>();
const { t } = useI18n();

const relationKey = computed(() => `${props.relation.edge.from}->${props.relation.edge.to}`);
const toneBadge = computed(() => {
  const tone = props.relation.tone;

  if (tone === 'violation') return t('canvas.dependency.explorer.badgeViolation');
  if (tone === 'cycle') return t('canvas.dependency.explorer.badgeCycle');
  if (tone === 'database') return t('canvas.dependency.external.database');
  if (tone === 'external') return t('canvas.dependency.explorer.badgeExternal');

  return props.relation.isInside ? '' : t('canvas.dependency.explorer.badgeOutside');
});

const cardClasses = computed(() => [props.relation.tone, { outside: !props.relation.isInside, active: props.active, located: props.located === true }]);
const primaryTitle = computed(() => t(props.relation.isInside ? 'canvas.dependency.explorer.focusCard' : 'canvas.dependency.explorer.inspectEdge', { name: props.relation.name }));
const openLabel = computed(() => t('canvas.dependency.boundary.open', { name: props.relation.name }));
const detailLabel = computed(() => t('canvas.dependency.explorer.inspectEdge', { name: props.relation.name }));
const showOpenButton = computed(() => !props.relation.isInside && props.relation.isOpenable);
const refCountText = computed(() => t('canvas.dependency.grid.counts', { count: props.relation.edge.count }, props.relation.edge.count));

function selectCard(): void {
  if (hasSelectedText()) return;

  if (props.relation.isInside) emit('pick', props.relation);
  else emit('inspect', props.relation);
}

function inspectRelation(): void {
  emit('inspect', props.relation);
}

function inspectCycle(): void {
  emit('inspectCycle', props.relation);
}

function openRelation(): void {
  emit('open', props.relation);
}

function markHover(): void {
  emit('hover', relationKey.value);
}

function removeHover(): void {
  emit('hover', undefined);
}
</script>

<template>
  <div
    class="rel-card"
    :class="cardClasses"
    :data-rel-key="relationKey"
    :data-rel-target="relation.id"
    role="button"
    tabindex="0"
    :aria-label="primaryTitle"
    :title="relation.name"
    @mouseenter="markHover"
    @mouseleave="removeHover"
    @focusin="markHover"
    @focusout="removeHover"
    @click="selectCard"
    @keydown.enter.self="selectCard"
    @keydown.space.self.prevent="selectCard"
  >
    <div class="rel-head">
      <MatrixRowName class="rel-name" :name="relation.shortName" />
      <button
        v-if="toneBadge && relation.tone === 'cycle'"
        type="button"
        class="rel-badge cycle clickable"
        :title="t('canvas.dependency.explorer.inspectCycle')"
        @click.stop="inspectCycle"
      >{{ toneBadge }}</button>
      <span v-else-if="toneBadge" class="rel-badge" :class="relation.tone">{{ toneBadge }}</span>
      <button v-if="showOpenButton" type="button" class="rel-action" :aria-label="openLabel" :title="openLabel" @click.stop="openRelation">
        <UiIcon name="chevron-right" :size="13" />
      </button>
    </div>
    <div class="rel-foot">
      <span class="rel-count">{{ refCountText }}</span>
      <span v-if="kindsText" class="rel-kinds">{{ kindsText }}</span>
      <button type="button" class="rel-detail" :aria-label="detailLabel" :title="detailLabel" @click.stop="inspectRelation">
        <UiIcon name="more" :size="13" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.rel-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--card-edge);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  cursor: pointer;
  box-shadow: 0 1px 2px var(--shadow);
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.rel-card:hover,
.rel-card.active {
  background: var(--card-hover);
  border-color: var(--ink-strong);
}

.rel-card.located {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent);
}

.rel-card:focus {
  outline: none;
}

.rel-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.rel-card.outside {
  border-style: dashed;
  background: var(--surface);
  box-shadow: none;
}

.rel-card.database {
  border-color: var(--database-line);
  background: var(--database-bg);
}

.rel-card.external {
  border-color: var(--external-line);
  background: var(--external-bg);
}

.rel-card.cycle,
.rel-card.violation {
  border-color: var(--problem);
}

.rel-head {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.rel-name {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.rel-badge {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  color: var(--muted);
  font-size: 11px;
  line-height: 18px;
}

.rel-badge.cycle,
.rel-badge.violation {
  border-color: var(--problem);
  color: var(--problem);
}

.rel-badge.clickable {
  background: transparent;
  cursor: pointer;
}

.rel-badge.clickable:hover {
  background: color-mix(in srgb, var(--problem) 18%, var(--card));
}

.rel-badge.violation {
  background: var(--problem);
  color: var(--on-accent);
  font-weight: 600;
}

.rel-badge.database {
  border-color: var(--database-line);
  color: var(--database-ink);
}

.rel-badge.external {
  border-color: var(--external-line);
  color: var(--external-ink);
}

.rel-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  color: var(--faint);
  font-size: 12px;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.rel-count {
  color: var(--muted);
  font-weight: 500;
}

.rel-kinds {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.rel-action,
.rel-detail {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--faint);
  cursor: pointer;
}

.rel-detail {
  margin-left: auto;
}

.rel-action {
  border-color: var(--border-strong);
  background: var(--surface);
  color: var(--muted);
}

.rel-action:hover,
.rel-detail:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.rel-action:focus-visible,
.rel-detail:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .rel-card {
    transition: none;
  }
}
</style>
