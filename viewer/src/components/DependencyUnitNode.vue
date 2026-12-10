<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { describeKindSummary, formatUnitName } from '../filter/unit-facts';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import type { CardOutside } from '../layout/outside-names';
import DependencyCardNames from './DependencyCardNames.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ node: PlacedDependencyNode; parentName?: string; selected: boolean; lit: boolean; located: boolean; outside?: CardOutside; expanded?: boolean; litName?: string; detailed?: boolean }>();
const emit = defineEmits<{ press: []; toggle: [] }>();
const { t } = useI18n();
const unit = computed(() => props.node.unit);
const isClass = computed(() => unit.value?.kind === 'class');
const tag = computed(() => (isClass.value && unit.value?.region === 'frontend' ? 'file' : unit.value?.kind));
const isOutside = computed(() => props.node.kind === 'outside');
const showsFacts = computed(() => props.detailed === true && !isClass.value && unit.value !== undefined);
const displayName = computed(() => (showsFacts.value && unit.value !== undefined ? formatUnitName(unit.value) : (unit.value?.name ?? '')));
const kindSummary = computed(() => (showsFacts.value && unit.value !== undefined ? describeKindSummary(unit.value) : ''));
const nestedCycles = computed(() => (showsFacts.value ? (unit.value?.nested_cycles ?? 0) : 0));

const subline = computed(() => {
  const count = unit.value?.class_count ?? 0;

  if (isOutside.value) {
    return props.parentName === undefined ? t('canvas.dependency.outsideRoot') : t('canvas.dependency.outside', { parent: props.parentName });
  }

  if (isClass.value) {
    return t('canvas.dependency.focusHint');
  }

  const size = unit.value?.region === 'frontend' ? t('canvas.folder.files', { count }, count) : t('canvas.folder.classes', { count }, count);
  const links = props.node.cycleLinks;

  if (links !== undefined) {
    return `${t('canvas.dependency.cycleLinks', { ...links })} · ${size}`;
  }

  return size;
});

const sublineTitle = computed(() => {
  const links = props.node.cycleLinks;

  return links === undefined ? undefined : t('canvas.dependency.cycleLinksTitle', { ...links, name: unit.value?.name ?? '' });
});

const hasNames = computed(() => props.outside !== undefined && props.outside.shortRows.length > 0);
const namesId = computed(() => `names-${props.node.id}`);
const describedBy = computed(() => (hasNames.value ? namesId.value : undefined));
const cardClasses = computed(() => ({ [unit.value?.region ?? 'backend']: true, bounded: props.outside !== undefined, outside: isOutside.value, selected: props.selected, lit: props.lit, located: props.located, expanded: props.expanded === true }));
const cardHeight = computed(() => (props.expanded === true ? Math.max(props.node.height, props.outside?.fullHeight ?? 0) : props.node.height));
const cardSize = computed(() => ({ width: `${props.node.width}px`, height: `${cardHeight.value}px` }));

const actionLabel = computed(() => t(isClass.value ? 'canvas.dependency.openFocus' : 'canvas.dependency.openLevel', { name: unit.value?.name ?? '' }));

const goIcon = computed((): UiIconName => (isClass.value ? 'arrow-right' : 'chevron-right'));

function emitPress(): void {
  emit('press');
}

function emitToggle(): void {
  emit('toggle');
}
</script>

<template>
  <div v-if="unit" class="dep-node">
    <button
      type="button"
      class="dep-card"
      :class="cardClasses"
      :style="cardSize"
      :aria-label="actionLabel"
      :aria-describedby="describedBy"
      :title="actionLabel"
      @click="emitPress"
    >
      <span class="top">
        <span class="kind">{{ tag }}</span>
        <span v-if="nestedCycles > 0" class="nested-cycles" :title="t('canvas.dependency.nestedCyclesTitle', { name: displayName, count: nestedCycles }, nestedCycles)">{{ t('canvas.dependency.nestedCycles', { count: nestedCycles }, nestedCycles) }}</span>
        <span v-if="unit.layer !== undefined" class="tag" :title="t('canvas.dependency.layerTitle', { number: unit.layer + 1 })">{{ t('canvas.dependency.layer', { number: unit.layer + 1 }) }}</span>
      </span>
      <span class="title-row">
        <span class="title">{{ displayName }}</span>
        <UiIcon v-if="node.expandable || isClass" :name="goIcon" :size="14" class="go" />
      </span>
      <span class="subline" :title="sublineTitle">{{ subline }}</span>
      <span v-if="kindSummary" class="kinds" :title="kindSummary">{{ kindSummary }}</span>
    </button>
    <DependencyCardNames v-if="outside && hasNames" :outside="outside" :expanded="expanded === true" :lit-key="litName" :describe-id="namesId" @toggle="emitToggle" @press="emitPress" />
  </div>
</template>

<style scoped src="./dependency-node.css"></style>
