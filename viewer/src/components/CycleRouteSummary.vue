<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CycleFile, CycleRoute } from '../view-data/cycle-route';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ route: CycleRoute }>();
const { t } = useI18n();
const PAIR_SIZE = 2;

const memberText = computed(() => {
  const labels = props.route.members.map((member) => member.label);
  const joiner = labels.length === PAIR_SIZE ? t('details.dependency.cycleRoute.pairJoiner') : t('details.dependency.cycleRoute.listJoiner');

  return t('details.dependency.cycleRoute.mutual', { members: labels.join(joiner) });
});

const looseNotes = computed(() => {
  const siblings = props.route.members.filter((member) => !member.isFile).map((member) => member.label).join(t('details.dependency.cycleRoute.listJoiner'));

  if (siblings === '') return [];

  return props.route.members
    .filter((member) => member.isFile)
    .map((member) => t('details.dependency.cycleRoute.looseFile', { file: member.label, folder: `${props.route.scopeFolder}/`, siblings }));
});

function describeFileTitle(file: CycleFile): string {
  return file.line === undefined ? file.path : `${file.path}:${file.line}`;
}

function formatLineKey(line: readonly CycleFile[]): string {
  return line.map((file) => file.path).join('>');
}
</script>

<template>
  <div class="cycle-route">
    <p class="route-headline">{{ memberText }}</p>
    <p v-for="note in looseNotes" :key="note" class="route-note">{{ note }}</p>
    <ol v-for="(loop, loopIndex) in route.loops" :key="loopIndex" class="route-lines">
      <li v-for="line in loop" :key="formatLineKey(line)" class="route-line">
        <template v-for="(file, index) in line" :key="`${file.path}:${index}`">
          <UiIcon v-if="index > 0" name="arrow-right" :size="11" class="route-arrow" />
          <span class="code route-file" :title="describeFileTitle(file)">{{ file.label }}</span>
        </template>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.cycle-route {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.route-headline {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.route-note {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.route-lines {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0 0 0 8px;
  border-left: 2px solid color-mix(in srgb, var(--problem) 45%, transparent);
  list-style: none;
}

.route-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.route-file {
  color: var(--ink);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.route-arrow {
  flex: none;
  color: var(--problem);
}
</style>
