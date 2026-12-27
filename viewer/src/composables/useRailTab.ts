import { computed, type ComputedRef, type Ref } from 'vue';
import type { LeftTab } from './useLayoutPrefs';

export type RailTab = LeftTab | 'schema' | 'checks';

interface RailTabSources {
  mode: Ref<'review' | 'architecture'>;
  schemaOpen: Ref<boolean>;
  schemaFocus: Ref<string | undefined>;
  checksOpen: Ref<boolean>;
  leftTab: Ref<LeftTab>;
  listCollapsed: Ref<boolean>;
  openSchema: (table?: string) => void;
  closeSchema: () => void;
  openChecks: () => void;
  closeChecks: () => void;
}

export function useRailTab(sources: RailTabSources): { railTab: ComputedRef<RailTab>; openRailTab: (tab: RailTab) => void } {
  const railTab = computed<RailTab>(() => {
    if (sources.mode.value === 'architecture' && sources.checksOpen.value) return 'checks';

    return sources.schemaOpen.value ? 'schema' : sources.leftTab.value;
  });

  function openSidebarTab(tab: LeftTab): void {
    if (sources.schemaOpen.value) {
      sources.closeSchema();
    }

    sources.closeChecks();
    sources.leftTab.value = tab;
  }

  function openRailTab(tab: RailTab): void {
    sources.listCollapsed.value = false;

    if (tab === railTab.value) return;

    if (tab === 'checks') {
      sources.openChecks();
    } else if (tab === 'schema') {
      sources.closeChecks();
      sources.openSchema(sources.schemaFocus.value);
    } else {
      openSidebarTab(tab);
    }
  }

  return { railTab, openRailTab };
}
