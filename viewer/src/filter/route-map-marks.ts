import type { CardModel } from '../view-data/card-model';
import type { ViewData } from '../view-data/view-data';
import type { ImpactPath } from '../view-data/review-units';
import { listPathTargets } from '../view-data/route-parts';
import { findDatabaseCardId } from '../view-data/table-databases';

export function findMapCard(target: string, anchors: ReadonlyMap<string, string>, report: ViewData): string | undefined {
  if (target.startsWith('class:')) {
    return anchors.get(target.slice('class:'.length));
  }

  return target.startsWith('table:') ? findDatabaseCardId(report, target.slice('table:'.length)) : target;
}

export function listRouteMapCards(paths: readonly ImpactPath[], anchors: ReadonlyMap<string, string>, report: ViewData): Set<string> {
  return new Set(paths.flatMap((path) => listPathTargets(path).flatMap((target) => findMapCard(target, anchors, report) ?? [])));
}

export function markOffRouteCards(cards: readonly CardModel[], onRoute: ReadonlySet<string>): CardModel[] {
  return cards.map((card) => (onRoute.has(card.id) ? card : { ...card, dimmed: true }));
}
