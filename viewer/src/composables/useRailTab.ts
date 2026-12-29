import { computed, type ComputedRef, type Ref } from 'vue';
import type { LeftTab } from './useLayoutPrefs';

export type RailTab = LeftTab | 'schema' | 'tests' | 'checks';

export type RailScreen = 'tests' | 'checks';

interface RailTabSources {
  mode: Ref<'review' | 'architecture'>;
  schemaOpen: Ref<boolean>;
  schemaFocus: Ref<string | undefined>;
  screen: Ref<RailScreen | undefined>;
  leftTab: Ref<LeftTab>;
  listCollapsed: Ref<boolean>;
  openSchema: (table?: string) => void;
  closeSchema: () => void;
  openScreen: (screen: RailScreen) => void;
  closeScreen: () => void;
}

export function useRailTab(sources: RailTabSources): { railTab: ComputedRef<RailTab>; openRailTab: (tab: RailTab) => void } {
  const railTab = computed<RailTab>(() => {
    if (sources.screen.value === 'tests') return 'tests';
    if (sources.screen.value === 'checks' && sources.mode.value === 'architecture') return 'checks';

    return sources.schemaOpen.value ? 'schema' : sources.leftTab.value;
  });

  function openSidebarTab(tab: LeftTab): void {
    if (sources.schemaOpen.value) {
      sources.closeSchema();
    }

    sources.closeScreen();
    sources.leftTab.value = tab;
  }

  function openRailTab(tab: RailTab): void {
    sources.listCollapsed.value = false;

    if (tab === railTab.value) return;

    if (tab === 'checks' || tab === 'tests') {
      sources.openScreen(tab);
    } else if (tab === 'schema') {
      sources.closeScreen();
      sources.openSchema(sources.schemaFocus.value);
    } else {
      openSidebarTab(tab);
    }
  }

  return { railTab, openRailTab };
}
