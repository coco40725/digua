import { translate } from '../i18n/translate';
import { measureCardHeight, type CardModel, type EdgeModel } from '../view-data/card-model';
import type { CardNeighbors } from '../view-data/card-neighbors';
import type { LayoutGroup, LayoutStructure } from '../view-data/layout-groups';
import { REGION_LABELS, REGION_ORDER, type Region } from '../view-data/regions';
import { wrapExpansionFrames, type FocusExpansion } from './focus-expansion-frames';
import { listMethodNeighbors } from './method-neighbors';
import { buildNeighborTree, formatNeighborGroupKey, type NeighborGroup } from './neighbor-groups';

const FOCUS_GROUP_PREFIX = 'focus-group:';

export interface FocusCollapseRequest {
  neighborsByCard: ReadonlyMap<string, CardNeighbors>;
  pathsByCard: ReadonlyMap<string, string[]>;
  expandedGroups: ReadonlySet<string>;
  startIds: ReadonlySet<string>;
}

interface CollapseState {
  cardsById: ReadonlyMap<string, CardModel>;
  startCardIds: ReadonlySet<string>;
  expandedGroups: ReadonlySet<string>;
  expandedLeafIds: Set<string>;
  collapsedByCard: Map<string, string>;
  groupCards: Map<string, CardModel>;
  expandedOwnerByCard: Map<string, string>;
  dispatchTargets: ReadonlyMap<string, ReadonlySet<string>>;
  usersByScope: ReadonlyMap<string, ReadonlySet<string>>;
  methodNeighborIds: ReadonlySet<string>;
  expansions: Map<string, FocusExpansion>;
  ownerByGroupCard: Map<string, string>;
}

const EDGE_PRIORITY: Record<string, number> = { writes: 4, calls: 3, requests: 3, external: 2, reads: 1 };
const SIDES = ['up', 'down'] as const;
const DISPATCH_KINDS = new Set(['implements', 'overrides']);

export function findFocusGroupKey(cardId: string): string | undefined {
  return cardId.startsWith(FOCUS_GROUP_PREFIX) ? cardId.slice(FOCUS_GROUP_PREFIX.length) : undefined;
}

function listStartCardIds(cards: readonly CardModel[], startIds: ReadonlySet<string>): Set<string> {
  return new Set(cards.filter((card) => startIds.has(card.id) || card.members.some((row) => startIds.has(row.id))).map((card) => card.id));
}

function classifyGroupKind(region: Region, depth: number): 'database' | 'project' | 'module' {
  if (region === 'database') {
    return 'database';
  }

  return depth === 0 ? 'project' : 'module';
}

function findGroupTagKey(region: Region, depth: number): 'canvas.tag.database' | 'canvas.tag.project' | 'canvas.tag.folder' {
  if (region === 'database') {
    return 'canvas.tag.database';
  }

  return depth === 0 ? 'canvas.tag.project' : 'canvas.tag.folder';
}

interface DirectionCounts {
  count: number;
  implemented: number;
  mutual: number;
}

function describeDownstream({ count, implemented, mutual }: DirectionCounts): string {
  if (implemented === count && mutual === 0) {
    return translate('canvas.focus.groupImplementers');
  }

  const implementedPart = implemented === 0 ? '' : translate('canvas.focus.groupImplementedPart', { implemented });
  const mutualPart = mutual === 0 ? '' : translate('canvas.focus.groupMutualPart', { mutual });

  return `${translate('canvas.focus.groupUses')}${implementedPart}${mutualPart}`;
}

function describeGroupDirection(side: string, scopeKey: string, members: readonly CardModel[], state: CollapseState): string {
  const count = members.length;

  if (side === 'up') {
    return translate('canvas.focus.groupUsers');
  }

  const dispatched = state.dispatchTargets.get(scopeKey) ?? new Set<string>();
  const users = state.usersByScope.get(scopeKey) ?? new Set<string>();

  return describeDownstream({
    count,
    implemented: members.filter((card) => dispatched.has(card.id)).length,
    mutual: members.filter((card) => users.has(card.id)).length,
  });
}

interface CollapsedCardRequest {
  group: NeighborGroup;
  groupKey: string;
  depth: number;
  members: readonly CardModel[];
  detail: string;
}

