import ELK from 'elkjs/lib/elk-api.js';
import workerSource from 'elkjs/lib/elk-worker.min.js?raw';
import { shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import type { ElkNodeJson } from '../layout/elk-graph';
import { readElkLayout, type LaidOutCanvas } from '../layout/elk-result';
import { selectClosestVariant, type ElkVariant, type LaidOutVariant } from '../layout/elk-variants';
import type { LayoutStructure } from '../view-data/layout-groups';

const CACHE_SIZE = 12;

export interface LayoutPlan {
  aspectRatio: number;
  listVariants: (structure: LayoutStructure) => ElkVariant[];
}

function createWorker(): Worker {
  return new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
}

function removeStaleLayouts(cache: Map<string, LaidOutVariant>): void {
  [...cache.keys()].slice(0, Math.max(0, cache.size - CACHE_SIZE)).forEach((stale) => cache.delete(stale));
}

function readVariant(variant: LaidOutVariant, structure: LayoutStructure): LaidOutCanvas {
  return { ...readElkLayout(variant.root, structure.groups, structure.cards), arrangement: variant.arrangement };
}

export function useElkLayout(structure: ComputedRef<LayoutStructure | undefined>, pending: Ref<boolean>, plan: LayoutPlan): Ref<LaidOutCanvas | undefined> {
  const elk = new ELK({ workerFactory: createWorker });
  const laidOut = shallowRef<LaidOutCanvas>();
  const cache = new Map<string, LaidOutVariant>();
  const placeVariant = (variant: ElkVariant) => elk.layout(variant.graph as never).then((root) => ({ arrangement: variant.arrangement, root: root as unknown as ElkNodeJson }));
  let generation = 0;

  watch(structure, (current) => {
    generation += 1;

    const requested = generation;
    const variants = current && plan.listVariants(current);
    const key = variants && JSON.stringify(variants);
    const cached = key === undefined ? undefined : cache.get(key);

    if (current === undefined || variants === undefined || key === undefined || cached !== undefined) {
      laidOut.value = current && cached && readVariant(cached, current);
      pending.value = false;
      return;
    }

    pending.value = true;
    void Promise.all(variants.map(placeVariant)).then((laidVariants) => {
      const chosen = selectClosestVariant(laidVariants, plan.aspectRatio);

      if (chosen !== undefined) {
        cache.set(key, chosen);
        removeStaleLayouts(cache);
      }

      if (requested === generation) {
        laidOut.value = chosen && readVariant(chosen, current);
        pending.value = false;
      }
    });
  }, { immediate: true });

  return laidOut;
}
