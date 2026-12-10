import { translate, translatePlural } from '../i18n/translate';
import { ROW_HEIGHT, type CardModel, type DepthToggle } from '../view-data/card-model';
import { mapRevealedCards, type CardPin } from './card-reveals';
import type { CollapseLinks } from '../view-data/collapse-links';
import { settleRanks, sortRanked, type RankRequest } from './collapse-ranks';
import type { Region } from '../view-data/regions';

export type DepthRegion = 'frontend' | 'backend';
export type RegionDepths = Readonly<Record<DepthRegion, number>>;
export type { CardPin } from './card-reveals';

export const DEFAULT_REGION_DEPTHS: RegionDepths = { frontend: 1, backend: 1 };

export interface DepthRequest {
  cards: ReadonlyMap<string, CardModel>;
  links: CollapseLinks;
  cardDepths: ReadonlyMap<string, number>;
  anchors: ReadonlySet<string>;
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

interface DepthLevels {
  links: CollapseLinks;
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

function listChildren(key: string, levels: DepthLevels): readonly string[] {
  return levels.links.childrenByCard.get(key) ?? [];
}

function isOpen(key: string, request: DepthRequest, levels: DepthLevels): boolean {
  const region = readRegion(request.cards, key);
  const depth = levels.depths.get(key);
  const children = listChildren(key, levels);

  if (region === undefined || depth === undefined) {
    return request.changesOnly !== true;
  }

  const isPassThrough = children.length === 1 && request.cards.get(key)?.changed === false;
  const override = request.overrides.get(formatDepthKey(region, request.unitKey, key));

  if (request.changesOnly === true) {
    return override ?? false;
  }

  return override ?? (depth < request.depths[region] || isPassThrough);
}

function listChangedCards(request: DepthRequest): string[] {
  return [...request.cards.values()].filter((card) => card.changed && isCounted(request.cards, card.id)).map((card) => card.id);
}

function findSkippedRun(start: string, visible: ReadonlySet<string>, levels: DepthLevels): SkippedRun | undefined {
  const ranks = settleRanks({
    starts: levels.links.parentsByCard.get(start) ?? [], candidates: [...levels.links.order].reverse(),
    feedersByCard: levels.links.childrenByCard, nextByCard: levels.links.parentsByCard, passes: (card) => !visible.has(card),
  });
  const owner = sortRanked(ranks).find((card) => visible.has(card));
  const ownerDistance = owner === undefined ? 0 : (ranks.get(owner)?.rank.length ?? 0);

  return owner === undefined ? undefined : { owner, count: [...ranks.values()].filter((ranked) => ranked.rank.length < ownerDistance).length };
}

function mapSkippedRuns(found: VisibleCards, request: DepthRequest, levels: DepthLevels): Map<string, SkippedRun> {
  const skipped = new Map<string, SkippedRun>();

  for (const key of listChangedCards(request).filter((changed) => !found.owners.has(changed) && levels.depths.get(changed) !== 0)) {
    const run = findSkippedRun(key, found.visible, levels);

    if (run !== undefined) {
      skipped.set(key, run);
      found.owners.set(key, run.owner);
    }
  }

  return skipped;
}

function listBaseCards(request: DepthRequest, levels: DepthLevels): string[] {
  if (request.changesOnly === true) {
    return [...request.cards.keys()].filter((key) => request.anchors.has(key));
  }

  return [...request.cards.keys()].filter((key) => !isCounted(request.cards, key) || levels.depths.get(key) === 0);
}

function listStartCards(request: DepthRequest, levels: DepthLevels, revealed: ReadonlyMap<string, string>): string[] {
  return [...new Set([...listBaseCards(request, levels), ...listChangedCards(request), ...revealed.keys()])];
}

function mapRevealedOwners(request: DepthRequest, levels: DepthLevels, revealed: ReadonlyMap<string, string>): Map<string, string> {
  const anchored = new Set([...listBaseCards(request, levels), ...listChangedCards(request)]);

  return new Map([...revealed].filter(([key, owner]) => !anchored.has(key) && readRegion(request.cards, key) === readRegion(request.cards, owner)));
}

function collectVisible(request: DepthRequest, levels: DepthLevels, revealed: ReadonlyMap<string, string>): VisibleCards {
  const owners = mapRevealedOwners(request, levels, revealed);
  const ranks = settleRanks({
    starts: listStartCards(request, levels, revealed), candidates: levels.links.order,
    feedersByCard: levels.links.parentsByCard, nextByCard: levels.links.childrenByCard, passes: (card) => isOpen(card, request, levels),
  });
  const visibleOrder = sortRanked(ranks);

  visibleOrder.forEach((card) => {
    const owner = ranks.get(card)?.from;

    if (owner !== undefined) {
      owners.set(card, owner);
    }
  });

  return { visible: new Set(visibleOrder), owners };
}

function mapSharedOwners(found: VisibleCards, request: DepthRequest, levels: DepthLevels): Map<string, string[]> {
  const sharedOwners = new Map<string, string[]>();

  found.owners.forEach((owner, child) => {
    const parents = levels.links.parentsByCard.get(child) ?? [];
    const others = parents.filter((parent) => parent !== owner && found.visible.has(parent) && isOpen(parent, request, levels));

    if (others.length > 0) {
      sharedOwners.set(child, others);
    }
  });

  return sharedOwners;
}

function collectHiddenBelow(holder: string, visible: ReadonlySet<string>, levels: DepthLevels): string[] {
  const isHidden = (card: string) => !visible.has(card);
  const request: RankRequest = {
    starts: listChildren(holder, levels).filter(isHidden), candidates: levels.links.order.filter(isHidden),
    feedersByCard: levels.links.parentsByCard, nextByCard: levels.links.childrenByCard, passes: isHidden,
  };

  return sortRanked(settleRanks(request));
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
  const depths = new Map([...request.cardDepths].filter(([key]) => isCounted(request.cards, key)));
  const levels: DepthLevels = { links: request.links, depths };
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
    const togglable = hiddenCards.length > 0 || listChildren(card.id, levels).length > 0;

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
