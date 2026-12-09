import { translate, translatePlural } from './i18n/translate';
import { ROW_HEIGHT, type CardModel, type DepthToggle } from './card-model';
import { mapRevealedCards, walkLinked, type CardEdge, type CardPin } from './card-reveals';
import type { Region } from './regions';

export type DepthRegion = 'frontend' | 'backend';
export type RegionDepths = Readonly<Record<DepthRegion, number>>;
export type { CardEdge, CardPin } from './card-reveals';

export const DEFAULT_REGION_DEPTHS: RegionDepths = { frontend: 1, backend: 1 };

export interface DepthRequest {
  cards: ReadonlyMap<string, CardModel>;
  cardEdges: readonly CardEdge[];
  depths: RegionDepths;
  overrides: ReadonlyMap<string, boolean>;
  unitKey: string;
  changesOnly?: boolean;
  pins?: readonly CardPin[];
}

export interface DepthView {
  cards: Map<string, CardModel>;
  resolve: (key: string) => string[];
  isHidden: (key: string) => boolean;
  owners: ReadonlyMap<string, string>;
  sharedOwners: ReadonlyMap<string, string[]>;
  depths: ReadonlyMap<string, number>;
  skipped: ReadonlyMap<string, SkippedRun>;
  hiddenCount: number;
}

export interface SkippedRun {
  owner: string;
  count: number;
}

interface VisibleCards {
  visible: Set<string>;
  owners: Map<string, string>;
}

interface RegionLinks {
  childrenByCard: Map<string, Set<string>>;
  parentsByCard: Map<string, Set<string>>;
}

interface DepthLevels extends RegionLinks {
  depths: Map<string, number>;
}

const HIDDEN_LABELS = {
  frontend: { plain: 'canvas.depth.hiddenFiles', changed: 'canvas.depth.hiddenFilesChanged', skipped: 'canvas.depth.skippedFiles' },
  backend: { plain: 'canvas.depth.hiddenClasses', changed: 'canvas.depth.hiddenClassesChanged', skipped: 'canvas.depth.skippedClasses' },
} as const;

export function isDepthRegion(region: Region | undefined): region is DepthRegion {
  return region === 'frontend' || region === 'backend';
}

export function formatDepthKey(region: DepthRegion, unitKey: string, cardKey: string): string {
  return `depth:${region}:${unitKey}|${cardKey}`;
}

function readRegion(cards: ReadonlyMap<string, CardModel>, key: string): DepthRegion | undefined {
  const region = cards.get(key)?.region;

  return isDepthRegion(region) ? region : undefined;
}

function isCounted(cards: ReadonlyMap<string, CardModel>, key: string): boolean {
  return readRegion(cards, key) !== undefined && cards.get(key)?.kind !== 'page';
}

function addLink(target: Map<string, Set<string>>, key: string, linked: string): void {
  target.set(key, new Set([...(target.get(key) ?? []), linked]));
}

function mapRegionLinks(cards: ReadonlyMap<string, CardModel>, cardEdges: readonly CardEdge[]): RegionLinks {
  const links: RegionLinks = { childrenByCard: new Map(), parentsByCard: new Map() };

  for (const [parent, child] of cardEdges) {
    const region = readRegion(cards, child);

    if (parent !== child && isCounted(cards, child) && region === readRegion(cards, parent)) {
      addLink(links.childrenByCard, parent, child);
      addLink(links.parentsByCard, child, parent);
    }
  }

  return links;
}

function listRoots(cards: ReadonlyMap<string, CardModel>, links: RegionLinks): string[] {
  const hasCountedParent = (key: string) => [...(links.parentsByCard.get(key) ?? [])].some((parent) => isCounted(cards, parent));

  return [...cards.keys()].filter((key) => isCounted(cards, key) && !hasCountedParent(key));
}

function walkDepths(starts: readonly string[], links: RegionLinks, depths: Map<string, number>): void {
  const queue = [...starts];

  starts.forEach((start) => depths.set(start, 0));

  while (queue.length > 0) {
    const current = queue.shift() ?? '';
    const unvisited = [...(links.childrenByCard.get(current) ?? [])].filter((child) => !depths.has(child));

    unvisited.forEach((child) => depths.set(child, (depths.get(current) ?? 0) + 1));
    queue.push(...unvisited);
  }
}

export function measureDepths(cards: ReadonlyMap<string, CardModel>, cardEdges: readonly CardEdge[]): Map<string, number> {
  const links = mapRegionLinks(cards, cardEdges);
  const depths = new Map<string, number>();

  walkDepths(listRoots(cards, links), links, depths);
  walkDepths([...cards.keys()].filter((key) => isCounted(cards, key) && !depths.has(key)), links, depths);

  return depths;
}

