import { computed, ref } from 'vue';
import { buildEntryCatalog, type CatalogFilter } from '../lib/entry-catalog';
import type { ImpactReport } from '../lib/report-model';
import type { ReviewUnits } from '../lib/review-units';

export function useEntryCatalog(report: ImpactReport, units: ReviewUnits) {
  const catalog = buildEntryCatalog(report, units);
  const catalogFilter = ref<CatalogFilter>('touched');
  const openEntryKeys = ref(new Set<string>());
  const catalogPaths = computed(() => catalog.flatMap((entry) => entry.paths));

  function toggleEntry(key: string): void {
    const next = new Set(openEntryKeys.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    openEntryKeys.value = next;
  }

  return { catalog, catalogFilter, openEntryKeys, catalogPaths, toggleEntry };
}
