import type { TraceDirection } from '../filter/edge-trace';
import type { UnitKind } from '../view-data/review-units';

export type ReportMode = 'review' | 'architecture';

export type ArchitectureMap = 'dependencies' | 'system';

export interface ReviewPlace {
  kind: UnitKind;
  unit?: string;
}

export interface ArchitecturePlace {
  map: ArchitectureMap;
  scope: string | null;
  starts: Map<string, TraceDirection>;
  paths: Set<string>;
  agent?: string;
}

export interface SchemaPlace {
  table?: string;
}

export interface Place {
  mode: ReportMode;
  review: ReviewPlace;
  architecture: ArchitecturePlace;
  schema?: SchemaPlace;
}

export interface PlaceRules {
  modes: readonly ReportMode[];
  kinds: readonly UnitKind[];
  maps: readonly ArchitectureMap[];
  units: Readonly<Record<UnitKind, ReadonlySet<string>>>;
  firstUnits: Readonly<Record<UnitKind, string | undefined>>;
  scopes: ReadonlySet<string>;
}

function selectAllowed<T>(value: T, allowed: readonly T[]): T {
  return allowed.includes(value) || allowed[0] === undefined ? value : allowed[0];
}

function normalizeReview(review: ReviewPlace, rules: PlaceRules): ReviewPlace {
  const kind = selectAllowed(review.kind, rules.kinds);
  const unit = review.unit !== undefined && rules.units[kind].has(review.unit) ? review.unit : rules.firstUnits[kind];

  return unit === undefined ? { kind } : { kind, unit };
}

function normalizeArchitecture(architecture: ArchitecturePlace, rules: PlaceRules): ArchitecturePlace {
  const scope = architecture.scope !== null && rules.scopes.has(architecture.scope) ? architecture.scope : null;
  const agent = architecture.starts.size > 0 ? architecture.agent : undefined;
  const normalized = { map: selectAllowed(architecture.map, rules.maps), scope, starts: architecture.starts, paths: architecture.paths };

  return agent === undefined ? normalized : { ...normalized, agent };
}

export function normalizePlace(place: Place, rules: PlaceRules): Place {
  const normalized = { mode: selectAllowed(place.mode, rules.modes), review: normalizeReview(place.review, rules), architecture: normalizeArchitecture(place.architecture, rules) };

  return place.schema === undefined ? normalized : { ...normalized, schema: place.schema };
}

export function createFirstPlace(rules: PlaceRules): Place {
  const review: ReviewPlace = { kind: rules.kinds[0] ?? 'page' };
  const architecture: ArchitecturePlace = { map: rules.maps[0] ?? 'system', scope: null, starts: new Map(), paths: new Set() };

  return normalizePlace({ mode: rules.modes[0] ?? 'architecture', review, architecture }, rules);
}
