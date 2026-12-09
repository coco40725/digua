<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import IconButton from './IconButton.vue';

const props = defineProps<{ path: string; suffix?: string }>();
const segments = computed(() => props.path.split('/').filter((segment) => segment.length > 0));
const copied = ref(false);
const { t } = useI18n();

async function writePathToClipboard(): Promise<void> {
  await navigator.clipboard?.writeText(props.path);
  copied.value = true;
  window.setTimeout(() => { copied.value = false; }, 1200);
}
</script>

<template>
  <span class="crumbs" :title="path">
    <template v-for="(segment, index) in segments" :key="index">
      <span v-if="index > 0" class="separator" aria-hidden="true">›</span><wbr v-if="index > 0">
      <span :class="index === segments.length - 1 ? 'leaf' : 'folder'">{{ segment }}</span>
    </template>
    <span v-if="suffix" class="suffix">{{ suffix }}</span>
    <IconButton class="copy" icon="copy" :label="t('shell.pathCrumbs.copyLabel', { path })" :title="copied ? t('shell.pathCrumbs.copied') : t('shell.pathCrumbs.copy')" @click="writePathToClipboard" />
  </span>
</template>

<style scoped>
.crumbs {
  font-family: var(--font-code);
  font-size: var(--code-size);
  line-height: 1.6;
}

.folder {
  color: var(--muted);
}

.leaf {
  color: var(--ink-strong);
  font-weight: 500;
}

.separator {
  margin: 0 4px;
  color: var(--disabled);
}

.suffix {
  color: var(--muted);
}

.copy {
  width: 20px;
  height: 20px;
  margin-left: 6px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  vertical-align: -4px;
  cursor: pointer;
}

.copy:hover {
  background: var(--card-hover);
  color: var(--ink);
}
</style>