function isOpen(key: string, request: DepthRequest, levels: DepthLevels): boolean {
  const region = readRegion(request.cards, key);
  const depth = levels.depths.get(key);
  const children = levels.childrenByCard.get(key);

  if (region === undefined || depth === undefined) {
    return request.changesOnly !== true;
  }

  const isPassThrough = children?.size === 1 && request.cards.get(key)?.changed === false;
  const override = request.overrides.get(formatDepthKey(region, request.unitKey, key));

  if (request.changesOnly === true) {
    return override ?? false;
  }

  return override ?? (depth < request.depths[region] || isPassThrough);
}

function listChangedCards(request: DepthRequest): string[] {
  return [...request.cards.values()].filter((card) => card.changed && isCounted(request.cards, card.id)).map((card) => card.id);
}

function walkUpToVisible(start: string, visible: ReadonlySet<string>, levels: DepthLevels): SkippedRun | undefined {
  const passed = new Set<string>();
  let frontier = [...(levels.parentsByCard.get(start) ?? [])];

  while (frontier.length > 0) {
    const owner = frontier.find((parent) => visible.has(parent));

    if (owner !== undefined) {
      return { owner, count: passed.size };
    }

    frontier.forEach((parent) => passed.add(parent));
    frontier = frontier.flatMap((parent) => [...(levels.parentsByCard.get(parent) ?? [])]).filter((parent) => !passed.has(parent));
  }

  return undefined;
}

function mapSkippedRuns(found: VisibleCards, request: DepthRequest, levels: DepthLevels): Map<string, SkippedRun> {
  const skipped = new Map<string, SkippedRun>();

  for (const key of listChangedCards(request).filter((changed) => !found.owners.has(changed) && levels.depths.get(changed) !== 0)) {
    const run = walkUpToVisible(key, found.visible, levels);

    if (run !== undefined) {
      skipped.set(key, run);
      found.owners.set(key, run.owner);
    }
  }

  return skipped;
}

function isEntryCard(key: string, request: DepthRequest, levels: DepthLevels): boolean {
  const card = request.cards.get(key);

  return card?.kind === 'page' || (card?.region === 'backend' && levels.depths.get(key) === 0);
}

function isEndCard(key: string, request: DepthRequest): boolean {
  const region = request.cards.get(key)?.region;

  return region === 'database' || region === 'external';
}

function listChangeAnchors(request: DepthRequest, levels: DepthLevels): string[] {
  const changed = listChangedCards(request);
  const upstream = walkLinked(changed, request.cardEdges, 1);
  const downstream = walkLinked(changed, request.cardEdges, 0);

  return [...request.cards.keys()].filter((key) => ((upstream.has(key) || downstream.has(key)) && isEntryCard(key, request, levels)) || (downstream.has(key) && isEndCard(key, request)));
}

function listBaseCards(request: DepthRequest, levels: DepthLevels): string[] {
  if (request.changesOnly === true) {
    return listChangeAnchors(request, levels);
  }

  return [...request.cards.keys()].filter((key) => !isCounted(request.cards, key) || levels.depths.get(key) === 0);
}

function collectVisible(request: DepthRequest, levels: DepthLevels, revealed: ReadonlyMap<string, string>): VisibleCards {
  const visible = new Set(listBaseCards(request, levels));
  const owners = new Map<string, string>();

  listChangedCards(request).forEach((key) => visible.add(key));
  revealed.forEach((owner, key) => {
    if (!visible.has(key) && readRegion(request.cards, key) === readRegion(request.cards, owner)) {
      owners.set(key, owner);
    }

    visible.add(key);
  });

  const queue = [...visible];

  while (queue.length > 0) {
    const current = queue.shift() ?? '';
    const children = isOpen(current, request, levels) ? [...(levels.childrenByCard.get(current) ?? [])] : [];
    const unvisited = children.filter((child) => !visible.has(child));

    unvisited.forEach((child) => {
      visible.add(child);
      owners.set(child, current);
    });
    queue.push(...unvisited);
  }

  return { visible, owners };
}

function mapSharedOwners(found: VisibleCards, request: DepthRequest, levels: DepthLevels): Map<string, string[]> {
  const sharedOwners = new Map<string, string[]>();

  found.owners.forEach((owner, child) => {
    const parents = [...(levels.parentsByCard.get(child) ?? [])];
    const others = parents.filter((parent) => parent !== owner && found.visible.has(parent) && isOpen(parent, request, levels));

    if (others.length > 0) {
      sharedOwners.set(child, others);
    }
  });

  return sharedOwners;
}

function collectHiddenBelow(holder: string, visible: ReadonlySet<string>, levels: DepthLevels): Set<string> {
  const queue = [...(levels.childrenByCard.get(holder) ?? [])].filter((child) => !visible.has(child));
  const reached = new Set(queue);

  while (queue.length > 0) {
    const current = queue.shift() ?? '';
    const unvisited = [...(levels.childrenByCard.get(current) ?? [])].filter((child) => !visible.has(child) && !reached.has(child));

    unvisited.forEach((child) => reached.add(child));
    queue.push(...unvisited);
  }

  return reached;
}

