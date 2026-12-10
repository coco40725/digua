<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Handle, Position } from '@vue-flow/core';
import { computed } from 'vue';
import { useCanvasContext } from '../composables/useCanvasContext';
import { ICON_LABELS, resolveCardIcon, resolveRowIcon } from '../view-data/card-icons';
import { readCardWidth } from '../layout/card-width';
import { isRouteText } from '../layout/code-text';
import { listCardNotes } from '../filter/note-cards';
import { useReviewContext } from '../composables/useReviewState';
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
const review = useReviewContext();
const cardNotes = computed(() => (card.value ? listCardNotes(review.notePlacement.value, card.value.id, card.value.members.map((row) => row.id)) : []));
function openAllBelow(cardId: string, openKeys: readonly string[]): void {
  context.markAnchor(cardId);
  openKeys.forEach((key) => context.applyCardDepth(key, true));
}

const notePreview = computed(() => cardNotes.value.map((note) => t('canvas.card.notePreview', { author: note.author, text: note.text })).join('\n\n'));
const findRowIcon = (icon: Parameters<typeof resolveRowIcon>[2]) => (card.value ? resolveRowIcon(card.value.kind, card.value.region, icon) : 'method');

const GENERIC_TAGS = new Set([t('canvas.tag.file'), t('canvas.tag.class'), t('canvas.tag.interface'), t('canvas.tag.page'), t('canvas.tag.frontend'), t('canvas.tag.backend'), t('canvas.tag.folder'), t('canvas.tag.namespace'), t('canvas.tag.project')]);
const CHANGE_MARKS: Partial<Record<string, string>> = { added: 'A', modified: 'M', changed: 'M', removed: 'D' };
</script>