function buildCollapsedCard({ group, groupKey, depth, members, detail }: CollapsedCardRequest): CardModel {
  const first = members[0];
  const region: Region = first?.region ?? 'backend';
  const kind = classifyGroupKind(region, depth);
  const tagKey = findGroupTagKey(region, depth);
  const count = members.length;

  return {
    id: `${FOCUS_GROUP_PREFIX}${groupKey}`,
    kind,
    title: group.name,
    tag: translate(tagKey),
    detail,
    region,
    members: [],
    footer: [],
    changed: false,
    dimmed: false,
    dashed: true,
    expandable: false,
    expanded: false,
    depthToggle: {
      key: groupKey,
      open: true,
      label: translate('canvas.focus.expandGroup', { count }),
      hint: group.name,
      changed: false,
      openKeys: [groupKey],
    },
    x: 0,
    y: 0,
    height: measureCardHeight(1),
  };
}

interface SideContext {
  scopeKey: string;
  side: string;
  state: CollapseState;
  parentKey?: string;
}

function recordExpansion(group: NeighborGroup, groupKey: string, members: readonly CardModel[], context: SideContext): string {
  const { scopeKey, side, state } = context;
  const detail = describeGroupDirection(side, scopeKey, members, state);

  state.expansions.set(groupKey, { name: group.name, detail });

  return detail;
}

function placeGroupCard(groupCard: CardModel, members: readonly CardModel[], context: SideContext): void {
  const { state, parentKey } = context;

  state.groupCards.set(groupCard.id, groupCard);
  members.forEach((card) => state.collapsedByCard.set(card.id, groupCard.id));

  if (parentKey !== undefined) {
    state.ownerByGroupCard.set(groupCard.id, parentKey);
  }
}

function collectCollapsedGroup(group: NeighborGroup, depth: number, context: SideContext): void {
  const { scopeKey, side, state } = context;
  const groupKey = formatNeighborGroupKey(scopeKey, side, group.key);
  const members = group.cardIds.map((id) => state.cardsById.get(id)).filter((card): card is CardModel => card !== undefined);
  const hasStart = members.some((card) => state.startCardIds.has(card.id) || state.expandedLeafIds.has(card.id));

  if (members.length === 0) {
    return;
  }

  const collapsible = members.filter((card) => !state.methodNeighborIds.has(card.id));
  const isCollapsed = !state.expandedGroups.has(groupKey) && !hasStart && collapsible.length >= 2;
  const detail = recordExpansion(group, groupKey, isCollapsed ? collapsible : members, context);

  if (isCollapsed) {
    placeGroupCard(buildCollapsedCard({ group, groupKey, depth, members: collapsible, detail }), collapsible, context);

    return;
  }

  group.cards.forEach((entry) => {
    state.expandedLeafIds.add(entry.card.id);
    state.expandedOwnerByCard.set(entry.card.id, groupKey);
  });
  group.groups.forEach((child) => collectCollapsedGroup(child, depth + 1, { ...context, parentKey: groupKey }));
}

function collectExpandedLeaves(group: NeighborGroup, context: SideContext): void {
  const { scopeKey, side, state } = context;
  const groupKey = formatNeighborGroupKey(scopeKey, side, group.key);

  if (!state.expandedGroups.has(groupKey)) {
    return;
  }

  group.cards.forEach((entry) => state.expandedLeafIds.add(entry.card.id));
  group.groups.forEach((child) => collectExpandedLeaves(child, context));
}

function measureEdgePriority(kind: string): number {
  return EDGE_PRIORITY[kind] ?? 0;
}

function rewriteEdges(edges: readonly EdgeModel[], collapsedByCard: ReadonlyMap<string, string>): EdgeModel[] {
  const merged = new Map<string, EdgeModel>();

  for (const edge of edges) {
    const source = collapsedByCard.get(edge.source) ?? edge.source;
    const target = collapsedByCard.get(edge.target) ?? edge.target;

    if (source === target) {
      continue;
    }

    const sourceHandle = collapsedByCard.has(edge.source) ? 'out' : edge.sourceHandle;
    const targetHandle = collapsedByCard.has(edge.target) ? 'in' : edge.targetHandle;
    const key = `${source}|${sourceHandle}>${target}|${targetHandle}`;
    const existing = merged.get(key);

    if (existing === undefined || measureEdgePriority(edge.kind) > measureEdgePriority(existing.kind)) {
      merged.set(key, { ...edge, id: `${key}|${edge.kind}`, source, target, sourceHandle, targetHandle });
    }
  }

  return [...merged.values()];
}

function filterLayoutGroup(group: LayoutGroup, keptLeafIds: ReadonlySet<string>, expandedOwnerByCard: ReadonlyMap<string, string>): LayoutGroup | undefined {
  const children = group.children.flatMap((child): (LayoutGroup | string)[] => {
    if (typeof child === 'string') {
      return keptLeafIds.has(child) ? [child] : [];
    }

    const filtered = filterLayoutGroup(child, keptLeafIds, expandedOwnerByCard);

    return filtered === undefined ? [] : [filtered];
  });

  if (children.length === 0) {
    return undefined;
  }

  const leafIds = children.filter((child): child is string => typeof child === 'string');
  const owners = new Set(leafIds.map((id) => expandedOwnerByCard.get(id)).filter((owner): owner is string => owner !== undefined));
  const sharedOwner = group.level > 0 && owners.size === 1 && leafIds.length === children.length ? [...owners][0] : undefined;

  return sharedOwner === undefined ? { ...group, children } : { ...group, depthKey: sharedOwner, anchorId: leafIds[0], children };
}

