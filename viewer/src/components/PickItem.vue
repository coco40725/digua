<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { describeTraceStart, findTraceStartParts, TRACE_DIRECTIONS, TRACE_HINTS, TRACE_LABELS } from '../filter/edge-trace';
import type { PickEntry } from '../filter/pick-order';
import BreakableText from './BreakableText.vue';
import IconButton from './IconButton.vue';
import PickNeighbors from './PickNeighbors.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ entry: PickEntry; open: boolean }>();
const emit = defineEmits<{ toggle: []; locate: [] }>();
const state = useReviewContext();
const { t } = useI18n();

const cards = computed(() => (state.mode.value === 'architecture' ? state.focusCanvas.value?.cards : state.canvas.value?.cards) ?? []);
const name = computed(() => describeTraceStart(cards.value, props.entry.targetId));
const parts = computed(() => findTraceStartParts(cards.value, props.entry.targetId));
const direction = computed(() => state.traceStarts.value.get(props.entry.targetId) ?? 'both');
const isHovered = computed(() => props.entry.cardId !== undefined && state.hoveredCardId.value === props.entry.cardId);
const canSoloPick = computed(() => state.mode.value === 'architecture' && state.traceStarts.value.size > 1);

function markHover(hovered: boolean): void {
  state.hoveredCardId.value = hovered ? props.entry.cardId : undefined;
}

const foldLabel = computed(() => (props.open ? t('details.pick.collapseLabel', { name: name.value }) : t('details.pick.expandLabel', { name: name.value })));
const foldTitle = computed(() => (props.open ? t('details.pick.collapseTitle') : t('details.pick.expandTitle')));
const foldIcon = computed((): UiIconName => (props.open ? 'chevron-down' : 'chevron-right'));

function startHover(): void {
  markHover(true);
}

function stopHover(): void {
  markHover(false);
}

function emitLocate(): void {
  emit('locate');
}

function emitToggle(): void {
  emit('toggle');
}

function removePick(): void {
  state.removeTraceStart(props.entry.targetId);
}

function selectOnlyPick(): void {
  state.selectOnlyStart(props.entry.targetId);
}
</script>

<template>
  <li class="pick" :class="{ open, nested: entry.nested, hovered: isHovered }" @mouseenter="startHover" @mouseleave="stopHover" @focusin="startHover" @focusout="stopHover">
    <div class="pick-head">
      <UiIcon v-if="entry.nested" class="nest-mark" name="level-down" :size="12" />
      <span class="pick-number" aria-hidden="true">{{ entry.number }}</span>
      <button type="button" class="pick-name" :title="t('details.pick.locateTitle', { name })" :aria-label="t('details.pick.locateLabel', { number: entry.number, name })" @click="emitLocate">
        <BreakableText class="main" :text="parts.name" />
        <BreakableText v-if="parts.owner && !entry.nested" class="owner" :text="parts.owner" />
      </button>
      <span v-if="direction !== 'both'" class="direction" :class="direction">{{ TRACE_LABELS[direction] }}</span>
      <button type="button" class="fold" :aria-expanded="open" :aria-label="foldLabel" :title="foldTitle" @click="emitToggle">
        <UiIcon :name="foldIcon" :size="12" />
      </button>
      <IconButton class="remove" icon="close" :label="t('details.pick.removeLabel', { name })" :title="t('details.pick.removeTitle')" @click="removePick" />
    </div>
    <template v-if="open">
      <div class="segmented" role="group" :aria-label="t('details.pick.directionsLabel', { name })">
        <button
          v-for="option in TRACE_DIRECTIONS"
          :key="option"
          :class="[option, { active: direction === option }]"
          :aria-pressed="direction === option"
          :title="TRACE_HINTS[option]"
          @click="state.applyTraceDirection(entry.targetId, option)"
        >
          {{ TRACE_LABELS[option] }}
        </button>
      </div>
      <div class="hint-row">
        <p class="direction-hint">{{ TRACE_HINTS[direction] }}</p>
        <button v-if="canSoloPick" type="button" class="only-pick" @click="selectOnlyPick">{{ t('details.pick.onlyThis') }}</button>
      </div>
      <PickNeighbors :target-id="entry.targetId" />
    </template>
  </li>
</template>

<style scoped>
.pick {
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
}

.pick.open {
  padding-bottom: 8px;
  border-color: var(--border);
  background: var(--card);
}

.pick.hovered {
  background: var(--card-hover);
}

.nest-mark {
  flex-shrink: 0;
  margin-right: -2px;
  color: var(--muted);
}

.pick-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
}

.pick-number {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 9px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 11px;
  font-weight: 700;
}

.pick-name {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.main {
  min-width: 0;
  color: var(--ink);
  font-family: var(--font-code);
  font-size: 13px;
  font-weight: 400;
  overflow-wrap: anywhere;
}

.owner {
  min-width: 0;
  color: var(--muted);
  font-family: var(--font-code);
  font-size: 11px;
  overflow-wrap: anywhere;
}

.hint-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin-top: 6px;
  padding: 0 2px;
}

.direction-hint {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.only-pick {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.only-pick:hover {
  text-decoration: underline;
}

.direction {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 11px;
}

.direction.down {
  color: var(--accent);
}

.direction.up {
  color: var(--upstream);
}

.fold,
.remove {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.fold:hover,
.remove:hover {
  background: var(--card-hover);
  color: var(--ink);
}

.segmented {
  display: flex;
  margin-top: 6px;
  padding: 2px;
  border-radius: 6px;
  background: var(--subtle);
}

.segmented button {
  flex: 1;
  height: 26px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
}

.segmented button.active {
  background: var(--surface);
  color: var(--accent);
  font-weight: 600;
  box-shadow: 0 1px 2px var(--shadow);
}

.segmented button.up.active {
  color: var(--upstream);
}
</style>
