<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ProjectEntry } from '../lib/start-page';
import StartFolderPicker from './StartFolderPicker.vue';

const props = defineProps<{ projects: ProjectEntry[]; selected: string | undefined; error: string }>();
const emit = defineEmits<{ select: [project: ProjectEntry]; add: [path: string] }>();
const typedPath = ref('');
const browsing = ref(false);
const showsPicker = computed(() => props.projects.length === 0 || browsing.value);

function addFolder(path: string): void {
  browsing.value = false;
  emit('add', path);
}

function addTypedPath(): void {
  const path = typedPath.value.trim();

  if (path !== '') {
    addFolder(path);
  }
}
</script>

<template>
  <section class="step" aria-labelledby="project-step">
    <header class="step-header">
      <h2 id="project-step"><span class="step-number">1</span>選專案</h2>
      <button v-if="projects.length > 0" type="button" class="link-button" :aria-expanded="browsing" @click="browsing = !browsing">
        {{ browsing ? '收起' : '加入其他專案' }}
      </button>
    </header>
    <ul v-if="projects.length > 0" class="choices">
      <li v-for="project in projects" :key="project.path">
        <button type="button" class="choice" :class="{ active: project.path === selected }" :aria-pressed="project.path === selected" @click="emit('select', project)">
          <span class="choice-title">{{ project.name }}</span>
          <span class="choice-detail code">{{ project.path }}</span>
        </button>
      </li>
    </ul>
    <div v-if="showsPicker" class="add-project">
      <p class="hint">點資料夾往下走，找到 repo 按「選這個」。標著 git 的就是 repo，要去 C 槽、D 槽就點上面的捷徑。</p>
      <StartFolderPicker @pick="addFolder" />
      <details class="paste-path">
        <summary>直接貼路徑</summary>
        <form class="path-form" @submit.prevent="addTypedPath">
          <label class="sr-only" for="repo-path">repo 的完整路徑</label>
          <input id="repo-path" v-model="typedPath" class="field code" type="text" placeholder="例如 /home/me/shop" autocomplete="off" spellcheck="false">
          <button type="submit" class="action">加入</button>
        </form>
      </details>
    </div>
    <p v-if="error" class="error" role="alert">加不進來：{{ error }}</p>
  </section>
</template>

<style scoped src="./start-page.css"></style>
