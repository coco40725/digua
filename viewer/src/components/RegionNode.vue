<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useCanvasContext } from '../composables/useCanvasContext';
import type { IconName } from '../view-data/card-icons';
import { REGION_LABELS } from '../view-data/regions';
import KindIcon from './KindIcon.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ nodeId: string }>();
const context = useCanvasContext();
const { t } = useI18n();
const box = computed(() => context.regionsById.value.get(props.nodeId));
const clickable = computed(() => box.value !== undefined && context.clickableRegions.has(box.value.region));
const groupIcon = computed((): IconName => {
  if (box.value?.anchorId !== undefined) {
    return box.value.region === 'backend' ? 'class' : 'file';
  }

  if (box.value?.level === 1) {
    return 'project';
  }

  return box.value?.region === 'backend' ? 'namespace' : 'folder';
});
const emptyNotes = { frontend: t('canvas.regionNode.noFrontend'), backend: t('canvas.regionNode.noBackend'), database: t('canvas.regionNode.noDatabase'), external: t('canvas.regionNode.noExternal') };

function collapseDepth(): void {
  const anchorId = box.value?.anchorId;
  const depthKey = box.value?.depthKey;

  if (!anchorId || !depthKey) return;

  context.markAnchor(anchorId);
  context.applyCardDepth(depthKey, false);
}

function collapseToCard(): void {
  const toggleKey = box.value?.toggleKey;

  if (!toggleKey) return;

  context.markAnchor(toggleKey);
  context.toggleCard(toggleKey);
}

function forwardRegionPress(): void {
  if (box.value) context.pressRegion(box.value.region);
}

const regionClasses = computed(() => {
  const shown = box.value;

  if (!shown) return [];

  const level = shown.level ?? 0;
  const isFlashed = context.flashedId.value === `region:${shown.key ?? shown.region}`;

  return [shown.region, `level-${Math.min(level, 2)}`, { nested: level > 2, frame: shown.anchorId !== undefined, flash: isFlashed }];
});
</script>

<template>
  <div v-if="box" class="region" :class="regionClasses" :style="{ width: `${box.width}px`, height: `${box.height}px` }">
    <div v-if="box.level" class="group-heading">
      <KindIcon :name="groupIcon" :size="15" class="group-icon" />
      <h3 class="heading" :title="box.hint ?? box.label">{{ box.label }}</h3>
      <span v-if="box.caption" class="caption">{{ box.caption }}</span>
      <button v-if="box.depthKey && box.anchorId" type="button" class="collapse nodrag nopan" :title="t('canvas.regionNode.collapseTitle', { hint: box.hint })" :aria-label="t('canvas.card.collapse')" @click="collapseDepth">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button v-if="box.toggleKey" type="button" class="collapse nodrag nopan" :title="t('canvas.regionNode.collapseToCard')" :aria-label="t('canvas.regionNode.collapseToCard')" @click="collapseToCard">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    </div>
    <div v-else-if="clickable" class="heading-row action-only">
      <button type="button" class="heading clickable" @click="forwardRegionPress">
        <span>{{ t('canvas.regionNode.seeStructure') }} <UiIcon name="arrow-right" :size="12" /></span>
      </button>
    </div>
    <div v-else-if="box.empty" class="heading-row">
      <h3 class="heading">{{ box.label ?? REGION_LABELS[box.region] }}</h3>
    </div>
    <p v-if="box.empty" class="empty">{{ emptyNotes[box.region] }}</p>
  </div>
</template>

<style scoped>
.region {
  border: 1px solid color-mix(in srgb, var(--region-line) 75%, transparent);
  border-radius: 12px;
}

.heading {
  margin: 12px 16px 0;
  white-space: nowrap;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: var(--text-base);
  font-weight: 600;
}

.region.level-0 > .heading-row .heading,
.region.level-0 > .heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border: 1px solid color-mix(in srgb, var(--region-line) 65%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--region-line) 20%, var(--bg));
  font-size: var(--text-sm);
}

.heading-row {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
}

.heading-row.action-only {
  justify-content: flex-end;
}





.region.flash {
  animation: region-flash 1.6s ease-out;
}

@keyframes region-flash {
  0%, 30% {
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  100% {
    box-shadow: inset 0 0 0 0 transparent;
  }
}

.clickable {
  pointer-events: auto;
  cursor: pointer;
}

.clickable span {
  margin-left: 6px;
  color: var(--muted);
  font-size: var(--text-sm);
  font-weight: 400;
}

.clickable:hover span {
  color: var(--accent);
}

.empty {
  margin: 12px 16px;
  white-space: nowrap;
  color: var(--muted);
  font-size: var(--text-sm);
}

.region.level-1 {
  border-left: 1px solid color-mix(in srgb, var(--region-line) 70%, transparent);
  border-radius: 0;
  background: transparent;
}

.region.level-2 {
  border-left: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--region-line) 9%, transparent);
}

.region.frame {
  border: 1px dashed color-mix(in srgb, var(--region-line) 85%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--region-line) 7%, transparent);
}

.region.frame .heading {
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.group-heading {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 28px;
  margin: 12px 12px 0 16px;
}

.group-heading .heading {
  margin: 0;
  white-space: nowrap;
}

.group-icon {
  opacity: 0.85;
}

.caption {
  flex-shrink: 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.collapse {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font-size: var(--text-xs);
  pointer-events: auto;
  cursor: pointer;
}

.collapse:hover {
  border-color: var(--border-strong);
  background: var(--card-hover);
  color: var(--ink);
}

.level-1 .heading {
  color: var(--ink);
  font-size: var(--text-md);
}

.level-2 .heading {
  font-size: var(--text-sm);
  font-weight: 600;
}

.frontend {
  --region-line: var(--frontend-line);

  background: var(--frontend-bg);
  color: var(--frontend-ink);
}

.backend {
  --region-line: var(--backend-line);

  background: var(--backend-bg);
  color: var(--backend-ink);
}

.database {
  --region-line: var(--database-line);

  background: var(--database-bg);
  color: var(--database-ink);
}

.external {
  --region-line: var(--external-line);

  background: var(--external-bg);
  color: var(--external-ink);
}
</style>
