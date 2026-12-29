<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { TestRule } from '../filter/test-catalog';
import { COLLAPSED_EXAMPLES, listShownExamples } from '../filter/test-search';
import MatchedText from './MatchedText.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ rule: TestRule; showSide?: boolean }>();
const { tests, selection, toggleSelect } = useReviewContext();
const { t } = useI18n();
const isOpen = computed(() => tests.openRuleKeys.value.has(props.rule.key));
const selectedId = computed(() => (selection.value?.kind === 'test' ? selection.value.id : undefined));
const shown = computed(() => listShownExamples(props.rule, { query: tests.query.value, isOpen: isOpen.value, selectedId: selectedId.value }));
const hiddenCount = computed(() => props.rule.examples.length - shown.value.length);
const canFold = computed(() => props.rule.name !== '' && isOpen.value && props.rule.examples.length > COLLAPSED_EXAMPLES);
const foldLabel = computed(() => (isOpen.value ? t('tests.fewerExamples') : t('tests.moreExamples', { count: hiddenCount.value }, hiddenCount.value)));
const foldIcon = computed((): UiIconName => (isOpen.value ? 'chevron-down' : 'chevron-right'));
const kinds = computed(() => {
  const levels = [...new Set(props.rule.examples.map((example) => example.level))].map((level) => t(`tests.level.${level}`));
  const side = props.rule.examples[0]?.side;

  return [...(props.showSide && side !== undefined ? [t(`tests.side.${side}`)] : []), ...levels].join(' · ');
});

function toggleFold(): void {
  tests.toggleRule(props.rule.key);
}

function selectExample(id: string): void {
  toggleSelect({ kind: 'test', id });
}
</script>

<template>
  <section class="rule" :class="{ plain: tests.isPlain.value }">
    <div class="rule-head">
      <h4 v-if="rule.name"><MatchedText :text="rule.name" :query="tests.query.value" /></h4>
      <span class="kinds">{{ kinds }}</span>
    </div>
    <ul>
      <li v-for="example in shown" :key="example.id">
        <button type="button" class="example" :aria-pressed="example.id === selectedId" @click="selectExample(example.id)">
          <MatchedText class="example-name" :text="example.name" :query="tests.query.value" />
          <span v-if="example.skipped" class="skipped">{{ t('tests.skipped') }}</span>
        </button>
      </li>
    </ul>
    <button v-if="hiddenCount > 0 || canFold" type="button" class="fold" :aria-expanded="isOpen" @click="toggleFold"><UiIcon :name="foldIcon" :size="12" />{{ foldLabel }}</button>
  </section>
</template>

<style scoped src="./test-rule-item.css"></style>
