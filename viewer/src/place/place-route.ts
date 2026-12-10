import type { TraceDirection } from '../filter/edge-trace';
import type { UnitKind } from '../view-data/review-units';
import type { ArchitectureMap, ArchitecturePlace, Place, ReviewPlace, SchemaPlace } from './place';

export type RouteQueryValue = string | null | readonly (string | null)[] | undefined;

export type RouteQuery = Readonly<Record<string, RouteQueryValue>>;

export interface PlaceRoute {
  path: string;
  query: Record<string, string | string[]>;
}

export const PLACE_ROUTE_PATHS = ['/review/:kind(page|api)', '/architecture/:map(dependencies|system)/:scope(.*)*'] as const;

const DIRECTIONS: readonly TraceDirection[] = ['both', 'down', 'up', 'hidden'];

const UNIT_KINDS: readonly UnitKind[] = ['page', 'api'];

const MAPS: readonly ArchitectureMap[] = ['dependencies', 'system'];

function listValues(value: RouteQueryValue): string[] {
  if (value === undefined || value === null) {
    return [];
  }

  return typeof value === 'string' ? [value] : value.filter((item): item is string => item !== null);
}

function readValue(query: RouteQuery, key: string): string | undefined {
  return listValues(query[key])[0];
}

function encodeSegment(segment: string): string {
  return encodeURI(segment).replace(/[?#]/g, (character) => encodeURIComponent(character));
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function encodeStart([startId, direction]: [string, TraceDirection]): string {
  return `${direction}:${startId}`;
}

function decodeStart(text: string): [string, TraceDirection] {
  const split = text.indexOf(':');
  const direction = DIRECTIONS.find((candidate) => candidate === text.slice(0, split));

  return direction === undefined ? [text, 'both'] : [text.slice(split + 1), direction];
}

function encodeReview(review: ReviewPlace): PlaceRoute {
  return { path: `/review/${review.kind}`, query: review.unit === undefined ? {} : { unit: review.unit } };
}

function encodeArchitecture(architecture: ArchitecturePlace): PlaceRoute {
  const query: Record<string, string | string[]> = {};
  const scope = architecture.scope === null ? '' : `/${architecture.scope.split('/').map(encodeSegment).join('/')}`;

  if (architecture.starts.size > 0) {
    query.start = [...architecture.starts].map(encodeStart);
  }

  if (architecture.paths.size > 0) {
    query.path = [...architecture.paths];
  }

  if (architecture.agent !== undefined) {
    query.agent = architecture.agent;
  }

  return { path: `/architecture/${architecture.map}${scope}`, query };
}

export function encodePlace(place: Place): PlaceRoute {
  const route = place.mode === 'review' ? encodeReview(place.review) : encodeArchitecture(place.architecture);

  return place.schema === undefined ? route : { path: route.path, query: { ...route.query, schema: place.schema.table ?? '' } };
}

function decodeReview(kind: UnitKind, query: RouteQuery): ReviewPlace {
  const unit = readValue(query, 'unit');

  return unit === undefined ? { kind } : { kind, unit };
}

function decodeArchitecture(map: ArchitectureMap, scopeSegments: readonly string[], query: RouteQuery): ArchitecturePlace {
  const agent = readValue(query, 'agent');
  const architecture = {
    map,
    scope: scopeSegments.length === 0 ? null : scopeSegments.join('/'),
    starts: new Map(listValues(query.start).map(decodeStart)),
    paths: new Set(listValues(query.path)),
  };

  return agent === undefined ? architecture : { ...architecture, agent };
}

function decodeSchema(query: RouteQuery): SchemaPlace | undefined {
  if (!('schema' in query) || query.schema === undefined) {
    return undefined;
  }

  const table = readValue(query, 'schema');

  return table === undefined || table === '' ? {} : { table };
}

function decodeView(segments: readonly string[], query: RouteQuery, fallback: Place): Place {
  const [mode, part] = segments;
  const kind = UNIT_KINDS.find((candidate) => candidate === part);
  const map = MAPS.find((candidate) => candidate === part);

  if (segments.length === 2 && mode === 'review' && kind !== undefined) {
    return { mode, review: decodeReview(kind, query), architecture: fallback.architecture };
  }

  if (mode === 'architecture' && map !== undefined) {
    return { mode, review: fallback.review, architecture: decodeArchitecture(map, segments.slice(2), query) };
  }

  return { mode: fallback.mode, review: fallback.review, architecture: fallback.architecture };
}

export function decodePlace(path: string, query: RouteQuery, fallback: Place): Place {
  const decoded = decodeView(path.split('/').filter((segment) => segment !== '').map(decodeSegment), query, fallback);
  const schema = decodeSchema(query);

  return schema === undefined ? decoded : { ...decoded, schema };
}

function formatQuery(query: RouteQuery): string {
  return Object.keys(query).sort().flatMap((key) => (query[key] === null ? [key] : listValues(query[key]).map((value) => `${key}=${value}`))).join('&');
}

export function formatPlaceRoute(path: string, query: RouteQuery): string {
  return `${path.split('/').map(decodeSegment).join('/')}?${formatQuery(query)}`;
}

export function isSamePlace(left: Place, right: Place): boolean {
  const leftRoute = encodePlace(left);
  const rightRoute = encodePlace(right);

  return formatPlaceRoute(leftRoute.path, leftRoute.query) === formatPlaceRoute(rightRoute.path, rightRoute.query);
}
