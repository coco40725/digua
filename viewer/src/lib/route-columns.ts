import { translate, translatePlural } from './i18n/translate';
import { measureCardHeight, type CardModel, type EdgeModel } from './card-model';
import { measureCardWidth } from './card-width';
import { formatTypeName } from './type-names';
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

const COLUMN_LABELS: Record<RouteColumn, string> = {
  page: translate('canvas.route.columnPage'),
  api: translate('canvas.route.columnApi'),
  backend: translate('canvas.route.columnBackend'),
  store: translate('canvas.route.columnStore'),
};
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
  const card: CardModel = { id, members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, width: ROUTE_CARD_WIDTH, height: measureCardHeight(0), ...fields };

  return { ...card, width: measureCardWidth(card, ROUTE_CARD_WIDTH) };
}

function buildEndCard(hop: PathHop, report: ImpactReport): CardModel {
  if (hop.target.startsWith('table:')) {
    return createCard(`route-end:${hop.target}`, { kind: 'table', title: hop.name, tag: describeTableTag(report, hop.name), detail: translate(hop.kind === 'writes' ? 'common.edge.writes' : 'common.edge.reads'), region: 'database', mapTarget: hop.target });
  }

  const call = (report.external_calls ?? []).find((candidate) => `external:${candidate.service}` === hop.target);

  return createCard(`route-end:${hop.target}`, { kind: 'external', title: hop.name, tag: EXTERNAL_TAGS[call?.kind ?? 'http'], detail: '', region: call?.kind === 'search' ? 'database' : 'external', mapTarget: hop.target });
}

const describeClass = (hop: PathHop) => formatTypeName(hop.target.split('.').at(-1) ?? hop.target);

export function groupSameMemberHops(hops: readonly PathHop[]): PathHop[][] {
  return hops.reduce<PathHop[][]>((runs, hop) => {
    const lastRun = runs.at(-1);
    const previous = lastRun?.at(-1);

    if (lastRun && previous && hop.member !== undefined && previous.member === hop.member) {
      lastRun.push(hop);
    } else {
      runs.push([hop]);
    }

    return runs;
  }, []);
}

const DISPATCH_VERBS: Partial<Record<string, string>> = { implements: translate('canvas.dispatch.implements'), overrides: translate('canvas.dispatch.overrides') };

export function describeRunningClass(run: readonly PathHop[]): string {
  const last = run.at(-1) as PathHop;
  const parent = run.at(-2);

  if (parent === undefined) {
    return describeClass(last);
  }

  const verb = DISPATCH_VERBS[last.kind] ?? translate('canvas.dispatch.through');
  const further = run.slice(0, -2).map(describeClass);
  const furtherText = further.length > 0 ? translate('canvas.route.furtherThrough', { names: further.join(translate('canvas.listSeparator')) }) : '';

  return translate('canvas.route.runningClass', { name: describeClass(last), verb, parent: describeClass(parent), further: furtherText });
}

function buildRunCard(run: readonly PathHop[]): ColumnCard {
  const first = run[0] as PathHop;
  const last = run.at(-1) as PathHop;
  const classChain = run.map(describeClass).join(' → ');
  const runningClass = describeRunningClass(run);

  return { column: 'backend', card: createCard(`route-hop:${formatHopKey(first)}`, { kind: 'class', title: first.member ?? first.name, titleHint: `${classChain}.${first.member ?? first.name}`, tag: translate('canvas.tag.backend'), detail: runningClass, region: 'backend', kindIcon: first.member === undefined ? undefined : 'method', detailKind: 'class', mapTarget: last.target, mapMember: last.member }) };
}

function buildBackendCards(parts: RouteParts, expandedVias: ReadonlySet<string>): ColumnCard[] {
  const viaId = `${ROUTE_VIA_PREFIX}${formatHopKey(parts.api)}>${parts.end?.target ?? 'end'}`;
  const runs = groupSameMemberHops(parts.backend);

  if (runs.length === 0) {
    return [];
  }

  if (!expandedVias.has(viaId)) {
    const names = runs.map((run) => run[0]?.member ?? run[0]?.name ?? '');

    return [{ column: 'backend', card: createCard(viaId, { kind: 'module', title: translatePlural('canvas.route.viaTitle', names.length), titleHint: names.join(' → '), tag: translate('canvas.route.viaTag'), detail: names.at(-1) ?? '', region: 'backend', expandable: true, kindIcon: null, mapTarget: parts.backend[0]?.target }) }];
  }

  return runs.map(buildRunCard);
}

function listRouteCards(path: ImpactPath, report: ImpactReport, expandedVias: ReadonlySet<string>): ColumnCard[] {
  const parts = splitRoute(path);

  if (parts === undefined) {
    return [];
  }

  const page: ColumnCard[] = parts.page ? [{ column: 'page', card: createCard(`route-page:${parts.page.name}`, { kind: 'page', title: parts.page.name, tag: translate('canvas.tag.page'), detail: '', region: 'frontend', mapTarget: parts.page.target }) }] : [];
  const api: ColumnCard = { column: 'api', card: createCard(`route-api:${formatHopKey(parts.api)}`, { kind: 'class', title: parts.api.name, tag: parts.page ? 'API' : translate('canvas.tag.entry'), detail: '', region: 'backend', kindIcon: null, mapTarget: parts.api.target, mapMember: parts.api.member }) };
  const end: ColumnCard[] = parts.end ? [{ column: 'store', card: buildEndCard(parts.end, report) }] : [];

  return [...page, api, ...buildBackendCards(parts, expandedVias), ...end];
}

function linkChain(chain: readonly ColumnCard[]): EdgeModel[] {
  return chain.slice(1).map((current, index) => {
    const source = chain[index]?.card.id ?? '';

    return { id: `${source}>${current.card.id}`, source, target: current.card.id, sourceHandle: 'out', targetHandle: 'in', kind: 'calls', focused: true, dimmed: false, indirect: false, affected: true };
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

export function findRouteDetailTarget(card: Pick<CardModel, 'mapTarget' | 'mapMember'>): string | undefined {
  if (card.mapTarget === undefined) {
    return undefined;
  }

  return card.mapMember !== undefined && card.mapTarget.startsWith('class:') ? `${card.mapTarget.slice('class:'.length)}#${card.mapMember}` : card.mapTarget;
}
