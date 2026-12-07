import ELK from 'elkjs/lib/elk.bundled.js';
import { ref, watch, type ComputedRef, type Ref } from 'vue';
import type { ArchitectureStructure } from '../lib/architecture-canvas';
import { buildElkGraph, type ElkNodeJson } from '../lib/elk-graph';
import { readElkLayout, type LaidOutCanvas } from '../lib/elk-result';

export function useElkLayout(structure: ComputedRef<ArchitectureStructure | undefined>): Ref<LaidOutCanvas | undefined> {
  const elk = new ELK();
  const laidOut = ref<LaidOutCanvas>();
  let generation = 0;

  watch(structure, (current) => {
    generation += 1;

    const requested = generation;

    if (current === undefined) {
      laidOut.value = undefined;
      return;
    }

    void elk.layout(buildElkGraph(current.groups, current.cards, current.edges) as never).then((layoutGraph) => {
      if (requested === generation) {
        laidOut.value = readElkLayout(layoutGraph as unknown as ElkNodeJson, current.groups, current.cards);
      }
    });
  }, { immediate: true });

  return laidOut;
}
