<script setup lang="ts">
import { computed, ref } from 'vue';
import { filterProjects } from '../lib/saved-reports';
import type { ExtractorPaths, ProjectEntry, RuntimePaths } from '../lib/start-page';
import StartRuntimeStatus from './StartRuntimeStatus.vue';

const props = defineProps<{
  projects: ProjectEntry[];
  selected: string | undefined;
  adding: boolean;
  extractors: ExtractorPaths | undefined;
  runtimes: RuntimePaths | undefined;
}>();
const emit = defineEmits<{ select: [project: ProjectEntry]; add: [] }>();
const query = ref('');
const shownProjects = computed(() => filterProjects(props.projects, query.value));
</script>

<template>
  <aside class="rail" aria-label="專案">
    <div class="brand">
      <span class="logo" aria-hidden="true">地</span>
      <span class="brand-name">digua</span>
    </div>
    <label v-if="projects.length > 3" class="rail-search">
      <span class="sr-only">找專案</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
      <input v-model="query" type="search" placeholder="找專案" autocomplete="off" spellcheck="false">
    </label>
    <h2 v-if="projects.length > 0" class="rail-caption">最近用過</h2>
    <ul v-if="shownProjects.length > 0" class="rail-projects">
      <li v-for="project in shownProjects" :key="project.path">
        <button type="button" class="rail-project" :class="{ active: !adding && project.path === selected }" :aria-current="!adding && project.path === selected ? 'true' : undefined" @click="emit('select', project)">
          <span class="rail-project-name">{{ project.name }}</span>
          <span class="rail-project-path code">{{ project.path }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="projects.length > 0" class="hint rail-empty">沒有符合「{{ query }}」的專案</p>
    <button type="button" class="rail-add" :class="{ active: adding }" :aria-pressed="adding" @click="emit('add')">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
      從資料夾加入專案
    </button>
    <StartRuntimeStatus :extractors="extractors" :runtimes="runtimes" />
  </aside>
</template>
