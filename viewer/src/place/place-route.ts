import type { DependencyLayout } from '../filter/dependency-level';
import type { TraceDirection } from '../filter/edge-trace';
import type { UnitKind } from '../view-data/review-units';
import { decodeIdRanges, encodeIdRanges } from './id-ranges';
import { findIdNumber, findNumberedId } from './numbered-ids';
import type { ArchitecturePlace, Place, PlaceNumbers, ReviewPlace, SchemaPlace } from './place';

type RouteQueryValue = string | null | readonly (string | null)[] | undefined;

export type RouteQuery = Readonly<Record<string, RouteQueryValue>>;

export interface PlaceRoute {
  path: string;
  query: Record<string, string | string[]>;
}

export const PLACE_ROUTE_PATHS = ['/review/:kind(page|api)', '/architecture/:map(dependencies|system)/:scope(.*)*'] as const;

const DIRECTIONS: readonly TraceDirection[] = ['both', 'down', 'up', 'hidden'];

const UNIT_KINDS: readonly UnitKind[] = ['page', 'api'];

const DEPENDENCIES = 'dependencies';

const RETIRED_MAP = 'system';

const REPORT_KEY = 'report';

const LAYOUT_KEY = 'matrix';

const LAYOUT_NUMBERS: Readonly<Record<DependencyLayout, string>> = { graph: '0', explorer: '2' };

function listValues(value: RouteQueryValue): string[] {
  if (value === undefined || value === null) {
    return [];
  }

  return typeof value === 'string' ? [value] : value.filter((item): item is string => item !== null);
}