<template>
  <div
    v-if="card"
    class="card"
    :class="[card.region, card.kind, card.changeTone ? `change-${card.changeTone}` : '', { panel: card.structure === 'panel', changed: card.changed, dimmed: card.dimmed, dashed: card.dashed, selected: selected === card.id || holdsSelection, 'trace-start': isTraceStart, hovered: context.hoveredId.value === card.id, flash: context.flashedId.value === card.id, revealed: card.revealed === true, 'on-trace': !isTraceStart && context.litIds.value.has(card.id), 'off-trace': context.tracedIds.value.size > 0 && !context.litIds.value.has(card.id) }]"
    :style="{ width: `${readCardWidth(card)}px`, height: `${card.height}px` }"
  >
    <Handle id="in" type="target" :position="Position.Left" :connectable="false" class="card-handle" />
    <header @click="context.pressCard(card.id)">
      <div class="kind-bar">
        <span v-if="context.traceNumbers.value.has(card.id)" class="pick-number" :title="t('canvas.card.pickNumber', { number: context.traceNumbers.value.get(card.id) })">{{ context.traceNumbers.value.get(card.id) }}</span>
        <span class="kind" :title="card.tag"><KindIcon v-if="card.kindIcon !== null" :name="card.kindIcon ?? resolveCardIcon(card.kind, card.region)" :size="13" /><span :class="{ 'sr-only': GENERIC_TAGS.has(card.tag) }">{{ card.tag }}</span></span>
        <button v-if="card.skipped" type="button" class="skipped-tag" :title="t('canvas.card.skippedTitle', { label: card.skipped.label })" :aria-label="t('canvas.card.skippedLabel', { label: card.skipped.label })" @click.stop="context.markAnchor(card.id); context.applyCardDepth(card.skipped.key, true)"><UiIcon name="more" :size="12" />{{ card.skipped.count }}</button>
        <button v-if="cardNotes.length > 0" class="note-count" :title="notePreview" :aria-label="t('canvas.card.notesLabel', { count: cardNotes.length }, cardNotes.length)" @click.stop="review.layout.leftTab.value = 'notes'; review.layout.listCollapsed.value = false">{{ t('canvas.card.notes', { count: cardNotes.length }) }}</button>
        <button v-if="card.depthToggle && !card.depthToggle.open" class="depth-back" :title="`${card.depthToggle.label}：${card.depthToggle.hint}`" :aria-label="card.depthToggle.label" @click.stop="context.markAnchor(card.id); context.applyCardDepth(card.depthToggle.key, false)"><UiIcon name="chevron-up" :size="12" /></button>
        <button v-if="card.structure === 'panel'" class="close" :title="t('canvas.card.close')" :aria-label="t('canvas.card.closeStructure')" @click.stop="context.toggleStructure(card.id)"><UiIcon name="close" :size="12" /></button>
      </div>
      <div class="title-row" :class="{ focused: selected === card.id }">
        <span class="title" :class="{ code: isRouteText(card.title) }" :title="card.titleHint ?? card.title">{{ card.title }}</span>
        <DetailsButton v-if="context.hasDetails(card.id, card.id)" @press="context.pressDetails(card.id, card.id)" />
        <button v-if="card.structure === 'closed' || card.structure === 'open'" class="structure-toggle" :title="t(card.structure === 'open' ? 'canvas.card.hideStructure' : 'canvas.card.showStructure')" @click.stop="context.toggleStructure(card.id)">
          {{ t(card.structure === 'open' ? 'canvas.card.collapse' : 'canvas.card.fullStructure') }}<UiIcon v-if="card.structure !== 'open'" name="arrow-right" :size="12" />
        </button>
      </div>
      <div class="subline" :class="{ code: isRouteText(subline) }" :title="subline"><KindIcon v-if="card.detailKind && subline" class="subline-kind" :name="card.detailKind" />{{ subline }}<span v-if="card.lineage" class="lineage code"> · {{ card.lineage }}</span></div>
    </header>
    <ul v-if="card.members.length > 0" class="members">
      <li
        v-for="row in card.members"
        :key="row.id"
        :class="[row.tone, { dimmed: row.dimmed, indent: row.indent, selected: selected === row.id, 'trace-start': context.tracedIds.value.has(row.id), 'on-trace': !context.tracedIds.value.has(row.id) && context.litIds.value.has(row.id) }]"
        :title="row.hint"
        @click="context.pressRow(row.id, card.id)"
      >
        <Handle :id="`in:${row.id}`" type="target" :position="Position.Left" :connectable="false" />
        <span v-if="context.traceNumbers.value.has(row.id)" class="pick-number" :title="t('canvas.card.pickNumber', { number: context.traceNumbers.value.get(row.id) })">{{ context.traceNumbers.value.get(row.id) }}</span>
        <span class="row-icon" :title="ICON_LABELS[findRowIcon(row.icon)]"><KindIcon :name="findRowIcon(row.icon)" /></span>
        <span class="label">{{ row.label }}</span>
        <span v-if="row.signature" class="signature code">{{ row.signature }}</span>
        <span v-if="row.note && CHANGE_MARKS[row.tone]" class="change-mark" :class="row.tone" :title="t('canvas.card.changedNote', { note: row.note })" :aria-label="row.note">{{ CHANGE_MARKS[row.tone] }}</span>
        <span v-else-if="row.note" class="note">{{ row.note }}</span>
        <DetailsButton v-if="context.hasDetails(row.id, card.id)" @press="context.pressDetails(row.id, card.id)" />
        <Handle :id="`out:${row.id}`" type="source" :position="Position.Right" :connectable="false" />
      </li>
    </ul>
    <button v-if="card.moreLabel" class="more" :class="{ 'only-row': card.members.length === 0 }" @click.stop="context.markAnchor(card.id); context.toggleCard(card.id)">{{ card.moreLabel }}</button>
    <div v-if="card.depthToggle?.open" class="depth-row">
      <button
        type="button"
        class="more depth-open"
        :class="{ 'has-changes': card.depthToggle.changed }"
        :title="t('canvas.card.openAll', { hint: card.depthToggle.hint })"
        @click.stop="openAllBelow(card.id, card.depthToggle.openKeys ?? [card.depthToggle.key])"
      >
        <UiIcon name="chevron-down" :size="12" />{{ card.depthToggle.label }}
      </button>
      <button type="button" class="depth-step" :title="t('canvas.card.openNextLevel')" :aria-label="t('canvas.card.openNextLevel')" @click.stop="context.markAnchor(card.id); context.applyCardDepth(card.depthToggle.key, true)"><UiIcon name="level-down" :size="13" /></button>
    </div>
    <ul v-if="card.footer.length > 0" class="footer">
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
