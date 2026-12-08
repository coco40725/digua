import { computed, ref } from 'vue';
import { buildEntryCatalog } from '../lib/entry-catalog';
import type { ImpactReport } from '../lib/report-model';

export function useEntryCatalog(report: ImpactReport) {
  const catalog = buildEntryCatalog(report);
  const openEntryKeys = ref(new Set<string>());
  const catalogPaths = computed(() => catalog.flatMap((entry) => entry.paths));

  function toggleEntry(key: string): void {
    const next = new Set(openEntryKeys.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    openEntryKeys.value = next;
  }

  return { catalog, openEntryKeys, catalogPaths, toggleEntry };
}
