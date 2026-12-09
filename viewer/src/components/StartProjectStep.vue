<script setup lang="ts">
import { ref } from 'vue';
import type { ProjectEntry } from '../lib/start-page';

defineProps<{ projects: ProjectEntry[]; selected: string | undefined; error: string }>();
const emit = defineEmits<{ select: [project: ProjectEntry]; add: [path: string] }>();
const typedPath = ref('');

function addTypedPath(): void {
  const path = typedPath.value.trim();

  if (path !== '') {
    emit('add', path);
  }
}
</script>

<template>
  <section class="step" aria-labelledby="project-step">
    <h2 id="project-step"><span class="step-number">1</span>選專案</h2>
    <ul v-if="projects.length > 0" class="choices">
      <li v-for="project in projects" :key="project.path">
        <button type="button" class="choice" :class="{ active: project.path === selected }" :aria-pressed="project.path === selected" @click="emit('select', project)">
          <span class="choice-title">{{ project.name }}</span>
          <span class="choice-detail code">{{ project.path }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="hint">還沒有記住的專案，先在下面輸入一個 repo 的路徑。</p>
    <form class="path-form" @submit.prevent="addTypedPath">
      <label class="sr-only" for="repo-path">repo 的完整路徑</label>
      <input id="repo-path" v-model="typedPath" class="field code" type="text" placeholder="repo 的完整路徑，例如 /home/me/shop" autocomplete="off" spellcheck="false">
      <button type="submit" class="action">加入</button>
    </form>
    <p v-if="error" class="error" role="alert">加不進來：{{ error }}</p>
  </section>
</template>

<style scoped src="./start-page.css"></style>
