import type { RouteEnd, RouteEndKind } from '../view-data/architecture';
import { translate, translatePlural } from './i18n/translate';
import type { ImpactPath } from './review-units';

export type { RouteEnd, RouteEndKind } from '../view-data/architecture';

export interface CatalogRoute {
  key: string;
  label: string;
  summary: string;
  writes: boolean;
  endKind?: RouteEndKind;
  paths: ImpactPath[];
}

const SHOWN_NAMES = 2;

function listNames(names: readonly string[]): string {
  const shown = names.slice(0, SHOWN_NAMES).join(translate('canvas.listSeparator'));

  return names.length > SHOWN_NAMES ? translate('canvas.routeEnds.tablesAndMore', { names: shown, count: names.length }) : shown;
}

export function describeRouteEnds(ends: readonly RouteEnd[]): string {
  const written = ends.filter((end) => end.writes && end.is_table).map((end) => end.name);
  const read = ends.filter((end) => !end.writes && end.is_table);
  const services = ends.filter((end) => !end.is_table).map((end) => end.name);
  const parts = [written.length > 0 ? translate('canvas.routeEnds.writes', { names: listNames(written) }) : '', read.length > 0 ? translatePlural('canvas.routeEnds.readsTables', read.length) : '', services.join(translate('canvas.listSeparator'))];
  const text = parts.filter((part) => part !== '').join(translate('canvas.clauseSeparator'));

  return text === '' ? translate('canvas.routeEnds.none') : text;
}

export function describeEnd(end: RouteEnd): string {
  if (!end.is_table) {
    return end.name;
  }

  return translate(end.writes ? 'canvas.routeEnds.writesOne' : 'canvas.routeEnds.readsOne', { name: end.name });
}
