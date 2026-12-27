<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Handle, Position } from '@vue-flow/core';
import { computed } from 'vue';
import { hasSelectedText } from '../composables/text-selection';
import { useCanvasContext } from '../composables/useCanvasContext';
import { ICON_LABELS, resolveCardIcon, resolveRowIcon } from '../view-data/card-icons';
import { readCardWidth } from '../layout/card-width';
import type { CardRow } from '../view-data/card-model';
import { isRouteText } from '../layout/code-text';
import DetailsButton from './DetailsButton.vue';
import KindIcon from './KindIcon.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ cardId: string }>();
const { t } = useI18n();
const context = useCanvasContext();
const card = computed(() => context.cardsById.value.get(props.cardId));
const selected = computed(() => context.selectedId.value);
const holdsSelection = computed(() => card.value?.members.some((row) => row.id === selected.value) ?? false);
const isTraceStart = computed(() => card.value !== undefined && (context.tracedIds.value.has(card.value.id) || card.value.members.some((row) => context.tracedIds.value.has(row.id))));
const subline = computed(() => card.value?.location ?? (card.value?.detail === card.value?.title ? '' : card.value?.detail) ?? '');
const cardClasses = computed(() => {
  const shown = card.value;

  if (!shown) return [];

  const isSelected = selected.value === shown.id || holdsSelection.value;
  const isHovered = context.hoveredId.value === shown.id;
  const isFlashed = context.flashedId.value === shown.id;
  const isLit = context.litIds.value.has(shown.id);
  const hasTrace = context.tracedIds.value.size > 0;
  const changeClass = shown.changeTone ? `change-${shown.changeTone}` : '';

  return [shown.region, shown.kind, changeClass, {
    panel: shown.structure === 'panel',
    changed: shown.changed,
    dimmed: shown.dimmed,
    dashed: shown.dashed,
    selected: isSelected,
    'trace-start': isTraceStart.value,
    hovered: isHovered,
    flash: isFlashed,
    revealed: shown.revealed === true,
    'on-trace': !isTraceStart.value && isLit,
    'off-trace': hasTrace && !isLit,
  }];
});
const stepToggleIcon = computed(() => (card.value?.expanded ? 'chevron-up' : 'chevron-down'));
const isStructureOpen = computed(() => card.value?.structure === 'open');
const structureTitle = computed(() => t(isStructureOpen.value ? 'canvas.card.hideStructure' : 'canvas.card.showStructure'));
const structureLabel = computed(() => t(isStructureOpen.value ? 'canvas.card.collapse' : 'canvas.card.fullStructure'));

function forwardCardPress(): void {
  if (hasSelectedText()) return;

  context.pressCard(props.cardId);
}

function forwardRowPress(rowId: string): void {
  if (hasSelectedText()) return;

  context.pressRow(rowId, props.cardId);
}

function markRowLeft(): void {
  context.markHoveredRow(undefined);
}

function openCardDetails(): void {
  context.pressDetails(props.cardId, props.cardId);
}

function toggleCardStructure(): void {
  context.toggleStructure(props.cardId);
}

function toggleMoreRows(): void {
  context.markAnchor(props.cardId);
  context.toggleCard(props.cardId);
}

function openSkipped(): void {
  const skipped = card.value?.skipped;

  if (!skipped) return;

  context.markAnchor(props.cardId);
  context.applyCardDepth(skipped.key, true);
}

function applyDepth(open: boolean): void {
  const depthToggle = card.value?.depthToggle;

  if (!depthToggle) return;

  context.markAnchor(props.cardId);
  context.applyCardDepth(depthToggle.key, open);
}

function closeDepth(): void {
  applyDepth(false);
}

function openNextDepth(): void {
  applyDepth(true);
}

function openAllBelow(): void {
  const depthToggle = card.value?.depthToggle;

  if (!depthToggle) return;

  context.markAnchor(props.cardId);
  (depthToggle.openKeys ?? [depthToggle.key]).forEach((key) => context.applyCardDepth(key, true));
}

const findRowIcon = (icon: Parameters<typeof resolveRowIcon>[2]) => (card.value ? resolveRowIcon(card.value.kind, card.value.region, icon) : 'method');

const GENERIC_TAGS = new Set([t('canvas.tag.file'), t('canvas.tag.class'), t('canvas.tag.interface'), t('canvas.tag.page'), t('canvas.tag.frontend'), t('canvas.tag.backend'), t('canvas.tag.folder'), t('canvas.tag.namespace'), t('canvas.tag.project')]);
const CHANGE_MARKS: Partial<Record<string, string>> = { added: 'A', modified: 'M', changed: 'M', removed: 'D' };

function describeRowClasses(row: CardRow) {
  const isTraced = context.tracedIds.value.has(row.id);
  const isLit = context.litIds.value.has(row.id);

  return [row.tone, { dimmed: row.dimmed, indent: row.indent, selected: selected.value === row.id, 'trace-start': isTraced, 'on-trace': !isTraced && isLit, 'on-relation': context.relationRowIds.value.has(row.id) }];
}
</script>

