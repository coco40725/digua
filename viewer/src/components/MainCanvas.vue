<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, ref, watch } from 'vue';
import { useCanvasTabSwitch } from '../composables/useCanvasTabSwitch';
import { useReviewContext } from '../composables/useReviewState';
import type { Selection } from '../composables/useCanvasNavigation';
import { findMemberSymbol } from '../view-data/card-keys';
import { findNode } from '../view-data/lookups';
import type { Region } from '../view-data/regions';
import { describeTraceStart } from '../filter/edge-trace';
import CanvasLegend from './CanvasLegend.vue';
import ChecksPane from './ChecksPane.vue';
import DependencyCanvas from './DependencyCanvas.vue';
import DependencyTrail from './DependencyTrail.vue';
import FlowCanvas from './FlowCanvas.vue';
import { findRouteDetailTarget, ROUTE_VIA_PREFIX } from '../layout/route-columns';
import { describeMechanismTitle, isMechanismCard } from '../layout/mechanism-canvas';
import FocusPane from './FocusPane.vue';
import SchemaPane from './SchemaPane.vue';
import SplitDivider from './SplitDivider.vue';

const state = useReviewContext();
const { t } = useI18n();
const isReview = computed(() => state.mode.value === 'review');
const isComparing = state.report.base !== state.report.head;
const isArchitecture = computed(() => state.mode.value === 'architecture');
const viewKey = computed(() => `review|${state.selectedKey.value ?? ''}`);
const fitKey = computed(() => [state.mode.value, state.selectedKey.value, state.disabledPathKeys.value.size, state.canvas.value === undefined].join('|'));
const selectedId = computed(() => {
  const selection = state.selection.value;

  if (state.architectureFocus.value !== undefined) {
    return state.architectureFocus.value;
  }

  if (selection?.kind === 'table') {
    return `table:${selection.id}`;
  }

  return selection?.kind === 'class' && isArchitecture.value ? `class:${selection.id}` : selection?.id;
});
const clickableRegions: Region[] = ['database'];
const startIds = computed((): ReadonlySet<string> => new Set(state.traceStarts.value.keys()));
const revealCardId = computed(() => state.cardFocus.value?.cardId ?? (state.lastOpenedTable.value && `structure:${state.lastOpenedTable.value}`));

watch(state.mode, () => {
  state.cardFocus.value = undefined;
});

watch(state.selectedKey, () => {
  state.removeTraceStarts();
  state.cardFocus.value = undefined;
});

watch(state.lastOpenedTable, () => {
  state.cardFocus.value = undefined;
});

function openCanvasTab(): void {
  state.layout.leftTab.value = 'canvas';
  state.layout.listCollapsed.value = false;
  state.layout.canvasPanelView.value = 'focus';
}

const showFocus = state.showFocus;
const isTabbed = computed(() => state.layout.focusLayout.value === 'tabs');
const showTabs = computed(() => isTabbed.value && showFocus.value);
const schemaCount = computed(() => state.schemaSummaries.value.length);
const hasSchema = computed(() => schemaCount.value > 0);
const isSchemaActive = computed(() => state.schemaOpen.value);
const isChecksActive = computed(() => isArchitecture.value && state.checksOpen.value);
const showWorkspaceTabs = computed(() => isArchitecture.value || hasSchema.value);
const isMapHidden = computed(() => showTabs.value && state.layout.canvasTab.value === 'focus');
const isFocusHidden = computed(() => isTabbed.value && state.layout.canvasTab.value === 'map');
const isMapTabActive = computed(() => !isSchemaActive.value && !isChecksActive.value && (!isArchitecture.value || !showTabs.value || !isMapHidden.value));
const isFocusTabActive = computed(() => !isSchemaActive.value && !isChecksActive.value && showTabs.value && isMapHidden.value);
const primaryTabLabel = computed(() => t(isArchitecture.value ? 'canvas.main.dependencies' : 'canvas.main.impact'));
const guardBadge = computed(() => {
  const { block, warn, uncovered } = state.guards.value.counts;

  if (block > 0) return { tone: 'block', text: String(block) };
  if (warn > 0) return { tone: 'warn', text: String(warn) };
  if (uncovered > 0) return { tone: 'uncovered', text: String(uncovered) };

  return { tone: 'pass', text: '✓' };
});

