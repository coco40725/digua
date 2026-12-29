import { computed, ref, watch, type ComputedRef } from 'vue';
import type { TestFeature, TestSide } from '../filter/test-catalog';
import { countExamples, countRules, filterTestFeatures, type TestFilter } from '../filter/test-search';
import type { TestLevel } from '../view-data/view-data';

export function useTestFilter(features: ComputedRef<TestFeature[]>, isPlain: ComputedRef<boolean>) {
  const query = ref('');
  const side = ref<TestSide>();
  const level = ref<TestLevel>();
  const featureKey = ref<string>();
  const isSearching = computed(() => query.value.trim() !== '');
  const shownFeatures = computed(() => filterFeatures({}));
  const activeFeature = computed(() => shownFeatures.value.find((feature) => feature.key === featureKey.value) ?? (isSearching.value ? undefined : shownFeatures.value[0]));

  watch(query, () => { featureKey.value = undefined; });

  function filterFeatures(overrides: Partial<TestFilter>): TestFeature[] {
    return filterTestFeatures(features.value, { query: query.value, side: side.value, level: level.value, ...overrides });
  }

  function countFiltered(overrides: Partial<TestFilter>): number {
    const found = filterFeatures(overrides);

    return isPlain.value ? countExamples(found) : countRules(found);
  }

  function removeFilter(): void {
    side.value = undefined;
    level.value = undefined;
  }

  return { query, side, level, featureKey, isSearching, shownFeatures, activeFeature, countFiltered, removeFilter };
}
