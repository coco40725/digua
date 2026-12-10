import { computed, ref } from 'vue';
import { useArchitectureFocus } from './useArchitectureFocus';
import { useExpansion } from './useExpansion';
import type { PlaceStore } from './usePlace';

export type { ReportMode } from '../place/place';
export type SelectionKind = 'symbol' | 'table' | 'external' | 'class';
export type DrawerTab = 'schema' | 'details';

export interface Selection {
  kind: SelectionKind;
  id: string;
}

export function useCanvasNavigation(place: PlaceStore) {
  const { mode, schemaOpen, schemaFocus } = place;
  const hoveredCardId = ref<string>();
  const selection = ref<Selection>();
  const drawerTab = ref<DrawerTab>('details');
  const drawerCollapsed = ref(false);
  const drawerOpen = computed(() => schemaOpen.value || selection.value !== undefined);

  function openDrawerTab(tab: DrawerTab): void {
    drawerTab.value = tab;
    drawerCollapsed.value = false;
  }

  function select(next: Selection | undefined): void {
    selection.value = next;

    if (next !== undefined) {
      openDrawerTab('details');
    } else if (schemaOpen.value) {
      drawerTab.value = 'schema';
    }
  }

  function toggleSelect(next: Selection): void {
    const isSame = selection.value?.kind === next.kind && selection.value.id === next.id;

    select(isSame ? undefined : next);
  }

  function openSchema(table?: string): void {
    place.openSchemaPlace(table);
    openDrawerTab('schema');
  }

  function closeDrawerTab(): void {
    if (drawerTab.value === 'details') {
      select(undefined);
      return;
    }

    place.closeSchemaPlace();
    drawerTab.value = 'details';
  }

  return { mode, schemaOpen, schemaFocus, hoveredCardId, selection, drawerTab, drawerCollapsed, drawerOpen, select, toggleSelect, openSchema, openDrawerTab, closeDrawerTab, ...useExpansion(), ...useArchitectureFocus(place) };
}
