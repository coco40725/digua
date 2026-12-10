import { computed, ref } from 'vue';
import type { ReviewUnits } from '../view-data/review-units';
import { filterUnits } from '../filter/unit-search';
import type { PlaceStore } from './usePlace';

export function useUnitSelection(units: ReviewUnits, place: PlaceStore) {
  const { unitKind, selectedKey } = place;
  const query = ref('');
  const visibleUnits = computed(() => filterUnits(units[unitKind.value], query.value));
  const selectedUnit = computed(() => units[unitKind.value].find((unit) => unit.key === selectedKey.value));

  return { unitKind, query, selectedKey, visibleUnits, selectedUnit };
}
