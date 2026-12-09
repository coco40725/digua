import { measureCardHeight, type CardModel, type EdgeModel } from './card-model';
import { formatHopKey } from './entry-walk';
import { EXTERNAL_TAGS } from './external-services';
import type { LayoutGroup, LayoutStructure } from './layout-groups';
import type { Region } from './regions';
import type { ImpactReport } from './report-model';
import type { ImpactPath, PathHop } from './review-units';
import { describeTableTag } from './system-cards';

export const ROUTE_VIA_PREFIX = 'route-via:';
const ROUTE_CARD_WIDTH = 240;

type RouteColumn = 'page' | 'api' | 'backend' | 'store';

interface RouteParts {
  page?: PathHop;
  api: PathHop;
  backend: PathHop[];
  end?: PathHop;
}

interface ColumnCard {
  column: RouteColumn;
  card: CardModel;
}

const COLUMN_LABELS: Record<RouteColumn, string> = { page: '頁面', api: 'API／排程', backend: '後端', store: '資料表與外部服務' };
const COLUMN_REGIONS: Record<RouteColumn, Region> = { page: 'frontend', api: 'backend', backend: 'backend', store: 'database' };
const COLUMN_ORDER: readonly RouteColumn[] = ['page', 'api', 'backend', 'store'];

function isEnd(hop: PathHop | undefined): boolean {
  return hop !== undefined && (hop.target.startsWith('table:') || hop.target.startsWith('external:'));
}

export function splitRoute(path: ImpactPath): RouteParts | undefined {
  const hops = path.hops ?? [];
  const requestIndex = hops.findIndex((hop) => hop.kind === 'requests');
  const apiIndex = Math.max(requestIndex, 0);
  const api = hops[apiIndex];
  const end = isEnd(hops.at(-1)) ? hops.at(-1) : undefined;

  if (api === undefined) {
    return undefined;
  }

  return { page: requestIndex > 0 ? hops[0] : undefined, api, backend: hops.slice(apiIndex + 1, end === undefined ? hops.length : -1), end };
}

function createCard(id: string, fields: Pick<CardModel, 'kind' | 'title' | 'tag' | 'detail' | 'region'> & Partial<CardModel>): CardModel {
  return { id, members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, width: ROUTE_CARD_WIDTH, height: measureCardHeight(0), ...fields };
}

function buildEndCard(hop: PathHop, report: ImpactReport): CardModel {
  if (hop.target.startsWith('table:')) {
    return createCard(`route-end:${hop.target}`, { kind: 'table', title: hop.name, tag: describeTableTag(report, hop.name), detail: hop.kind === 'writes' ? '寫入' : '讀取', region: 'database', mapTarget: hop.target });
  }

  const call = (report.external_calls ?? []).find((candidate) => `external:${candidate.service}` === hop.target);

  return createCard(`route-end:${hop.target}`, { kind: 'external', title: hop.name, tag: EXTERNAL_TAGS[call?.kind ?? 'http'], detail: '', region: call?.kind === 'search' ? 'database' : 'external', mapTarget: hop.target });
}

function buildBackendCards(parts: RouteParts, expandedVias: ReadonlySet<string>): ColumnCard[] {
  const viaId = `${ROUTE_VIA_PREFIX}${formatHopKey(parts.api)}>${parts.end?.target ?? 'end'}`;

  if (parts.backend.length === 0) {
    return [];
  }

  if (!expandedVias.has(viaId)) {
    const names = parts.backend.map((hop) => hop.name);

    return [{ column: 'backend', card: createCard(viaId, { kind: 'module', title: `經過 ${names.length} 個類別`, titleHint: names.join(' → '), tag: '點了展開', detail: names.at(-1) ?? '', region: 'backend', expandable: true, mapTarget: parts.backend[0]?.target }) }];
  }

  return parts.backend.map((hop) => ({ column: 'backend', card: createCard(`route-hop:${formatHopKey(hop)}`, { kind: 'class', title: hop.name, tag: '後端', detail: hop.target.split('.').at(-1) ?? hop.target, region: 'backend', mapTarget: hop.target }) }));
}

function listRouteCards(path: ImpactPath, report: ImpactReport, expandedVias: ReadonlySet<string>): ColumnCard[] {
  const parts = splitRoute(path);

  if (parts === undefined) {
    return [];
  }

  const page: ColumnCard[] = parts.page ? [{ column: 'page', card: createCard(`route-page:${parts.page.name}`, { kind: 'page', title: parts.page.name, tag: '頁面', detail: '', region: 'frontend', mapTarget: parts.page.target }) }] : [];
  const api: ColumnCard = { column: 'api', card: createCard(`route-api:${formatHopKey(parts.api)}`, { kind: 'class', title: parts.api.name, tag: parts.page ? 'API' : '入口', detail: '', region: 'backend', mapTarget: parts.api.target }) };
  const end: ColumnCard[] = parts.end ? [{ column: 'store', card: buildEndCard(parts.end, report) }] : [];

  return [...page, api, ...buildBackendCards(parts, expandedVias), ...end];
}

function linkChain(chain: readonly ColumnCard[]): EdgeModel[] {
  return chain.slice(1).map((current, index) => {
    const source = chain[index]?.card.id ?? '';

    return { id: `${source}>${current.card.id}`, source, target: current.card.id, sourceHandle: 'out', targetHandle: 'in', kind: 'calls', focused: false, dimmed: false, indirect: false, affected: true };
  });
}

export function buildRouteColumns(paths: readonly ImpactPath[], report: ImpactReport, expandedVias: ReadonlySet<string>): LayoutStructure {
  const chains = paths.map((path) => listRouteCards(path, report, expandedVias));
  const placed = new Map(chains.flat().map((entry) => [entry.card.id, entry]));
  const edges = [...new Map(chains.flatMap(linkChain).map((edge) => [edge.id, edge])).values()];
  const groups: LayoutGroup[] = COLUMN_ORDER.map((column) => ({
    id: `group:route-${column}`, region: COLUMN_REGIONS[column], label: COLUMN_LABELS[column], level: 0,
    children: [...placed.values()].filter((entry) => entry.column === column).map((entry) => entry.card.id),
  })).filter((group) => group.children.length > 0);

  return { groups, cards: [...placed.values()].map((entry) => entry.card), edges };
}
