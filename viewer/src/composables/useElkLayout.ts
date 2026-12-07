import ELK from 'elkjs/lib/elk-api.js';
import workerSource from 'elkjs/lib/elk-worker.min.js?raw';
import { ref, watch, type ComputedRef, type Ref } from 'vue';
import type { ArchitectureStructure } from '../lib/architecture-canvas';
import { buildElkGraph, type ElkNodeJson } from '../lib/elk-graph';
import { readElkLayout, type LaidOutCanvas } from '../lib/elk-result';

const CACHE_SIZE = 12;

function createWorker(): Worker {
  return new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
}

function removeStaleLayouts(cache: Map<string, ElkNodeJson>): void {
  [...cache.keys()].slice(0, Math.max(0, cache.size - CACHE_SIZE)).forEach((stale) => cache.delete(stale));
}

export function useElkLayout(structure: ComputedRef<ArchitectureStructure | undefined>, pending: Ref<boolean>): Ref<LaidOutCanvas | undefined> {
  const elk = new ELK({ workerFactory: createWorker });
  const laidOut = ref<LaidOutCanvas>();
  const cache = new Map<string, ElkNodeJson>();
  let generation = 0;

  watch(structure, (current) => {
    generation += 1;

    const requested = generation;
    const graph = current && buildElkGraph(current.groups, current.cards, current.edges);
    const key = graph && JSON.stringify(graph);
    const cached = key === undefined ? undefined : cache.get(key);

    if (current === undefined || graph === undefined || key === undefined || cached !== undefined) {
      laidOut.value = current && cached && readElkLayout(cached, current.groups, current.cards);
      pending.value = false;
      return;
    }

    pending.value = true;
    void elk.layout(graph as never).then((layoutGraph) => {
      cache.set(key, layoutGraph as unknown as ElkNodeJson);
      removeStaleLayouts(cache);

      if (requested === generation) {
        laidOut.value = readElkLayout(layoutGraph as unknown as ElkNodeJson, current.groups, current.cards);
        pending.value = false;
      }
    });
  }, { immediate: true });

  return laidOut;
}