const { focusCount } = useCanvasTabSwitch(state);
const focusWidth = ref(Math.round(window.innerWidth * 0.42));
const ROUTE_FOCUS_SHARE = 0.6;

watch(() => state.isRouteView.value || state.isMechanismView.value, (isRoute) => {
  focusWidth.value = isRoute ? Math.max(focusWidth.value, Math.round(window.innerWidth * ROUTE_FOCUS_SHARE)) : focusWidth.value;
});
const focusTitle = computed(() => {
  if (state.isMechanismView.value) {
    return describeMechanismTitle(state.mechanismSeeds.value);
  }

  if (state.routeCount.value > 0) {
    return t('canvas.main.routeCount', { count: state.routeCount.value }, state.routeCount.value);
  }

  const names = [...state.traceStarts.value.keys()].map((targetId) => describeTraceStart(state.focusCanvas.value?.cards ?? state.canvas.value?.cards ?? [], targetId));

  return names.length > 2 ? t('canvas.namesAndMore', { names: names.slice(0, 2).join(t('canvas.listSeparator')), count: names.length }) : names.join(t('canvas.listSeparator'));
});

function removeOnPane(): void {
  state.select(undefined);

  if (!isArchitecture.value) {
    state.removeTraceStarts();
  }
}

const hasChangedCard = computed(() => state.canvas.value?.cards.some((card) => card.changed) ?? false);

function locateRouteCard(cardId: string): void {
  const target = state.focusCanvas.value?.cards.find((card) => card.id === cardId)?.mapTarget;

  if (target !== undefined) {
    state.locateCanvasCard(target);
  }
}
const ROUTE_CARD = /^route-(page|api|hop|end):/;

function openFocusCard(targetId: string): void {
  state.removeMechanismSeeds();

  if (state.isRouteView.value) {
    state.architecturePathKeys.value = new Set();
  }

  if (!state.traceStarts.value.has(targetId)) {
    state.toggleTraceStart(targetId);
  }

  state.closeSchema();
  state.closeChecks();
  state.layout.canvasTab.value = 'focus';
  openCanvasTab();
  state.showReviewCard(targetId);
}

function locateMechanismCard(targetId: string): void {
  const node = state.findMechanismNode(targetId);

  if (node !== undefined) {
    state.locateCanvasCard(`class:${node.card}`);
  }
}

function toggleFocus(targetId: string): void {
  if (isMechanismCard(targetId)) {
    locateMechanismCard(targetId);

    return;
  }

  if (targetId.startsWith(ROUTE_VIA_PREFIX)) {
    state.toggleRouteVia(targetId);

    return;
  }

  if (ROUTE_CARD.test(targetId)) {
    locateRouteCard(targetId);

    return;
  }

  state.toggleTraceStart(targetId);

  if (state.traceStarts.value.has(targetId)) {
    openCanvasTab();
  }
}

function describeCardDetails(cardId: string): Selection | 'schema' | undefined {
  const [prefix] = cardId.split(':');

  if (prefix === 'database') {
    return 'schema';
  }

  if (prefix === 'table' || prefix === 'structure') {
    return { kind: 'table', id: cardId.slice(cardId.indexOf(':') + 1) };
  }

  if (prefix === 'external' || prefix === 'class') {
    return { kind: prefix === 'external' ? 'external' : 'class', id: cardId.slice(cardId.indexOf(':') + 1) };
  }

  if (prefix === 'project' || prefix === 'module') {
    return undefined;
  }

  return { kind: findNode(state.report, cardId) === undefined ? 'class' : 'symbol', id: cardId };
}

function describeMemberDetails(rowId: string, cardId: string): Selection {
  const classKey = rowId.slice(0, rowId.indexOf('#'));
  const symbolId = findMemberSymbol(state.report, classKey, rowId.slice(classKey.length + 1));

  return symbolId === undefined ? { kind: 'class', id: cardId.replace(/^class:/, '') } : { kind: 'symbol', id: symbolId };
}

function describeRouteDetails(cardId: string): Selection | 'schema' | undefined {
  const card = state.focusCanvas.value?.cards.find((candidate) => candidate.id === cardId);
  const detailTarget = card === undefined ? undefined : findRouteDetailTarget(card);

  if (detailTarget === undefined || card?.mapTarget === undefined) {
    return undefined;
  }

  return detailTarget.includes('#') ? describeMemberDetails(detailTarget, card.mapTarget) : describeCardDetails(detailTarget);
}

