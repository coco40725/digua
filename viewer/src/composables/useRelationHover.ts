import { computed, ref, type ComputedRef } from 'vue';
import { collectRelationRows, listHoveredRelations, type RelationHover } from '../filter/relation-hover';
import type { EdgeModel } from '../view-data/card-model';

export function useRelationHover(edges: ComputedRef<readonly EdgeModel[]>) {
  const hover = ref<RelationHover>();
  const hovered = computed(() => listHoveredRelations(edges.value, hover.value));
  const litRelationIds = computed(() => new Set(hovered.value.map((edge) => edge.id)));
  const relationRowIds = computed(() => collectRelationRows(hovered.value));

  function markHoveredRow(rowId: string | undefined): void {
    hover.value = rowId === undefined ? undefined : { kind: 'row', rowId };
  }

  function markHoveredRelation(edgeId: string, part: 'trunk' | 'line' | undefined): void {
    hover.value = part === undefined ? undefined : { kind: part, edgeId };
  }

  function describeRelation(edgeId: string) {
    const isLit = litRelationIds.value.has(edgeId);

    return { lit: isLit, faded: litRelationIds.value.size > 0 && !isLit };
  }

  return { relationRowIds, markHoveredRow, markHoveredRelation, describeRelation };
}