function readValue(query: RouteQuery, key: string): string | undefined {
  return listValues(query[key])[0];
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function encodeStart(numbers: PlaceNumbers, [startId, direction]: [string, TraceDirection]): string[] {
  const number = findIdNumber(numbers.targets, startId);

  return number === undefined ? [] : [`${number}.${direction}`];
}

function decodeStart(numbers: PlaceNumbers, text: string): [string, TraceDirection][] {
  const [numberText, directionText] = text.split('.');
  const startId = findNumberedId(numbers.targets, numberText);
  const direction = directionText === undefined ? 'both' : DIRECTIONS.find((candidate) => candidate === directionText);

  return startId === undefined || direction === undefined ? [] : [[startId, direction]];
}

function encodeReview(review: ReviewPlace, numbers: PlaceNumbers): PlaceRoute {
  const unit = findIdNumber(numbers.units, review.unit);

  return { path: `/review/${review.kind}`, query: unit === undefined ? {} : { unit } };
}

function encodeLevelView(architecture: ArchitecturePlace, numbers: PlaceNumbers): Record<string, string> {
  const card = findIdNumber(numbers.spots, architecture.card);
  const layout = architecture.layout === undefined ? undefined : LAYOUT_NUMBERS[architecture.layout];

  return { ...(card === undefined ? {} : { card }), ...(layout === undefined ? {} : { [LAYOUT_KEY]: layout }) };
}

function encodeArchitecture(architecture: ArchitecturePlace, numbers: PlaceNumbers): PlaceRoute {
  const query: Record<string, string | string[]> = encodeLevelView(architecture, numbers);
  const scope = architecture.scope === null ? undefined : findIdNumber(numbers.spots, architecture.scope);
  const starts = [...architecture.starts].flatMap((start) => encodeStart(numbers, start));
  const paths = encodeIdRanges(numbers.paths, architecture.paths);

  if (starts.length > 0) {
    query.start = starts;
  }

  if (paths !== undefined) {
    query.path = paths;
  }

  if (architecture.agent !== undefined) {
    query.agent = String(architecture.agent);
  }

  return { path: `/architecture/${DEPENDENCIES}${scope === undefined ? '' : `/${scope}`}`, query };
}

function encodeView(place: Place, numbers: PlaceNumbers): PlaceRoute {
  const route = place.mode === 'review' ? encodeReview(place.review, numbers) : encodeArchitecture(place.architecture, numbers);

  return place.schema === undefined ? route : { path: route.path, query: { ...route.query, schema: findIdNumber(numbers.tables, place.schema.table) ?? '' } };
}

export function encodePlace(place: Place, numbers: PlaceNumbers): PlaceRoute {
  const route = encodeView(place, numbers);

  return { path: route.path, query: { ...route.query, [REPORT_KEY]: numbers.report } };
}

function decodeReview(kind: UnitKind, query: RouteQuery, numbers: PlaceNumbers): ReviewPlace {
  const unit = findNumberedId(numbers.units, readValue(query, 'unit'));

  return unit === undefined ? { kind } : { kind, unit };
}

function decodeAgent(query: RouteQuery): number | undefined {
  const text = readValue(query, 'agent');

  return text !== undefined && /^\d+$/.test(text) ? Number(text) : undefined;
}

function decodeLayout(query: RouteQuery): DependencyLayout | undefined {
  const text = readValue(query, LAYOUT_KEY);

  return (Object.keys(LAYOUT_NUMBERS) as DependencyLayout[]).find((layout) => LAYOUT_NUMBERS[layout] === text);
}

function decodeArchitecture(scopeSegment: string | undefined, query: RouteQuery, numbers: PlaceNumbers): ArchitecturePlace {
  const agent = decodeAgent(query);
  const layout = decodeLayout(query);
  const card = findNumberedId(numbers.spots, readValue(query, 'card'));
  const architecture: ArchitecturePlace = {
    scope: findNumberedId(numbers.spots, scopeSegment) ?? null,
    starts: new Map(listValues(query.start).flatMap((text) => decodeStart(numbers, text))),
    paths: new Set(listValues(query.path).flatMap((text) => decodeIdRanges(numbers.paths, text))),
  };

  return { ...architecture, ...(card === undefined ? {} : { card }), ...(layout === undefined ? {} : { layout }), ...(agent === undefined ? {} : { agent }) };
}

function decodeSchema(query: RouteQuery, numbers: PlaceNumbers): SchemaPlace | undefined {
  if (!('schema' in query) || query.schema === undefined) {
    return undefined;
  }

  const table = findNumberedId(numbers.tables, readValue(query, 'schema'));

  return table === undefined ? {} : { table };
}

function decodeView(segments: readonly string[], query: RouteQuery, fallback: Place, numbers: PlaceNumbers): Place {
  const [mode, part, scopeSegment] = segments;
  const kind = UNIT_KINDS.find((candidate) => candidate === part);

  if (segments.length === 2 && mode === 'review' && kind !== undefined) {
    return { mode, review: decodeReview(kind, query, numbers), architecture: fallback.architecture };
  }

  if (mode === 'architecture' && part === DEPENDENCIES) {
    return { mode, review: fallback.review, architecture: decodeArchitecture(scopeSegment, query, numbers) };
  }

  if (mode === 'architecture' && part === RETIRED_MAP) {
    return { mode, review: fallback.review, architecture: { scope: null, starts: new Map(), paths: new Set() } };
  }

  return { mode: fallback.mode, review: fallback.review, architecture: fallback.architecture };
}

export function decodePlace(path: string, query: RouteQuery, fallback: Place, numbers: PlaceNumbers): Place {
  const isThisReport = readValue(query, REPORT_KEY) === numbers.report;
  const segments = path.split('/').filter((segment) => segment !== '').map(decodeSegment);
  const kept: RouteQuery = isThisReport ? query : {};
  const decoded = decodeView(isThisReport ? segments : segments.slice(0, 2), kept, fallback, numbers);
  const schema = decodeSchema(kept, numbers);

  return schema === undefined ? decoded : { ...decoded, schema };
}

function formatQuery(query: RouteQuery): string {
  return Object.keys(query).sort().flatMap((key) => (query[key] === null ? [key] : listValues(query[key]).map((value) => `${key}=${value}`))).join('&');
}

export function formatPlaceRoute(path: string, query: RouteQuery): string {
  return `${path.split('/').map(decodeSegment).join('/')}?${formatQuery(query)}`;
}

export function isSamePlace(left: Place, right: Place, numbers: PlaceNumbers): boolean {
  const leftRoute = encodePlace(left, numbers);
  const rightRoute = encodePlace(right, numbers);

  return formatPlaceRoute(leftRoute.path, leftRoute.query) === formatPlaceRoute(rightRoute.path, rightRoute.query);
}
