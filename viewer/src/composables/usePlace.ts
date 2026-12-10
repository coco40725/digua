import { computed, shallowRef, type WritableComputedRef } from 'vue';
import { createFirstPlace, normalizePlace, selectScopeLayout, type ArchitecturePlace, type Place, type PlaceRules, type ReviewPlace } from '../place/place';

export type PlaceStore = ReturnType<typeof usePlace>;

function placeField<T>(read: () => T, write: (value: T) => void): WritableComputedRef<T> {
  return computed({ get: read, set: write });
}

export function usePlace(rules: PlaceRules) {
  const place = shallowRef<Place>(createFirstPlace(rules));

  function movePlace(change: (current: Place) => Place): void {
    place.value = normalizePlace(change(place.value), rules);
  }

  function moveReview(change: Partial<ReviewPlace>): void {
    movePlace((current) => ({ ...current, review: { ...current.review, ...change } }));
  }

  function moveArchitecture(change: Partial<ArchitecturePlace>): void {
    movePlace((current) => ({ ...current, architecture: { ...current.architecture, ...change } }));
  }

  function openSchemaPlace(table: string | undefined): void {
    movePlace((current) => ({ ...current, schema: table === undefined ? {} : { table } }));
  }

  function closeSchemaPlace(): void {
    movePlace((current) => ({ mode: current.mode, review: current.review, architecture: current.architecture }));
  }

  return {
    place, rules, movePlace, moveReview, moveArchitecture, openSchemaPlace, closeSchemaPlace,
    mode: placeField(() => place.value.mode, (mode) => movePlace((current) => ({ ...current, mode }))),
    unitKind: placeField(() => place.value.review.kind, (kind) => moveReview({ kind })),
    selectedKey: placeField(() => place.value.review.unit, (unit) => moveReview({ unit })),
    dependencyScope: placeField(() => place.value.architecture.scope, (scope) => moveArchitecture({ scope, card: undefined, layout: undefined })),
    dependencyLayout: placeField(() => place.value.architecture.layout ?? selectScopeLayout(place.value.architecture.scope, rules), (layout) => moveArchitecture({ layout })),
    dependencyCard: placeField(() => place.value.architecture.card, (card) => moveArchitecture({ card })),
    schemaOpen: placeField(() => place.value.schema !== undefined, (open) => (open ? openSchemaPlace(place.value.schema?.table) : closeSchemaPlace())),
    schemaFocus: placeField(() => place.value.schema?.table, (table) => place.value.schema !== undefined && openSchemaPlace(table)),
  };
}
