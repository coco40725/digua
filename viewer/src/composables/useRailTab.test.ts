import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import type { LeftTab } from './useLayoutPrefs';
import { useRailTab } from './useRailTab';

function createRail(mode: 'review' | 'architecture' = 'architecture') {
  const schemaOpen = ref(false);
  const checksOpen = ref(false);
  const leftTab = ref<LeftTab>('files');
  const listCollapsed = ref(false);
  const rail = useRailTab({
    mode: ref(mode),
    schemaOpen,
    schemaFocus: ref(undefined),
    checksOpen,
    leftTab,
    listCollapsed,
    openSchema: () => { schemaOpen.value = true; },
    closeSchema: () => { schemaOpen.value = false; },
    openChecks: () => { schemaOpen.value = false; checksOpen.value = true; },
    closeChecks: () => { checksOpen.value = false; },
  });

  return { ...rail, schemaOpen, checksOpen, leftTab, listCollapsed };
}

describe('useRailTab', () => {
  it('keeps the map sidebar tab while the database is open and returns to it', () => {
    const rail = createRail();

    rail.openRailTab('schema');
    expect(rail.railTab.value).toBe('schema');
    rail.schemaOpen.value = false;
    expect(rail.railTab.value).toBe('files');
  });

  it('leaves the database and the checks when a map tab is picked', () => {
    const rail = createRail();

    rail.openRailTab('checks');
    rail.openRailTab('schema');
    expect(rail.checksOpen.value).toBe(false);
    rail.openRailTab('paths');
    expect(rail.railTab.value).toBe('paths');
    expect(rail.schemaOpen.value).toBe(false);
  });

  it('ignores open checks outside the architecture view', () => {
    const rail = createRail('review');

    rail.checksOpen.value = true;
    expect(rail.railTab.value).toBe('files');
  });

  it('opens a collapsed sidebar without changing the tab', () => {
    const rail = createRail();

    rail.listCollapsed.value = true;
    rail.openRailTab('files');
    expect(rail.listCollapsed.value).toBe(false);
    expect(rail.railTab.value).toBe('files');
  });
});
