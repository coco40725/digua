<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import IconButton from './IconButton.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ path: string; suffix?: string }>();
const segments = computed(() => props.path.split('/').filter((segment) => segment.length > 0));
const copied = ref(false);
const { t } = useI18n();

async function writePathToClipboard(): Promise<void> {
  await navigator.clipboard?.writeText(props.path);
  copied.value = true;
  window.setTimeout(() => { copied.value = false; }, 1200);
}

const crumbs = computed(() => segments.value.map((segment, index) => ({ segment, isLeaf: index === segments.value.length - 1 })));
const copyTitle = computed(() => (copied.value ? t('shell.pathCrumbs.copied') : t('shell.pathCrumbs.copy')));
</script>

<template>
  <span class="crumbs" :title="path">
    <template v-for="(crumb, index) in crumbs" :key="index">
      <UiIcon v-if="index > 0" class="separator" name="chevron-right" :size="10" /><wbr v-if="index > 0">
      <span :class="{ leaf: crumb.isLeaf, folder: !crumb.isLeaf }">{{ crumb.segment }}</span>
    </template>
    <span v-if="suffix" class="suffix">{{ suffix }}</span>
    <IconButton class="copy" icon="copy" :label="t('shell.pathCrumbs.copyLabel', { path })" :title="copyTitle" @click="writePathToClipboard" />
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