function describeDetails(targetId: string, cardId: string): Selection | 'schema' | undefined {
  if (isMechanismCard(cardId)) {
    const node = state.findMechanismNode(targetId);

    return node && { kind: 'symbol', id: node.id };
  }

  if (ROUTE_CARD.test(cardId)) {
    return describeRouteDetails(cardId);
  }

  if (targetId === cardId) {
    return describeCardDetails(cardId);
  }

  if (/^(module|project):/.test(targetId)) {
    return undefined;
  }

  if (/^(class|table):/.test(targetId)) {
    return describeCardDetails(targetId);
  }

  if (targetId.startsWith('col:')) {
    return describeCardDetails(cardId);
  }

  return targetId.includes('#') ? describeMemberDetails(targetId, cardId) : { kind: 'symbol', id: targetId };
}

function openDetails(targetId: string, cardId: string): void {
  const details = describeDetails(targetId, cardId);

  if (details === 'schema') {
    state.openSchema();
  } else if (details !== undefined) {
    state.select(details);
  }
}

function selectRow(rowId: string): void {
  toggleFocus(rowId);
}

function describeEmptyCanvas(): string {
  if (state.layoutPending.value) {
    return t('canvas.layoutPending');
  }

  return t('canvas.main.emptyReview');
}

const focusStyle = computed(() => (isTabbed.value ? undefined : { width: `${focusWidth.value}px` }));

function showMapTab(): void {
  state.closeSchema();
  state.closeChecks();
  state.layout.canvasTab.value = 'map';
}

function showFocusTab(): void {
  state.closeSchema();
  state.closeChecks();
  state.layout.canvasTab.value = 'focus';
}

function showSchemaTab(): void {
  state.closeChecks();
  state.openSchema(state.schemaFocus.value);
}

function showChecksTab(): void {
  state.openChecks();
}

function showAllCards(): void {
  state.layout.changesOnly.value = false;
}

function saveCanvasZoom(zoom: number | undefined): void {
  state.layout.canvasZoom.value = zoom;
}

function markHoveredCard(cardId: string | undefined): void {
  state.hoveredCardId.value = cardId;
}

function openAllTables(): void {
  state.openSchema();
}

function toggleFoldedCard(cardId: string): void {
  state.toggleCard(cardId);
}

function toggleCardTable(cardId: string): void {
  state.toggleTable(cardId.slice(cardId.indexOf(':') + 1));
}
</script>

