<script setup lang="ts">
import { computed } from 'vue';
import { useCanvasContext } from '../composables/useCanvasContext';
import type { IconName } from '../lib/card-icons';
import { REGION_LABELS } from '../lib/regions';
import KindIcon from './KindIcon.vue';

const props = defineProps<{ nodeId: string }>();
const context = useCanvasContext();
const box = computed(() => context.canvas.value?.regions.find((region) => `region:${region.key ?? region.region}` === props.nodeId));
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
const shownDepth = computed(() => Math.min(box.value?.depth ?? 0, box.value?.deepestDepth ?? 0));
const depthHint = computed(() => `第 0 層是${box.value?.region === 'frontend' ? '頁面元件' : '入口的類別'}；最深到第 ${box.value?.deepestDepth ?? 0} 層。調整之後，這一區單張點開或收起的卡片都會重設`);
const emptyNotes = { frontend: '沒走到前端', backend: '沒走到後端', database: '沒碰到資料表', external: '沒呼叫外部服務' };
</script>

<template>
  <div v-if="box" class="region" :class="[box.region, `level-${Math.min(box.level ?? 0, 2)}`, { nested: (box.level ?? 0) > 2, frame: box.anchorId !== undefined, flash: context.flashedId.value === `region:${box.key ?? box.region}` }]" :style="{ width: `${box.width}px`, height: `${box.height}px` }">
    <div v-if="box.level" class="group-heading">
      <KindIcon :name="groupIcon" :size="15" class="group-icon" />
      <h3 class="heading" :title="box.hint ?? box.label">{{ box.label }}</h3>
      <span v-if="box.caption" class="caption">{{ box.caption }}</span>
      <button v-if="box.depthKey && box.anchorId" type="button" class="collapse nodrag nopan" :title="box.hint" @click="context.markAnchor(box.anchorId); context.applyCardDepth(box.depthKey, false)">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        收起
      </button>
      <button v-if="box.toggleKey" type="button" class="collapse nodrag nopan" title="收起成一張卡片" @click="context.markAnchor(box.toggleKey); context.toggleCard(box.toggleKey)">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        收起
      </button>
    </div>
    <button v-else-if="clickable" class="heading clickable" @click="context.pressRegion(box.region)">
      {{ box.label ?? REGION_LABELS[box.region] }} <span>看完整結構 →</span>
    </button>
    <div v-else class="heading-row">
      <h3 class="heading">{{ box.label ?? REGION_LABELS[box.region] }}</h3>
      <div v-if="box.depth !== undefined" class="depth nodrag nopan" :title="depthHint">
        <span>展開到第 {{ shownDepth }} 層</span>
        <button type="button" aria-label="少展開一層" :disabled="shownDepth <= 0" @click="context.markAnchor(`region:${box.key ?? box.region}`); context.applyRegionDepth(box.region, shownDepth - 1)">−</button>
        <button type="button" aria-label="多展開一層" :disabled="shownDepth >= (box.deepestDepth ?? 0)" @click="context.markAnchor(`region:${box.key ?? box.region}`); context.applyRegionDepth(box.region, shownDepth + 1)">＋</button>
      </div>
    </div>
    <p v-if="box.empty" class="empty">{{ emptyNotes[box.region] }}</p>
  </div>
</template>

<style scoped>
.region {
  border-left: 3px solid var(--region-line);
  border-radius: 3px 12px 12px 3px;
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

.heading-row {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
}

.depth {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 12px;
  color: var(--muted);
  font-size: var(--text-sm);
  pointer-events: auto;
}

.depth button {
  width: 22px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.depth button:disabled {
  color: var(--muted);
  cursor: default;
  opacity: 0.5;
}

.depth button:not(:disabled):hover {
  background: var(--card-hover);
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
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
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
