<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import type { CardOutside } from '../layout/outside-names';
import { describeUnitCard } from '../layout/unit-card-text';
import BreakableText from './BreakableText.vue';
import DependencyCardNames from './DependencyCardNames.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ node: PlacedDependencyNode; parentName?: string; selected: boolean; lit: boolean; located: boolean; outside?: CardOutside; expanded?: boolean; litName?: string; detailed?: boolean }>();
const emit = defineEmits<{ press: []; toggle: []; detail: [text: string] }>();
const { t } = useI18n();
const unit = computed(() => props.node.unit);
const isClass = computed(() => unit.value?.kind === 'class');
const tag = computed(() => (isClass.value && unit.value?.region === 'frontend' ? 'file' : unit.value?.kind));
const isOutside = computed(() => props.node.kind === 'outside');
const showsFacts = computed(() => props.detailed === true && !isClass.value && unit.value !== undefined);
const cardText = computed(() => (unit.value === undefined ? undefined : describeUnitCard({ unit: unit.value, cycleLinks: props.node.cycleLinks, outside: isOutside.value, parentName: props.parentName }, props.detailed === true)));
const displayName = computed(() => cardText.value?.title ?? '');
const kindSummary = computed(() => cardText.value?.kinds ?? '');
const subline = computed(() => cardText.value?.subline ?? '');
const nestedCycles = computed(() => (showsFacts.value ? (unit.value?.nested_cycles ?? 0) : 0));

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

function emitDetail(text: string): void {
  emit('detail', text);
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
        <BreakableText class="title" :text="displayName" />
        <UiIcon v-if="node.expandable || isClass" :name="goIcon" :size="14" class="go" />
      </span>
      <span class="subline" :title="sublineTitle">{{ subline }}</span>
      <span v-if="kindSummary" class="kinds">{{ kindSummary }}</span>
    </button>
    <DependencyCardNames v-if="outside && hasNames" :outside="outside" :expanded="expanded === true" :lit-key="litName" :describe-id="namesId" @toggle="emitToggle" @press="emitPress" @detail="emitDetail" />
  </div>
</template>

<style scoped src="./dependency-node.css"></style>