function mapHolders(collapsed: readonly string[], visible: ReadonlySet<string>, levels: DepthLevels): Map<string, Set<string>> {
  const holders = new Map<string, Set<string>>();

  for (const holder of collapsed) {
    collectHiddenBelow(holder, visible, levels).forEach((hidden) => addLink(holders, hidden, holder));
  }

  return holders;
}

function describeHidden(region: DepthRegion, hiddenCards: readonly CardModel[]): Pick<DepthToggle, 'label' | 'hint' | 'changed'> {
  const changedCount = hiddenCards.filter((card) => card.changed).length;
  const labels = HIDDEN_LABELS[region];

  return {
    label: translatePlural(changedCount > 0 ? labels.changed : labels.plain, hiddenCards.length, { changed: changedCount }),
    hint: hiddenCards.map((card) => card.title).join(translate('canvas.listSeparator')),
    changed: changedCount > 0,
  };
}

function addDepthToggle(card: CardModel, request: DepthRequest, hiddenCards: readonly CardModel[], open: boolean): CardModel {
  const region = isDepthRegion(card.region) ? card.region : 'backend';
  const key = formatDepthKey(region, request.unitKey, card.id);

  if (!open) {
    const openKeys = [key, ...hiddenCards.map((hidden) => formatDepthKey(isDepthRegion(hidden.region) ? hidden.region : region, request.unitKey, hidden.id))];

    return hiddenCards.length === 0 ? card : { ...card, depthToggle: { key, open: true, openKeys, ...describeHidden(region, hiddenCards) }, height: card.height + ROW_HEIGHT };
  }

  return { ...card, depthToggle: { key, open: false, label: translate('canvas.card.collapse'), hint: translate('canvas.depth.collapseHint'), changed: false } };
}

function groupHiddenCards(holders: ReadonlyMap<string, ReadonlySet<string>>, cards: ReadonlyMap<string, CardModel>): Map<string, CardModel[]> {
  const hiddenByHolder = new Map<string, CardModel[]>();

  holders.forEach((holderKeys, hidden) => {
    const hiddenCard = cards.get(hidden);

    if (hiddenCard !== undefined) {
      holderKeys.forEach((holder) => hiddenByHolder.set(holder, [...(hiddenByHolder.get(holder) ?? []), hiddenCard]));
    }
  });

  return hiddenByHolder;
}

function addSkippedTag(card: CardModel, request: DepthRequest, run: SkippedRun | undefined): CardModel {
  const ownerRegion = run === undefined ? undefined : readRegion(request.cards, run.owner);

  if (run === undefined || run.count === 0 || ownerRegion === undefined) {
    return card;
  }

  return { ...card, skipped: { label: translatePlural(HIDDEN_LABELS[ownerRegion].skipped, run.count), key: formatDepthKey(ownerRegion, request.unitKey, run.owner), count: run.count } };
}

function countHiddenCards(request: DepthRequest, levels: DepthLevels, visible: ReadonlySet<string>): number {
  if (request.changesOnly !== true) {
    return 0;
  }

  const fullVisible = collectVisible({ ...request, changesOnly: false }, levels, new Map()).visible;

  return [...fullVisible].filter((key) => !visible.has(key)).length;
}

export function applyDepth(request: DepthRequest): DepthView {
  const links = mapRegionLinks(request.cards, request.cardEdges);
  const levels: DepthLevels = { ...links, depths: measureDepths(request.cards, request.cardEdges) };
  const revealed = mapRevealedCards(request);
  const baseCards = new Set(listBaseCards(request, levels));
  const found = collectVisible(request, levels, revealed);
  const { visible, owners } = found;
  const skipped = mapSkippedRuns(found, request, levels);
  const collapsed = [...visible].filter((key) => !isOpen(key, request, levels));
  const holders = mapHolders(collapsed, visible, levels);
  const hiddenByHolder = groupHiddenCards(holders, request.cards);
  const kept = [...request.cards.values()].filter((card) => visible.has(card.id)).map((card) => {
    const hiddenCards = hiddenByHolder.get(card.id) ?? [];
    const togglable = hiddenCards.length > 0 || levels.childrenByCard.has(card.id);

    const toggled = togglable && levels.depths.has(card.id) ? addDepthToggle(card, request, hiddenCards, isOpen(card.id, request, levels)) : card;

    const tagged = addSkippedTag(toggled, request, skipped.get(card.id));

    const isAnchor = baseCards.has(card.id) || card.changed;

    return revealed.has(card.id) && !isAnchor ? { ...tagged, revealed: true } : tagged;
  });

  return {
    cards: new Map(kept.map((card) => [card.id, card])),
    resolve: (key) => (visible.has(key) ? [key] : [...(holders.get(key) ?? [])]),
    isHidden: (key) => !visible.has(key),
    owners,
    sharedOwners: mapSharedOwners(found, request, levels),
    depths: levels.depths,
    skipped,
    hiddenCount: countHiddenCards(request, levels, visible),
  };
}
