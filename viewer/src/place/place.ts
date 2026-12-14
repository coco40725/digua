import type { DependencyLayout } from '../filter/dependency-level';
import type { TraceDirection } from '../filter/edge-trace';
import type { UnitKind } from '../view-data/review-units';
import type { NumberedIds } from './numbered-ids';

export type ReportMode = 'review' | 'architecture';

export interface ReviewPlace {
  kind: UnitKind;
  unit?: string;
}

export interface ArchitecturePlace {
  scope: string | null;
  card?: string;
  layout?: DependencyLayout;
  starts: Map<string, TraceDirection>;
  paths: Set<string>;
  agent?: number;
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

export interface PlaceNumbers {
  units: NumberedIds;
  spots: NumberedIds;
  targets: NumberedIds;
  paths: NumberedIds;
  tables: NumberedIds;
  report: string;
}

export interface PlaceRules {
  modes: readonly ReportMode[];
  kinds: readonly UnitKind[];
  units: Readonly<Record<UnitKind, ReadonlySet<string>>>;
  firstUnits: Readonly<Record<UnitKind, string | undefined>>;
  scopes: ReadonlySet<string>;
  denseScopes: ReadonlySet<string>;
  numbers: PlaceNumbers;
}

function selectAllowed<T>(value: T, allowed: readonly T[]): T {
  return allowed.includes(value) || allowed[0] === undefined ? value : allowed[0];
}

function normalizeReview(review: ReviewPlace, rules: PlaceRules): ReviewPlace {
  const kind = selectAllowed(review.kind, rules.kinds);
  const unit = review.unit !== undefined && rules.units[kind].has(review.unit) ? review.unit : rules.firstUnits[kind];

  return unit === undefined ? { kind } : { kind, unit };
}

export function selectScopeLayout(scope: string | null, rules: Pick<PlaceRules, 'denseScopes'>): DependencyLayout {
  return scope !== null && rules.denseScopes.has(scope) ? 'explorer' : 'graph';
}

export function isDefaultExplorer(architecture: Pick<ArchitecturePlace, 'scope' | 'layout'>, rules: Pick<PlaceRules, 'denseScopes'>): boolean {
  return architecture.layout === undefined && selectScopeLayout(architecture.scope, rules) === 'explorer';
}

function normalizeLayout(scope: string | null, layout: DependencyLayout | undefined, rules: PlaceRules): DependencyLayout | undefined {
  return scope === null || layout === selectScopeLayout(scope, rules) ? undefined : layout;
}

function normalizeArchitecture(architecture: ArchitecturePlace, rules: PlaceRules): ArchitecturePlace {
  const scope = architecture.scope !== null && rules.scopes.has(architecture.scope) ? architecture.scope : null;
  const card = architecture.card !== undefined && rules.numbers.spots.numbers.has(architecture.card) ? architecture.card : undefined;
  const agent = architecture.starts.size > 0 ? architecture.agent : undefined;
  const layout = normalizeLayout(scope, architecture.layout, rules);
  const normalized: ArchitecturePlace = { scope, starts: architecture.starts, paths: architecture.paths };

  return { ...normalized, ...(card === undefined ? {} : { card }), ...(layout === undefined ? {} : { layout }), ...(agent === undefined ? {} : { agent }) };
}

export function normalizePlace(place: Place, rules: PlaceRules): Place {
  const normalized = { mode: selectAllowed(place.mode, rules.modes), review: normalizeReview(place.review, rules), architecture: normalizeArchitecture(place.architecture, rules) };

  return place.schema === undefined ? normalized : { ...normalized, schema: place.schema };
}

export function createFirstPlace(rules: PlaceRules): Place {
  const review: ReviewPlace = { kind: rules.kinds[0] ?? 'page' };
  const architecture: ArchitecturePlace = { scope: null, starts: new Map(), paths: new Set() };

  return normalizePlace({ mode: rules.modes[0] ?? 'architecture', review, architecture }, rules);
}
