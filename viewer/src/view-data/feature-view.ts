import { parseViewData } from './parse-view-data';
import { readRawFeaturePath, readRawViewData } from './raw/relations';
import type { FeatureMember, FeaturePathData, FeatureSeed, FeatureView, ViewData, ViewEdge } from './view-data';

export interface FeatureViewData extends ViewData {
  kind: 'feature';
  feature: FeatureView;
}

export interface FeatureViewSummary {
  name: string;
  created_at: string;
  base: string;
  head: string;
  seeds: FeatureSeed[];
  node_count: number;
  edge_count: number;
  entrypoint_count: number;
  resource_count: number;
  path_count: number;
  unreached_seeds: string[];
  unresolved_seeds: string[];
  truncated: boolean;
  cut_at: string[];
  omitted_paths: number;
}

export interface BrokenFeatureView {
  name: string;
  error: string;
}

export type FeatureViewListing = FeatureViewSummary | BrokenFeatureView;

interface FeatureLookups {
  members: Map<string, FeatureMember>;
  edges: Map<string, ViewEdge>;
  seeds: Set<string>;
}

const cache = new WeakMap<FeatureViewData, FeatureLookups>();

export function isFeatureView(view: ViewData): view is FeatureViewData {
  return view.kind === 'feature' && view.feature !== undefined;
}

export function parseFeatureView(json: string): FeatureViewData {
  const view = parseViewData(json);

  if (!isFeatureView(view)) {
    throw new Error(`not a feature view: kind ${view.kind ?? 'review'}`);
  }

  return view;
}

export function parseFeatureViewList(json: string): FeatureViewListing[] {
  const parsed: unknown = JSON.parse(json);

  if (!Array.isArray(parsed)) {
    throw new Error('the feature view list is not an array');
  }

  return parsed as FeatureViewListing[];
}

export function isBrokenFeatureView(listing: FeatureViewListing): listing is BrokenFeatureView {
  return 'error' in listing;
}

function readFeatureLookups(view: FeatureViewData): FeatureLookups {
  const known = cache.get(view);

  if (known !== undefined) {
    return known;
  }

  const built = {
    members: new Map(view.feature.members.map((member) => [member.node, member])),
    edges: new Map(readRawViewData(view).edges.map((edge) => [edge.id, edge])),
    seeds: new Set(view.feature.seeds.flatMap((seed) => seed.nodes)),
  };

  cache.set(view, built);

  return built;
}

export function findFeatureMember(view: FeatureViewData, nodeId: string): FeatureMember | undefined {
  return readFeatureLookups(view).members.get(nodeId);
}

export function isFeatureSeed(view: FeatureViewData, nodeId: string): boolean {
  return readFeatureLookups(view).seeds.has(nodeId);
}

export function listFeatureEdges(view: FeatureViewData): ViewEdge[] {
  return [...readFeatureLookups(view).edges.values()];
}

export function listFeaturePathEdges(view: FeatureViewData, path: FeaturePathData): ViewEdge[] {
  const edges = readFeatureLookups(view).edges;

  return readRawFeaturePath(path).edges.flatMap((edgeId) => {
    const edge = edges.get(edgeId);

    return edge === undefined ? [] : [edge];
  });
}

export function findNewestFeatureView(listings: readonly FeatureViewListing[]): FeatureViewSummary | undefined {
  const summaries = listings.filter((listing): listing is FeatureViewSummary => !isBrokenFeatureView(listing));

  return summaries.reduce<FeatureViewSummary | undefined>(
    (newest, summary) => (newest === undefined || summary.created_at > newest.created_at ? summary : newest),
    undefined,
  );
}

const readStamp = (listing: FeatureViewListing) => (isBrokenFeatureView(listing) ? listing.error : listing.created_at);

export function listChangedFeatureViews(previous: readonly FeatureViewListing[], current: readonly FeatureViewListing[]): string[] {
  const stampByName = new Map(previous.map((listing) => [listing.name, readStamp(listing)]));

  return current.filter((listing) => stampByName.get(listing.name) !== readStamp(listing)).map((listing) => listing.name);
}
