import type { CardModel } from './card-model';
import type { ImpactReport } from './report-model';
import type { ImpactPath } from './review-units';
import { findDatabaseCardId } from './system-cards';

export function findMapCard(target: string, anchors: ReadonlyMap<string, string>, report: ImpactReport): string | undefined {
  if (target.startsWith('class:')) {
    return anchors.get(target.slice('class:'.length));
  }

  return target.startsWith('table:') ? findDatabaseCardId(report, target.slice('table:'.length)) : target;
}

export function listRouteMapCards(paths: readonly ImpactPath[], anchors: ReadonlyMap<string, string>, report: ImpactReport): Set<string> {
  return new Set(paths.flatMap((path) => (path.hops ?? []).flatMap((hop) => findMapCard(hop.target, anchors, report) ?? [])));
}

export function markOffRouteCards(cards: readonly CardModel[], onRoute: ReadonlySet<string>): CardModel[] {
  return cards.map((card) => (onRoute.has(card.id) ? card : { ...card, dimmed: true }));
}
