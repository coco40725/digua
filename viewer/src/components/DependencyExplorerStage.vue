<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DependencyEdge } from '../view-data/architecture';
import type { TraceDirection } from '../filter/edge-trace';
import type { ExplorerFocus, ExplorerRelation, ExplorerRelationTone } from '../layout/dependency-explorer';
import BreakableText from './BreakableText.vue';
import DetailsButton from './DetailsButton.vue';
import DependencyExplorerRelation from './DependencyExplorerRelation.vue';
import IconButton from './IconButton.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

type CurveColor = 'in' | 'out' | 'problem' | 'outside' | 'database' | 'external';

interface ConnectorCurve {
  key: string;
  path: string;
  color: CurveColor;
  dashed: boolean;
}

const MARKERS: readonly CurveColor[] = ['in', 'out', 'problem', 'outside', 'database', 'external'];
const ARROW_GAP = 2;

const props = defineProps<{ focus: ExplorerFocus; direction?: TraceDirection; prefix: string; selected: boolean; locatedId?: string; locateTick: number; describeKinds: (edge: DependencyEdge) => string }>();
const emit = defineEmits<{ pick: [unitId: string]; remove: []; openFocus: []; details: []; openRelation: [relation: ExplorerRelation]; inspect: [relation: ExplorerRelation]; inspectCycle: [cycleIndex: number, focusUnitId: string] }>();
const { t } = useI18n();

const stageBox = ref<HTMLElement>();
const centerCard = ref<HTMLElement>();
const curves = ref<ConnectorCurve[]>([]);
const svgSize = ref({ width: 0, height: 0 });
const hoveredKey = ref<string>();

const unit = computed(() => props.focus.unit.card.unit);
const markerScope = computed(() => props.focus.unit.id.replace(/[^a-zA-Z0-9_-]/g, '_'));
const showUpstream = computed(() => props.direction === undefined || props.direction === 'both' || props.direction === 'up');
const showDownstream = computed(() => props.direction === undefined || props.direction === 'both' || props.direction === 'down');
const visibleUsedByInside = computed(() => (showUpstream.value ? props.focus.usedByInside : []));
const visibleUsedByOutside = computed(() => (showUpstream.value ? props.focus.usedByOutside : []));
const visibleUsesInside = computed(() => (showDownstream.value ? props.focus.usesInside : []));
const visibleUsesOutside = computed(() => (showDownstream.value ? props.focus.usesOutside : []));
const isClass = computed(() => unit.value.kind === 'class');
const kindTag = computed(() => (isClass.value && unit.value.region === 'frontend' ? 'file' : unit.value.kind));
const openIcon = computed((): UiIconName => (isClass.value ? 'arrow-right' : 'chevron-right'));
const openText = computed(() => t(isClass.value ? 'canvas.dependency.explorer.openFocusAction' : 'canvas.dependency.explorer.openLevelAction'));
const openLabel = computed(() => t(isClass.value ? 'canvas.dependency.openFocus' : 'canvas.dependency.openLevel', { name: unit.value.name }));
const usedByTotal = computed(() => visibleUsedByInside.value.length + visibleUsedByOutside.value.length);
const usesTotal = computed(() => visibleUsesInside.value.length + visibleUsesOutside.value.length);
const hasUsedBy = computed(() => usedByTotal.value > 0);
const hasUses = computed(() => usesTotal.value > 0);
const centerClasses = computed(() => [unit.value.region, { selected: props.selected, cycled: props.focus.cycle !== undefined }]);

function buildCurvePath(startX: number, startY: number, endX: number, endY: number): string {
  const control = Math.max(18, Math.abs(endX - startX) * 0.45);

  return `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`;
}

function resolveCurveColor(direction: 'in' | 'out', tone: ExplorerRelationTone): CurveColor {
  if (tone === 'cycle' || tone === 'violation') return 'problem';
  if (tone === 'database' || tone === 'external' || tone === 'outside') return tone;

  return direction;
}

function measureSideCurves(relations: readonly ExplorerRelation[], direction: 'in' | 'out', stageRect: DOMRect, centerRect: DOMRect): ConnectorCurve[] {
  const container = stageBox.value;

  if (container === undefined) return [];

  const anchorX = direction === 'in' ? centerRect.left - stageRect.left - ARROW_GAP : centerRect.right - stageRect.left;
  const anchorY = centerRect.top - stageRect.top + centerRect.height / 2;

  return relations.flatMap((relation) => {
    const key = `${relation.edge.from}->${relation.edge.to}`;
    const card = container.querySelector<HTMLElement>(`[data-rel-key="${CSS.escape(key)}"]`);

    if (card === null) return [];

    const rect = card.getBoundingClientRect();
    const cardY = rect.top - stageRect.top + rect.height / 2;
    const cardX = direction === 'in' ? rect.right - stageRect.left : rect.left - stageRect.left - ARROW_GAP;
    const path = direction === 'in' ? buildCurvePath(cardX, cardY, anchorX, anchorY) : buildCurvePath(anchorX, anchorY, cardX, cardY);

    return [{ key, path, color: resolveCurveColor(direction, relation.tone), dashed: !relation.isInside }];
  });
}

