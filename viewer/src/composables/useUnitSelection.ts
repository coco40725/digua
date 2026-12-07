import { computed, ref } from 'vue';
import { countCountedUnits, type ReviewUnits, type UnitKind } from '../lib/review-units';
import { filterUnits } from '../lib/unit-search';

export function useUnitSelection(units: ReviewUnits) {
  const unitKind = ref<UnitKind>(countCountedUnits(units.page) > 0 ? 'page' : 'api');
  const query = ref('');
  const selectedKey = ref<string>();
  const visibleUnits = computed(() => filterUnits(units[unitKind.value], query.value));
  const selectedUnit = computed(() => units[unitKind.value].find((unit) => unit.key === selectedKey.value));

  return { unitKind, query, selectedKey, visibleUnits, selectedUnit };
}
