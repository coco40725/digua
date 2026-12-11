import type { DependencyMap } from '../view-data/architecture';
import { listTrail } from './dependency-level';
import { findDependencySpot } from './dependency-spot';

export interface FocusStart {
  targetId: string;
  name: string;
}

export interface FocusOrigin extends FocusStart {
  scopeNames?: string[];
}

export function listFocusOrigins(map: DependencyMap | undefined, starts: readonly FocusStart[]): FocusOrigin[] {
  const unitsById = new Map((map?.units ?? []).map((unit) => [unit.id, unit]));

  return starts.map((start) => {
    const spot = findDependencySpot(map, start.targetId);

    if (spot === undefined || !('card' in spot)) {
      return { ...start };
    }

    return { ...start, scopeNames: listTrail(unitsById, spot.scope ?? undefined).map((unit) => unit.name) };
  });
}
