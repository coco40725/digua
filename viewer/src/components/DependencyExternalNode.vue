<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';

const props = defineProps<{ node: PlacedDependencyNode; lit: boolean; located: boolean }>();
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

const elementName = computed(() => (isDatabase.value ? 'button' : 'div'));
const buttonType = computed(() => (isDatabase.value ? 'button' : undefined));
const cardTitle = computed(() => {
  const memberLines = members.value.join('\n');

  return isDatabase.value ? `${t('canvas.dependency.external.openSchema')}\n${memberLines}` : memberLines;
});

function emitGroupPress(): void {
  if (isDatabase.value) emit('press');
}
</script>

<template>
  <component
    :is="elementName"
    v-if="group"
    :type="buttonType"
    class="dep-card external-group"
    :class="{ database: isDatabase, external: !isDatabase, lit, located }"
    :style="{ width: `${node.width}px`, height: `${node.height}px` }"
    :title="cardTitle"
    @click="emitGroupPress"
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
