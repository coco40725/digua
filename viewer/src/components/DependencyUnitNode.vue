<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ node: PlacedDependencyNode; parentName?: string; cycleNames?: string; selected: boolean; lit: boolean }>();
const emit = defineEmits<{ press: [] }>();
const { t } = useI18n();
const unit = computed(() => props.node.unit);
const isClass = computed(() => unit.value?.kind === 'class');
const tag = computed(() => (isClass.value && unit.value?.region === 'frontend' ? 'file' : unit.value?.kind));
const isOutside = computed(() => props.node.kind === 'outside');

const subline = computed(() => {
  const count = unit.value?.class_count ?? 0;

  if (isOutside.value) {
    return props.parentName === undefined ? t('canvas.dependency.outsideRoot') : t('canvas.dependency.outside', { parent: props.parentName });
  }

  if (isClass.value) {
    return t('canvas.dependency.focusHint');
  }

  return unit.value?.region === 'frontend' ? t('canvas.folder.files', { count }, count) : t('canvas.folder.classes', { count }, count);
});

const actionLabel = computed(() => t(isClass.value ? 'canvas.dependency.openFocus' : 'canvas.dependency.openLevel', { name: unit.value?.name ?? '' }));

const goIcon = computed((): UiIconName => (isClass.value ? 'arrow-right' : 'chevron-right'));

function emitPress(): void {
  emit('press');
}
</script>

<template>
  <button
    v-if="unit"
    type="button"
    class="dep-card"
    :class="[unit.region, { outside: isOutside, cycle: node.cycle !== undefined, selected, lit }]"
    :style="{ width: `${node.width}px`, height: `${node.height}px` }"
    :aria-label="actionLabel"
    :title="actionLabel"
    @click="emitPress"
  >
    <span class="top">
      <span class="kind">{{ tag }}</span>
      <span v-if="unit.layer !== undefined" class="tag" :title="t('canvas.dependency.layerTitle', { number: unit.layer + 1 })">{{ t('canvas.dependency.layer', { number: unit.layer + 1 }) }}</span>
      <span v-if="node.cycle !== undefined" class="tag problem" :title="t('canvas.dependency.cycleTitle', { number: node.cycle + 1, names: cycleNames ?? '' })">{{ t('canvas.dependency.cycle', { number: node.cycle + 1 }) }}</span>
    </span>
    <span class="title-row">
      <span class="title">{{ unit.name }}</span>
      <UiIcon v-if="node.expandable || isClass" :name="goIcon" :size="14" class="go" />
    </span>
    <span class="subline">{{ subline }}</span>
  </button>
</template>

<style scoped src="./dependency-node.css"></style>