<template>
  <div
    v-if="card"
    class="card"
    :class="cardClasses"
    :style="{ width: `${readCardWidth(card)}px`, height: `${card.height}px` }"
  >
    <Handle id="in" type="target" :position="Position.Left" :connectable="false" class="card-handle" />
    <header @click="forwardCardPress">
      <div class="kind-bar">
        <span v-if="context.traceNumbers.value.has(card.id)" class="pick-number" :title="t('canvas.card.pickNumber', { number: context.traceNumbers.value.get(card.id) })">{{ context.traceNumbers.value.get(card.id) }}</span>
        <span class="kind" :title="card.tag"><KindIcon v-if="card.kindIcon !== null" :name="card.kindIcon ?? resolveCardIcon(card.kind, card.region)" :size="13" /><span :class="{ 'sr-only': GENERIC_TAGS.has(card.tag) }">{{ card.tag }}</span></span>
        <button v-if="card.stepToggle" type="button" class="step-toggle nodrag nopan" :aria-expanded="card.expanded">{{ card.stepToggle }}<UiIcon :name="stepToggleIcon" :size="12" /></button>
        <button v-if="card.skipped" type="button" class="skipped-tag" :title="t('canvas.card.skippedTitle', { label: card.skipped.label })" :aria-label="t('canvas.card.skippedLabel', { label: card.skipped.label })" @click.stop="openSkipped"><UiIcon name="more" :size="12" />{{ card.skipped.count }}</button>
        <button v-if="card.depthToggle && !card.depthToggle.open" class="depth-back" :title="`${card.depthToggle.label}：${card.depthToggle.hint}`" :aria-label="card.depthToggle.label" @click.stop="closeDepth"><UiIcon name="chevron-up" :size="12" /></button>
        <button v-if="card.structure === 'panel'" class="close" :title="t('canvas.card.close')" :aria-label="t('canvas.card.closeStructure')" @click.stop="toggleCardStructure"><UiIcon name="close" :size="12" /></button>
      </div>
      <div class="title-row" :class="{ focused: selected === card.id }">
        <span class="title nodrag nopan" :class="{ code: isRouteText(card.title) }" :title="card.titleHint ?? card.title">{{ card.title }}</span>
        <DetailsButton v-if="context.hasDetails(card.id, card.id)" @press="openCardDetails" />
        <button v-if="card.structure === 'closed' || card.structure === 'open'" class="structure-toggle" :title="structureTitle" @click.stop="toggleCardStructure">
          {{ structureLabel }}<UiIcon v-if="card.structure !== 'open'" name="arrow-right" :size="12" />
        </button>
      </div>
      <div class="subline nodrag nopan" :class="{ code: isRouteText(subline) }" :title="subline"><KindIcon v-if="card.detailKind && subline" class="subline-kind" :name="card.detailKind" />{{ subline }}<span v-if="card.lineage" class="lineage code"><template v-if="subline"> · </template>{{ card.lineage }}</span></div>
    </header>
    <ul v-if="card.members.length > 0" class="members">
      <li
        v-for="row in card.members"
        :key="row.id"
        :class="describeRowClasses(row)"
        :title="row.hint"
        @click="forwardRowPress(row.id)"
        @mouseenter="context.markHoveredRow(row.id)"
        @mouseleave="markRowLeft"
      >
        <Handle :id="`in:${row.id}`" type="target" :position="Position.Left" :connectable="false" />
        <span v-if="context.traceNumbers.value.has(row.id)" class="pick-number" :title="t('canvas.card.pickNumber', { number: context.traceNumbers.value.get(row.id) })">{{ context.traceNumbers.value.get(row.id) }}</span>
        <span class="row-icon" :title="ICON_LABELS[findRowIcon(row.icon)]"><KindIcon :name="findRowIcon(row.icon)" /></span>
        <span class="label nodrag nopan">{{ row.label }}</span>
        <span v-if="row.signature" class="signature code nodrag nopan">{{ row.signature }}</span>
        <span v-if="row.note && CHANGE_MARKS[row.tone]" class="change-mark" :class="row.tone" :title="t('canvas.card.changedNote', { note: row.note })" :aria-label="row.note">{{ CHANGE_MARKS[row.tone] }}</span>
        <span v-else-if="row.note" class="note">{{ row.note }}</span>
        <DetailsButton v-if="context.hasDetails(row.id, card.id)" @press="context.pressDetails(row.id, card.id)" />
        <Handle :id="`out:${row.id}`" type="source" :position="Position.Right" :connectable="false" />
      </li>
    </ul>
    <button v-if="card.moreLabel" class="more" :class="{ 'only-row': card.members.length === 0 }" @click.stop="toggleMoreRows">{{ card.moreLabel }}</button>
    <div v-if="card.depthToggle?.open" class="depth-row">
      <button
        type="button"
        class="more depth-open"
        :class="{ 'has-changes': card.depthToggle.changed }"
        :title="t('canvas.card.openAll', { hint: card.depthToggle.hint })"
        @click.stop="openAllBelow"
      >
        <UiIcon name="chevron-down" :size="12" />{{ card.depthToggle.label }}
      </button>
      <button v-if="card.depthToggle.openKeys === undefined || card.depthToggle.openKeys.length > 1" type="button" class="depth-step" :title="t('canvas.card.openNextLevel')" :aria-label="t('canvas.card.openNextLevel')" @click.stop="openNextDepth"><UiIcon name="level-down" :size="13" /></button>
    </div>
    <ul v-if="card.footer.length > 0" class="footer nodrag nopan">
      <li v-for="line in card.footer" :key="line" :title="line">{{ line }}</li>
    </ul>
    <Handle id="out" type="source" :position="Position.Right" :connectable="false" class="card-handle" />
    <Handle id="in-top" type="target" :position="Position.Top" :connectable="false" />
    <Handle id="in-right" type="target" :position="Position.Right" :connectable="false" class="card-handle" />
    <Handle id="out-top" type="source" :position="Position.Top" :connectable="false" />
    <Handle id="in-bottom" type="target" :position="Position.Bottom" :connectable="false" />
    <Handle id="out-bottom" type="source" :position="Position.Bottom" :connectable="false" />
  </div>
</template>

<style scoped src="./card-node.css"></style>
