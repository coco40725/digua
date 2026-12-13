<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import { describeExternalSubline } from '../layout/unit-card-text';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ node: PlacedDependencyNode; lit: boolean; dimmed: boolean; pinned: boolean; located: boolean }>();
const emit = defineEmits<{ pin: []; press: [] }>();
const { t } = useI18n();
const group = computed(() => props.node.external);
const isDatabase = computed(() => group.value?.kind === 'database');
const GROUP_TITLES = { database: t('canvas.dependency.external.database'), http: t('canvas.dependency.external.http'), other: t('canvas.dependency.external.other') };

const title = computed(() => {
  const current = group.value;

  if (current === undefined || current.kind === 'service') {
    return current?.name ?? '';
  }

  return GROUP_TITLES[current.kind];
});
const tag = computed(() => (group.value?.kind === 'service' ? group.value.service_kind ?? 'external' : group.value?.kind ?? 'external'));
const members = computed(() => group.value?.members ?? []);
const subline = computed(() => (group.value === undefined ? '' : describeExternalSubline(group.value)));
const pinLabel = computed(() => t('canvas.dependency.pinCard', { name: title.value }));
const cardTitle = computed(() => members.value.join('\n'));

const openLabel = computed(() => t(isDatabase.value ? 'canvas.dependency.external.openSchema' : 'canvas.dependency.external.openDetails'));

function emitPin(): void {
  emit('pin');
}

function emitGroupPress(): void {
  emit('press');
}
</script>

<template>
  <div
    v-if="group"
    class="dep-card external-group"
    :class="{ database: isDatabase, external: !isDatabase, lit, dimmed, pinned, located }"
    :style="{ width: `${node.width}px`, height: `${node.height}px` }"
    role="button"
    tabindex="0"
    :aria-pressed="pinned"
    :aria-label="pinLabel"
    :title="cardTitle"
    @click="emitPin"
    @keydown.enter.self="emitPin"
    @keydown.space.self.prevent="emitPin"
  >
    <span class="top">
      <span class="kind">{{ tag }}</span>
    </span>
    <span class="title-row">
      <span class="title">{{ title }}</span>
      <button
        type="button"
        class="open-button nodrag nopan"
        :aria-label="openLabel"
        :title="openLabel"
        @click.stop="emitGroupPress"
      >
        <UiIcon name="chevron-right" :size="14" />
      </button>
    </span>
    <span class="subline">{{ subline }}</span>
  </div>
</template>

<style scoped src="./dependency-node.css"></style>