function buildCollapsedGroups(groups: readonly LayoutGroup[], keptLeafIds: ReadonlySet<string>, state: CollapseState): LayoutGroup[] {
  const byRegion = new Map<Region, LayoutGroup>();

  for (const group of groups) {
    const filtered = filterLayoutGroup(group, keptLeafIds, state.expandedOwnerByCard);

    if (filtered !== undefined) {
      byRegion.set(filtered.region, filtered);
    }
  }

  for (const card of state.groupCards.values()) {
    const regionGroup = byRegion.get(card.region) ?? { id: `group:${card.region}`, region: card.region, label: REGION_LABELS[card.region], level: 0, children: [] };

    regionGroup.children.push(card.id);
    byRegion.set(card.region, regionGroup);
  }

  return REGION_ORDER.flatMap((region) => {
    const regionGroup = byRegion.get(region);

    return regionGroup === undefined ? [] : [wrapExpansionFrames(regionGroup, state)];
  });
}

function mapDispatchTargets(edges: readonly EdgeModel[]): Map<string, Set<string>> {
  const targets = new Map<string, Set<string>>();

  edges.filter((edge) => DISPATCH_KINDS.has(edge.kind)).forEach((edge) => targets.set(edge.source, new Set([...(targets.get(edge.source) ?? []), edge.target])));

  return targets;
}

function mapUsersByScope(startCardIds: ReadonlySet<string>, request: FocusCollapseRequest): Map<string, Set<string>> {
  return new Map([...startCardIds].map((scopeKey) => [scopeKey, new Set((request.neighborsByCard.get(scopeKey)?.up ?? []).map((neighbor) => neighbor.id))]));
}

function listSideTrees(startCardIds: ReadonlySet<string>, request: FocusCollapseRequest, cardsById: ReadonlyMap<string, CardModel>) {
  return [...startCardIds].flatMap((scopeKey) => SIDES.map((side) => {
    const downstream = new Set((request.neighborsByCard.get(scopeKey)?.down ?? []).map((neighbor) => neighbor.id));
    const visible = (request.neighborsByCard.get(scopeKey)?.[side] ?? []).filter((neighbor) => cardsById.has(neighbor.id) && (side === 'down' || !downstream.has(neighbor.id)));

    return { scopeKey, side, tree: buildNeighborTree(visible, request.pathsByCard) };
  }));
}

export function collapseFocusStructure(structure: LayoutStructure, request: FocusCollapseRequest): LayoutStructure {
  const cardsById = new Map(structure.cards.map((card) => [card.id, card]));
  const startCardIds = listStartCardIds(structure.cards, request.startIds);
  const state: CollapseState = {
    cardsById, startCardIds, expandedGroups: request.expandedGroups, expandedLeafIds: new Set(startCardIds),
    collapsedByCard: new Map(), groupCards: new Map(), expandedOwnerByCard: new Map(),
    dispatchTargets: mapDispatchTargets(structure.edges), usersByScope: mapUsersByScope(startCardIds, request), methodNeighborIds: listMethodNeighbors(structure.edges, request.startIds), expansions: new Map(), ownerByGroupCard: new Map(),
  };
  const sideTrees = listSideTrees(startCardIds, request, cardsById);

  for (const { scopeKey, side, tree } of sideTrees) {
    tree.cards.forEach((entry) => state.expandedLeafIds.add(entry.card.id));
    tree.groups.forEach((group) => collectExpandedLeaves(group, { scopeKey, side, state }));
  }

  for (const { scopeKey, side, tree } of sideTrees) {
    tree.groups.forEach((group) => collectCollapsedGroup(group, 0, { scopeKey, side, state }));
  }

  if (state.groupCards.size === 0 && state.expansions.size === 0) {
    return structure;
  }

  const keptLeaves = structure.cards.filter((card) => !state.collapsedByCard.has(card.id));
  const addedGroupCards = [...state.groupCards.values()];

  return {
    groups: buildCollapsedGroups(structure.groups, new Set(keptLeaves.map((card) => card.id)), state),
    cards: [...keptLeaves, ...addedGroupCards],
    edges: rewriteEdges(structure.edges, state.collapsedByCard),
  };
}
