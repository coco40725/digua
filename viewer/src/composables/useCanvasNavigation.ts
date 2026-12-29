import { computed, ref } from 'vue';
import { useArchitectureFocus } from './useArchitectureFocus';
import { useExpansion } from './useExpansion';
import type { PlaceStore } from './usePlace';

export type { ReportMode } from '../place/place';
type SelectionKind = 'symbol' | 'table' | 'external' | 'class' | 'dependency' | 'test';

export interface Selection {
  kind: SelectionKind;
  id: string;
}

export function useCanvasNavigation(place: PlaceStore) {
  const { mode, schemaOpen, schemaFocus } = place;
  const hoveredCardId = ref<string>();
  const selection = ref<Selection>();
  const drawerCollapsed = ref(false);
  const drawerOpen = computed(() => selection.value !== undefined);

  function select(next: Selection | undefined): void {
    selection.value = next;

    if (next !== undefined) {
      drawerCollapsed.value = false;
    }
  }

  function toggleSelect(next: Selection): void {
    const isSame = selection.value?.kind === next.kind && selection.value.id === next.id;

    select(isSame ? undefined : next);
  }

  function openSchema(table?: string): void {
    place.openSchemaPlace(table);

    if (selection.value?.kind === 'table') {
      selection.value = undefined;
    }
  }

  function closeSchema(): void {
    place.closeSchemaPlace();
  }

  function closeDrawerTab(): void {
    select(undefined);
  }

  return { mode, schemaOpen, schemaFocus, hoveredCardId, selection, drawerCollapsed, drawerOpen, select, toggleSelect, openSchema, closeSchema, closeDrawerTab, ...useExpansion(), ...useArchitectureFocus(place) };
}
