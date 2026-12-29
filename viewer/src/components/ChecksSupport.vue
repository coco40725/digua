<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ChecksFoldout from './ChecksFoldout.vue';
import ChecksRuleRows from './ChecksRuleRows.vue';

type SupportTopic = 'boundaries' | 'codeRules';

const SUPPORT: Record<SupportTopic, Record<string, { key: string; names: string[] }[]>> = {
  boundaries: {
    'TypeScript / JavaScript': [{ key: 'depcruise', names: ['.dependency-cruiser.cjs', '.dependency-cruiser.js', '.dependency-cruiser.json'] }],
    'C#': [{ key: 'projectReference', names: ['ProjectReference'] }, { key: 'archRules', names: ['ArchUnitNET', 'NetArchTest'] }],
  },
  codeRules: {
    'TypeScript / JavaScript': [
      { key: 'lintJson', names: ['.oxlintrc.json', '.eslintrc.json'] },
      { key: 'lintScript', names: ['eslint.config.js', '.eslintrc.js'] },
      { key: 'unusedVars', names: ['no-unused-vars', '@typescript-eslint/no-unused-vars', 'unused-imports/no-unused-imports'] },
      { key: 'tsc', names: ['noUnusedLocals'] },
      { key: 'knip', names: ['knip.json'] },
      { key: 'framework', names: ['react-hooks', 'no-restricted-syntax', 'eslint-plugin-vue', 'vue/max-template-depth'] },
    ],
    'C#': [
      { key: 'complexity', names: ['CA1502', 'S1541', 'S3776', 'S134', 'S138', 'S104', 'S107'] },
      { key: 'metrics', names: ['CodeMetricsConfig.txt'] },
      { key: 'ide', names: ['IDE0005'] },
      { key: 'build', names: ['EnforceCodeStyleInBuild', 'GenerateDocumentationFile'] },
      { key: 'analyzers', names: ['BannedApiAnalyzers', 'SonarAnalyzer', 'Meziantou.Analyzer', 'Roslynator'] },
      { key: 'archTests', names: ['ArchUnitNET', 'NetArchTest'] },
    ],
  },
};

const props = defineProps<{ topic: SupportTopic }>();
const { t } = useI18n();
const languages = computed(() => Object.entries(SUPPORT[props.topic]).map(([language, entries]) => ({ language, ruleRows: entries.map(({ key, names }) => ({ names, note: t(`guards.support.note.${key}`) })) })));
</script>

<template>
  <ChecksFoldout :title="t('guards.support.title')" class="support">
    <section v-for="{ language, ruleRows } in languages" :key="language" class="support-language">
      <h4>{{ language }}</h4>
      <ChecksRuleRows :rule-rows="ruleRows" />
    </section>
  </ChecksFoldout>
</template>

<style scoped>
.support {
  margin-top: var(--space-5);
  border-top: 1px solid var(--border);
}

.support-language h4 {
  margin: var(--space-3) 0 var(--space-2);
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}
</style>
