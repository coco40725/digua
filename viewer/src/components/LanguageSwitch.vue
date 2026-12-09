<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { currentLocale, saveLocale, type Locale } from '../lib/i18n/locale';

const { t } = useI18n();
const nextLocale: Locale = currentLocale === 'en' ? 'zh-TW' : 'en';
const nextLabel = nextLocale === 'en' ? t('common.language.en') : t('common.language.zhTW');

function applyNextLocale(): void {
  saveLocale(nextLocale);
  location.reload();
}
</script>

<template>
  <button type="button" class="language-switch" :lang="nextLocale" :title="t('common.language.label')" @click="applyNextLocale">{{ nextLabel }}</button>
</template>

<style scoped>
.language-switch {
  padding: 4px var(--space-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.language-switch:hover {
  color: var(--text);
  border-color: var(--border-strong);
}
</style>