function measureCurves(): void {
  const container = stageBox.value;
  const center = centerCard.value;

  if (container === undefined || center === undefined) {
    curves.value = [];

    return;
  }

  const stageRect = container.getBoundingClientRect();
  const centerRect = center.getBoundingClientRect();

  svgSize.value = { width: Math.ceil(stageRect.width), height: Math.ceil(stageRect.height) };
  curves.value = [
    ...measureSideCurves([...visibleUsedByInside.value, ...visibleUsedByOutside.value], 'in', stageRect, centerRect),
    ...measureSideCurves([...visibleUsesInside.value, ...visibleUsesOutside.value], 'out', stageRect, centerRect),
  ];
}

function scheduleMeasure(): void {
  void nextTick(() => measureCurves());
}

let observer: ResizeObserver | undefined;

onMounted(() => {
  scheduleMeasure();

  if (typeof ResizeObserver !== 'undefined' && stageBox.value !== undefined) {
    observer = new ResizeObserver(() => measureCurves());
    observer.observe(stageBox.value);
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
});

watch(() => [props.focus, props.direction], () => {
  hoveredKey.value = undefined;
  scheduleMeasure();
}, { flush: 'post' });

watch(() => [props.locatedId, props.locateTick] as const, async ([targetId]) => {
  if (targetId === undefined || targetId === props.focus.unit.id) return;

  await nextTick();
  stageBox.value?.querySelector<HTMLElement>(`[data-rel-target="${CSS.escape(targetId)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}, { flush: 'post' });

function isRelationLocated(relation: ExplorerRelation): boolean {
  return props.locatedId !== undefined && props.locatedId !== props.focus.unit.id && props.locatedId === relation.id;
}

function describeCurveClasses(curve: ConnectorCurve): Record<string, boolean> {
  const isLit = hoveredKey.value === curve.key;
  const isFaded = hoveredKey.value !== undefined && !isLit;

  return { [curve.color]: true, dashed: curve.dashed, lit: isLit, faded: isFaded };
}

function formatMarkerEnd(color: CurveColor): string {
  return `url(#explorer-arrow-${markerScope.value}-${color})`;
}

function emitRemove(): void {
  emit('remove');
}

function selectRelation(relation: ExplorerRelation): void {
  emit('pick', relation.id);
}

function inspectRelation(relation: ExplorerRelation): void {
  emit('inspect', relation);
}

function inspectFocusCycle(): void {
  if (props.focus.cycle !== undefined) {
    emit('inspectCycle', props.focus.cycle.index, props.focus.unit.id);
  }
}

function openRelation(relation: ExplorerRelation): void {
  emit('openRelation', relation);
}

function markHoveredKey(key: string | undefined): void {
  hoveredKey.value = key;
}

function emitOpenFocus(): void {
  emit('openFocus');
}

function emitDetails(): void {
  emit('details');
}
</script>

<template>
  <div class="explorer-stage">
    <div v-if="prefix || focus.cycle" class="stage-bar">
      <span v-if="prefix" class="prefix-note">{{ t('canvas.dependency.boundary.prefix', { prefix }) }}</span>
      <span v-if="focus.cycle" class="cycle-note">{{ t('canvas.dependency.cycleFrame', { number: focus.cycle.index + 1, count: focus.cycle.members.length }, focus.cycle.members.length) }}</span>
    </div>
    <div ref="stageBox" class="stage-grid">
      <svg v-if="svgSize.width > 0" class="stage-curves" :width="svgSize.width" :height="svgSize.height" aria-hidden="true">
        <defs>
          <marker
            v-for="marker in MARKERS"
            :id="`explorer-arrow-${markerScope}-${marker}`"
            :key="marker"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" class="arrow-head" :class="marker" />
          </marker>
        </defs>
        <path v-for="curve in curves" :key="curve.key" :d="curve.path" class="curve edge-flow" :class="describeCurveClasses(curve)" :marker-end="formatMarkerEnd(curve.color)" />
      </svg>
      <section class="stage-column" :aria-label="t('canvas.dependency.explorer.usedBy')">
        <header class="column-head upstream" :title="t('canvas.dependency.explorer.usedByHint')">
          <UiIcon name="arrow-right" :size="13" />
          <span>{{ t('canvas.dependency.explorer.usedBy') }}</span>
          <span class="column-count">{{ usedByTotal }}</span>
        </header>
        <p v-if="!hasUsedBy" class="column-empty">{{ t('canvas.dependency.explorer.noneUsedBy') }}</p>
        <div v-if="visibleUsedByInside.length > 0" class="rel-list">
          <DependencyExplorerRelation
            v-for="relation in visibleUsedByInside"
            :key="relation.id"
            :relation="relation"
            :kinds-text="describeKinds(relation.edge)"
            :active="hoveredKey === `${relation.edge.from}->${relation.edge.to}`"
            :located="isRelationLocated(relation)"
            @pick="selectRelation"
            @inspect="inspectRelation"
            @inspect-cycle="inspectFocusCycle"
            @open="openRelation"
            @hover="markHoveredKey"
          />
        </div>
        <div v-if="visibleUsedByOutside.length > 0" class="outside-group">
          <span class="group-label">{{ t('canvas.dependency.explorer.fromOutside') }}</span>
          <DependencyExplorerRelation
            v-for="relation in visibleUsedByOutside"
            :key="relation.id"
            :relation="relation"
            :kinds-text="describeKinds(relation.edge)"
            :active="hoveredKey === `${relation.edge.from}->${relation.edge.to}`"
            :located="isRelationLocated(relation)"
            @pick="selectRelation"
            @inspect="inspectRelation"
            @inspect-cycle="inspectFocusCycle"
            @open="openRelation"
            @hover="markHoveredKey"
          />
        </div>
      </section>
      <div class="center-slot">
        <article ref="centerCard" class="focus-card" :class="centerClasses">
          <div class="focus-top">
            <span class="focus-kind">{{ kindTag }}</span>
            <button
              v-if="focus.cycle"
              type="button"
              class="focus-cycle"
              :title="t('canvas.dependency.explorer.inspectCycle')"
              @click="inspectFocusCycle"
            >{{ t('canvas.dependency.explorer.badgeCycle') }}</button>
            <DetailsButton v-if="isClass" @press="emitDetails" />
            <IconButton class="focus-remove" icon="close" :size="12" :label="t('details.neighbors.remove')" :title="t('details.neighbors.remove')" @click="emitRemove" />
          </div>
          <h2 class="focus-title"><BreakableText :text="unit.name" /></h2>
          <p class="focus-stats">{{ t('canvas.dependency.explorer.focusStats', { usedBy: usedByTotal, uses: usesTotal }) }}</p>
          <button type="button" class="focus-open" :aria-label="openLabel" @click="emitOpenFocus">
            <span>{{ openText }}</span>
            <UiIcon :name="openIcon" :size="14" />
          </button>
        </article>
      </div>
      <section class="stage-column" :aria-label="t('canvas.dependency.explorer.uses')">
        <header class="column-head downstream" :title="t('canvas.dependency.explorer.usesHint')">
          <UiIcon name="arrow-right" :size="13" />
          <span>{{ t('canvas.dependency.explorer.uses') }}</span>
          <span class="column-count">{{ usesTotal }}</span>
        </header>
        <p v-if="!hasUses" class="column-empty">{{ t('canvas.dependency.explorer.noneUses') }}</p>
        <div v-if="visibleUsesInside.length > 0" class="rel-list">
          <DependencyExplorerRelation
            v-for="relation in visibleUsesInside"
            :key="relation.id"
            :relation="relation"
            :kinds-text="describeKinds(relation.edge)"
            :active="hoveredKey === `${relation.edge.from}->${relation.edge.to}`"
            :located="isRelationLocated(relation)"
            @pick="selectRelation"
            @inspect="inspectRelation"
            @inspect-cycle="inspectFocusCycle"
            @open="openRelation"
            @hover="markHoveredKey"
          />
        </div>
        <div v-if="visibleUsesOutside.length > 0" class="outside-group">
          <span class="group-label">{{ t('canvas.dependency.explorer.toOutside') }}</span>
          <DependencyExplorerRelation
            v-for="relation in visibleUsesOutside"
            :key="relation.id"
            :relation="relation"
            :kinds-text="describeKinds(relation.edge)"
            :active="hoveredKey === `${relation.edge.from}->${relation.edge.to}`"
            :located="isRelationLocated(relation)"
            @pick="selectRelation"
            @inspect="inspectRelation"
            @inspect-cycle="inspectFocusCycle"
            @open="openRelation"
            @hover="markHoveredKey"
          />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped src="./dependency-explorer-stage.css"></style>
