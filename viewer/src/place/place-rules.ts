import { countCountedUnits, type ReviewUnit, type ReviewUnits, type UnitKind } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import type { PlaceRules } from './place';

function findFirstUnit(units: readonly ReviewUnit[]): string | undefined {
  return (units.find((unit) => !unit.isTest) ?? units[0])?.key;
}

export function buildPlaceRules(report: ViewData, units: ReviewUnits): PlaceRules {
  const dependencies = report.architecture?.dependencies;
  const kinds: UnitKind[] = countCountedUnits(units.page) > 0 ? ['page', 'api'] : ['api', 'page'];

  return {
    modes: report.base === report.head ? ['architecture'] : ['review', 'architecture'],
    kinds,
    maps: dependencies === undefined ? ['system'] : ['dependencies', 'system'],
    units: { page: new Set(units.page.map((unit) => unit.key)), api: new Set(units.api.map((unit) => unit.key)) },
    firstUnits: { page: findFirstUnit(units.page), api: findFirstUnit(units.api) },
    scopes: new Set(dependencies?.levels.flatMap((level) => (level.scope === undefined || level.scope === null ? [] : [level.scope])) ?? []),
  };
}