<template>
  <div v-if="showWorkspaceTabs" class="canvas-tabs" role="tablist" :aria-label="t('canvas.main.tabs')">
    <button type="button" role="tab" :aria-selected="isMapTabActive" :class="{ active: isMapTabActive }" @click="showMapTab">{{ primaryTabLabel }}</button>
    <button v-if="showTabs" type="button" role="tab" :aria-selected="isFocusTabActive" :class="{ active: isFocusTabActive }" :title="t('canvas.focus.title', { title: focusTitle })" @click="showFocusTab">
      <span class="tab-title">{{ t('canvas.focus.label') }}</span>
      <span class="tab-count">{{ focusCount }}</span>
    </button>
    <button v-if="hasSchema" type="button" role="tab" :aria-selected="isSchemaActive" :class="{ active: isSchemaActive }" @click="showSchemaTab">
      <span class="tab-title">{{ t('canvas.main.schema') }}</span>
      <span class="tab-count">{{ schemaCount }}</span>
    </button>
    <button v-if="isArchitecture" type="button" role="tab" :aria-selected="isChecksActive" :class="{ active: isChecksActive }" @click="showChecksTab">
      <span class="tab-title">{{ t('guards.tab') }}</span>
      <span class="tab-count" :class="guardBadge.tone">{{ guardBadge.text }}</span>
    </button>
  </div>
  <ChecksPane v-if="isChecksActive" />
  <SchemaPane v-else-if="isSchemaActive" />
  <div v-else class="canvas-split" :class="{ tabbed: isTabbed }">
    <div class="map-side" :class="{ 'is-hidden': isMapHidden }" :aria-hidden="isMapHidden">
    <DependencyTrail v-if="isArchitecture" />
    <DependencyCanvas v-if="isArchitecture" class="map-layer" :selected-ids="startIds" @focus="openFocusCard" />
    <div v-else class="map-layer">
    <FlowCanvas
      flow-id="main"
      :canvas="state.canvas.value"
      :fit-key="fitKey"
      :view-key="viewKey"
      :zoom="state.layout.canvasZoom.value"
      @zoom="saveCanvasZoom"
      :selected-id="selectedId"
      :clickable-regions="clickableRegions"
      @card="toggleFocus"
      @row="selectRow"
      @details="openDetails"
      @region="openAllTables"
      @toggle="toggleFoldedCard"
      @structure="toggleCardTable"
      @card-depth="state.applyCardDepth"
      :reveal-card-id="revealCardId"
      :reveal-tick="state.cardFocus.value?.tick"
      @pane="removeOnPane"
      :hovered-id="state.hoveredCardId.value"
      :details-for="(targetId, cardId) => describeDetails(targetId, cardId) !== undefined"
      :start-at-change="isComparing"
      :trace-starts="[...state.traceStarts.value]"
      @hover="markHoveredCard"
    >
      <p v-if="!state.canvas.value || state.canvas.value.cards.length === 0" class="empty">
        {{ describeEmptyCanvas() }}
      </p>
      <div v-else-if="isReview && state.layout.changesOnly.value && !hasChangedCard" class="empty no-changes">
        <p>{{ t('canvas.main.noChanges') }}</p>
        <button type="button" @click="showAllCards">{{ t('canvas.main.showAllCards') }}</button>
      </div>
      <CanvasLegend view="review" />
    </FlowCanvas>
    </div>
    </div>
    <Transition name="focus-slide">
      <div v-if="showFocus" class="focus-side" :class="{ 'is-hidden': isFocusHidden }" :aria-hidden="isFocusHidden" :style="focusStyle">
        <SplitDivider v-if="!isTabbed" v-model="focusWidth" measure="trailing" :min="360" :max="1600" :label="t('canvas.main.resizeFocus')" />
        <FocusPane :title="focusTitle" :selected-id="selectedId" :details-for="(targetId, cardId) => describeDetails(targetId, cardId) !== undefined" @card="toggleFocus" @row="selectRow" @details="openDetails" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.canvas-split {
  position: relative;
  isolation: isolate;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.map-side {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.map-layer {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.tabbed .focus-side {
  position: absolute;
  inset: 0;
  max-width: none;
}

.is-hidden {
  z-index: -1;
  opacity: 0;
  pointer-events: none;
}

.canvas-tabs {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-5) 0;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.canvas-tabs button {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  max-width: 420px;
  height: 32px;
  margin-bottom: -1px;
  padding: 0 var(--space-3);
  border: 1px solid transparent;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: transparent;
  color: var(--muted);
  font-size: var(--text-sm);
  cursor: pointer;
}

.canvas-tabs button:hover {
  color: var(--text);
}

.canvas-tabs button.active {
  border-color: var(--border);
  border-bottom-color: var(--bg);
  background: var(--bg);
  color: var(--ink-strong);
  font-weight: 600;
}

.tab-title {
  white-space: nowrap;
}

.tab-count {
  flex-shrink: 0;
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--border);
  color: var(--text);
  font-size: 11px;
  line-height: 18px;
  text-align: center;
}

.tab-count.block { background: color-mix(in srgb, var(--write) 22%, transparent); color: var(--write); }
.tab-count.warn { background: color-mix(in srgb, var(--change) 22%, transparent); color: var(--change); }
.tab-count.pass { background: color-mix(in srgb, var(--added) 20%, transparent); color: var(--added); }
.tab-count.uncovered { background: var(--subtle); color: var(--muted); }

.focus-side {
  display: flex;
  flex-shrink: 0;
  min-width: 0;
  max-width: 70%;
}

.focus-slide-enter-active,
.focus-slide-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.focus-slide-enter-from,
.focus-slide-leave-to {
  opacity: 0;
  transform: translateX(40px);
}

@media (prefers-reduced-motion: reduce) {
  .focus-slide-enter-active,
  .focus-slide-leave-active {
    transition: none;
  }
}

.empty {
  position: absolute;
  inset: 40% 0 auto;
  color: var(--muted);
  text-align: center;
}

.no-changes {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
}

.no-changes p {
  margin: 0;
}

.no-changes button {
  height: 30px;
  padding: 0 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 50%, transparent);
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
  pointer-events: auto;
  cursor: pointer;
}
</style>
