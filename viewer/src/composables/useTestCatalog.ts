import { computed, ref } from 'vue';
import { buildTestCatalog } from '../filter/test-catalog';
import { countExamples, countRules, filterTestFeatures } from '../filter/test-search';
import type { ViewData } from '../view-data/view-data';
import { useTestFilter } from './useTestFilter';

export function useTestCatalog(report: ViewData) {
  const hasTests = (report.test_cases ?? []).length > 0;
  const catalog = computed(() => buildTestCatalog(report.test_cases ?? []));
  const hasRules = computed(() => catalog.value.ruled.length > 0);
  const showUnruled = ref(false);
  const isPlain = computed(() => !hasRules.value || showUnruled.value);
  const features = computed(() => (isPlain.value ? catalog.value.plain : catalog.value.ruled));
  const filter = useTestFilter(features, isPlain);
  const otherCount = computed(() => {
    const others = filterTestFeatures(showUnruled.value ? catalog.value.ruled : catalog.value.plain, { query: filter.query.value });

    return showUnruled.value ? countRules(others) : countExamples(others);
  });
  const openRuleKeys = ref<ReadonlySet<string>>(new Set());

  function openFeature(key: string): void {
    filter.featureKey.value = key;
  }

  function toggleUnruled(): void {
    showUnruled.value = !showUnruled.value;
    filter.featureKey.value = undefined;
    filter.removeFilter();
  }

  function toggleRule(ruleKey: string): void {
    const next = new Set(openRuleKeys.value);

    if (!next.delete(ruleKey)) next.add(ruleKey);

    openRuleKeys.value = next;
  }

  return { ...filter, hasTests, catalog, hasRules, showUnruled, isPlain, features, otherCount, openRuleKeys, openFeature, toggleUnruled, toggleRule };
}
