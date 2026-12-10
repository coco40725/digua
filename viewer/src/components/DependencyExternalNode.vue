<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';

const props = defineProps<{ node: PlacedDependencyNode; lit: boolean }>();
const emit = defineEmits<{ press: [] }>();
const { t } = useI18n();
const group = computed(() => props.node.external);
const isDatabase = computed(() => group.value?.kind === 'database');
const PREVIEW_COUNT = 2;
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
const countText = computed(() => (isDatabase.value ? t('canvas.dependency.external.tables', { count: members.value.length }, members.value.length) : t('canvas.dependency.external.services', { count: members.value.length }, members.value.length)));
const preview = computed(() => members.value.slice(0, PREVIEW_COUNT).join(t('canvas.listSeparator')));
</script>

<template>
  <component
    :is="isDatabase ? 'button' : 'div'"
    v-if="group"
    :type="isDatabase ? 'button' : undefined"
    class="dep-card external-group"
    :class="[isDatabase ? 'database' : 'external', { lit }]"
    :style="{ width: `${node.width}px`, height: `${node.height}px` }"
    :title="isDatabase ? `${t('canvas.dependency.external.openSchema')}\n${members.join('\n')}` : members.join('\n')"
    @click="isDatabase && emit('press')"
  >
    <span class="top">
      <span class="kind">{{ tag }}</span>
    </span>
    <span class="title-row">
      <span class="title">{{ title }}</span>
    </span>
    <span class="subline">{{ countText }}<span v-if="preview" class="members"> · {{ preview }}</span></span>
  </component>
</template>

<style scoped src="./dependency-node.css"></style>
