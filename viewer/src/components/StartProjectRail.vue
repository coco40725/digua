<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { filterProjects } from '../start/saved-reports';
import type { ExtractorPaths, ProjectEntry, RuntimePaths } from '../start/start-page';
import LanguageSwitch from './LanguageSwitch.vue';
import StartRuntimeStatus from './StartRuntimeStatus.vue';

const props = defineProps<{
  projects: ProjectEntry[];
  selected: string | undefined;
  adding: boolean;
  locked?: boolean;
  extractors: ExtractorPaths | undefined;
  runtimes: RuntimePaths | undefined;
}>();
const emit = defineEmits<{ select: [project: ProjectEntry]; add: [] }>();
const { t } = useI18n();
const query = ref('');
const shownProjects = computed(() => filterProjects(props.projects, query.value));
const lockedTitle = computed(() => (props.locked ? t('start.page.analyzingLocked') : undefined));

const isSelected = (project: ProjectEntry) => !props.adding && project.path === props.selected;
const describeProjectCurrent = (project: ProjectEntry) => (isSelected(project) ? 'true' : undefined);

function selectProject(project: ProjectEntry): void {
  if (!props.locked) {
    emit('select', project);
  }
}

function emitAdd(): void {
  if (!props.locked) {
    emit('add');
  }
}
</script>

<template>
  <aside class="rail" :aria-label="t('start.projectRail.label')">
    <div class="brand">
      <span class="logo" aria-hidden="true">D</span>
      <span class="brand-name">digua</span>
    </div>
    <label v-if="projects.length > 3" class="rail-search">
      <span class="sr-only">{{ t('start.projectRail.search') }}</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
      <input v-model="query" type="search" :placeholder="t('start.projectRail.search')" :disabled="locked" autocomplete="off" spellcheck="false">
    </label>
    <h2 v-if="projects.length > 0" class="rail-caption">{{ t('start.projectRail.recent') }}</h2>
    <ul v-if="shownProjects.length > 0" class="rail-projects">
      <li v-for="project in shownProjects" :key="project.path">
        <button type="button" class="rail-project" :class="{ active: isSelected(project) }" :disabled="locked" :title="lockedTitle" :aria-current="describeProjectCurrent(project)" @click="selectProject(project)">
          <span class="rail-project-name">{{ project.name }}</span>
          <span class="rail-project-path code">{{ project.path }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="projects.length > 0" class="hint rail-empty">{{ t('start.projectRail.noMatch', { query }) }}</p>
    <button type="button" class="rail-add" :class="{ active: adding }" :disabled="locked" :title="lockedTitle" :aria-pressed="adding" @click="emitAdd">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
      {{ t('start.projectRail.add') }}
    </button>
    <div class="rail-footer">
      <StartRuntimeStatus :extractors="extractors" :runtimes="runtimes" />
      <LanguageSwitch class="rail-language" :disabled="locked" />
    </div>
  </aside>
</template>

<style scoped>
.rail-footer {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: auto;
}

.rail-language {
  align-self: flex-start;
  margin-left: var(--space-2);
}
</style>
