<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import UiIcon from './UiIcon.vue';

type SupportLanguage = 'typescript' | 'csharp';

interface SupportTopic {
  key: string;
  points: Record<SupportLanguage, string[]>;
}

const SUPPORT: Record<string, SupportTopic> = {
  boundaries: { key: 'boundaries', points: { typescript: ['depcruise'], csharp: ['projectReference', 'archTests', 'unreadable'] } },
  complexity: { key: 'complexity', points: { typescript: ['json', 'script'], csharp: ['editorconfig', 'metrics'] } },
  'unused-imports': { key: 'unusedImports', points: { typescript: ['eslint', 'tsc', 'knip'], csharp: ['ide0005', 'build'] } },
  'framework-guards': { key: 'frameworkGuards', points: { typescript: ['eslint'], csharp: ['analyzers', 'archTests'] } },
};
const LANGUAGES: readonly SupportLanguage[] = ['typescript', 'csharp'];

const props = defineProps<{ checkId: string }>();
const { t } = useI18n();
const topic = computed(() => SUPPORT[props.checkId]);
const languages = computed(() => {
  const current = topic.value;

  if (current === undefined) return [];

  return LANGUAGES.map((language) => ({ language, label: t(`guards.support.language.${language}`), points: current.points[language].map((item) => t(`guards.support.${current.key}.${language}.${item}`)) }));
});
</script>

<template>
  <details v-if="topic" class="support">
    <summary>
      <UiIcon name="chevron-right" :size="13" class="support-chevron" />
      {{ t('guards.support.title') }}
    </summary>
    <div class="support-body">
      <section v-for="entry in languages" :key="entry.language" class="support-language">
        <h4>{{ entry.label }}</h4>
        <ul>
          <li v-for="item in entry.points" :key="item">{{ item }}</li>
        </ul>
      </section>
    </div>
  </details>
</template>

<style scoped>
.support {
  max-width: 76ch;
  margin-top: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
}

.support summary {
  display: flex;
  align-points: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}

.support summary::-webkit-details-marker {
  display: none;
}

.support summary:hover {
  color: var(--accent);
}

.support summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  border-radius: var(--radius-md);
}

.support-chevron {
  transition: transform 0.15s ease;
}

.support[open] .support-chevron {
  transform: rotate(90deg);
}

.support-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-1) var(--space-3) var(--space-3) calc(var(--space-3) + 21px);
}

.support-language h4 {
  margin: 0 0 var(--space-1);
  color: var(--ink-strong);
  font-size: var(--text-xs);
  font-weight: 600;
}

.support-language ul {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding-left: 1.1em;
  color: var(--ink);
  font-size: var(--text-xs);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .support-chevron {
    transition: none;
  }
}
</style>
