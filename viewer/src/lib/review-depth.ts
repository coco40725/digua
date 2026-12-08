import { ROW_HEIGHT, type CardModel, type DepthToggle } from './card-model';
import type { Region } from './regions';

export type DepthRegion = 'frontend' | 'backend';
export type RegionDepths = Readonly<Record<DepthRegion, number>>;

export const DEFAULT_REGION_DEPTHS: RegionDepths = { frontend: 1, backend: 1 };

export interface DepthRequest {
  cards: ReadonlyMap<string, CardModel>;
  pathChains: readonly (readonly string[])[];
  depths: RegionDepths;
  overrides: ReadonlyMap<string, boolean>;
  unitKey: string;
}

export interface DepthView {
  cards: Map<string, CardModel>;
  resolve: (key: string) => string;
  resolveInChain: (chainIndex: number, key: string) => string;
  shownChains: string[][];
  deepest: Record<DepthRegion, number>;
}

interface DepthWalk {
  shown: Set<string>;
  holders: Map<string, string>;
  chainHolders: Map<string, string>[];
}

interface DepthLevels {
  depths: ReadonlyMap<string, number>;
  childrenByCard: ReadonlyMap<string, ReadonlySet<string>>;
  passThroughs: ReadonlySet<string>;
}

const HIDDEN_NOUNS: Record<DepthRegion, string> = { frontend: '檔案', backend: '類別' };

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

export function measureDepths(cards: ReadonlyMap<string, CardModel>, pathChains: readonly (readonly string[])[]): Map<string, number> {
  const depths = new Map<string, number>();

  for (const chain of pathChains) {
    let region: DepthRegion | undefined;
    let level = 0;

    for (const key of chain) {
      const keyRegion = readRegion(cards, key);

      level = keyRegion === region ? level : 0;
      region = keyRegion;

      if (keyRegion !== undefined && cards.get(key)?.kind !== 'page') {
        depths.set(key, Math.min(depths.get(key) ?? level, level));
        level += 1;
      }
    }
  }

  return depths;
}

function mapChildren(cards: ReadonlyMap<string, CardModel>, pathChains: readonly (readonly string[])[], depths: ReadonlyMap<string, number>): Map<string, Set<string>> {
  const childrenByCard = new Map<string, Set<string>>();

  pathChains.forEach((chain) => chain.slice(1).forEach((key, index) => {
    const parent = chain[index] ?? key;
    const region = readRegion(cards, key);

    if (parent !== key && depths.has(parent) && region !== undefined && readRegion(cards, parent) === region) {
      childrenByCard.set(parent, new Set([...(childrenByCard.get(parent) ?? []), key]));
    }
  }));

  return childrenByCard;
}

function measureLevels(request: DepthRequest): DepthLevels {
  const depths = measureDepths(request.cards, request.pathChains);
  const childrenByCard = mapChildren(request.cards, request.pathChains, depths);
  const isPassThrough = (key: string) => childrenByCard.get(key)?.size === 1 && request.cards.get(key)?.changed === false;

  return { depths, childrenByCard, passThroughs: new Set([...childrenByCard.keys()].filter(isPassThrough)) };
}

function isOpen(key: string, request: DepthRequest, levels: DepthLevels): boolean {
  const region = readRegion(request.cards, key);
  const depth = levels.depths.get(key);

  if (region === undefined || depth === undefined) {
    return true;
  }

  return request.overrides.get(formatDepthKey(region, request.unitKey, key)) ?? (depth < request.depths[region] || levels.passThroughs.has(key));
}

function selectShallowHolder(walk: DepthWalk, key: string, holder: string, depths: ReadonlyMap<string, number>): void {
  const current = walk.holders.get(key);

  if (current === undefined || (depths.get(holder) ?? 0) < (depths.get(current) ?? 0)) {
    walk.holders.set(key, holder);
  }
}

function walkChain(chain: readonly string[], request: DepthRequest, levels: DepthLevels, walk: DepthWalk): void {
  const chainHolders = new Map<string, string>();
  let region: DepthRegion | undefined;
  let holder: string | undefined;

  walk.chainHolders.push(chainHolders);

  chain.forEach((key) => {
    const keyRegion = readRegion(request.cards, key);

    holder = keyRegion === region ? holder : undefined;
    region = keyRegion;

    if (holder === undefined) {
      walk.shown.add(key);
      holder = keyRegion !== undefined && !isOpen(key, request, levels) ? key : undefined;
    } else {
      chainHolders.set(key, holder);
      selectShallowHolder(walk, key, holder, levels.depths);
    }
  });
}

function describeHidden(region: DepthRegion, hiddenCards: readonly CardModel[]): Pick<DepthToggle, 'label' | 'hint' | 'changed'> {
  const changedCount = hiddenCards.filter((card) => card.changed).length;
  const noun = HIDDEN_NOUNS[region];
  const changedNote = changedCount > 0 ? `（${changedCount} 個有改動）` : '';

  return {
    label: `▸ 底下還有 ${hiddenCards.length} 個${noun}${changedNote}`,
    hint: hiddenCards.map((card) => card.title).join('、'),
    changed: changedCount > 0,
  };
}

function addDepthToggle(card: CardModel, request: DepthRequest, hiddenCards: readonly CardModel[], open: boolean): CardModel {
  const region = isDepthRegion(card.region) ? card.region : 'backend';
  const key = formatDepthKey(region, request.unitKey, card.id);

  if (!open) {
    return hiddenCards.length === 0 ? card : { ...card, depthToggle: { key, open: true, ...describeHidden(region, hiddenCards) }, height: card.height + ROW_HEIGHT };
  }

  return { ...card, depthToggle: { key, open: false, label: '收起', hint: '把這張卡底下的檔案或類別收回這張卡', changed: false } };
}

function measureDeepest(depths: ReadonlyMap<string, number>, cards: ReadonlyMap<string, CardModel>): Record<DepthRegion, number> {
  const deepest = { frontend: 0, backend: 0 };

  depths.forEach((depth, key) => {
    const region = readRegion(cards, key);

    if (region !== undefined) {
      deepest[region] = Math.max(deepest[region], depth);
    }
  });

  return deepest;
}

function removeRepeats(keys: readonly string[]): string[] {
  return keys.filter((key, index) => index === 0 || keys[index - 1] !== key);
}

function groupByHolder(aliases: ReadonlyMap<string, string>, cards: ReadonlyMap<string, CardModel>): Map<string, CardModel[]> {
  const hiddenByHolder = new Map<string, CardModel[]>();

  aliases.forEach((holder, key) => {
    const hiddenCard = cards.get(key);

    if (hiddenCard !== undefined) {
      hiddenByHolder.set(holder, [...(hiddenByHolder.get(holder) ?? []), hiddenCard]);
    }
  });

  return hiddenByHolder;
}

export function applyDepth(request: DepthRequest): DepthView {
  const levels = measureLevels(request);
  const walk: DepthWalk = { shown: new Set(), holders: new Map(), chainHolders: [] };

  request.pathChains.forEach((chain) => walkChain(chain, request, levels, walk));

  const aliases = new Map([...walk.holders].filter(([key]) => !walk.shown.has(key)));
  const hiddenByHolder = groupByHolder(aliases, request.cards);
  const kept = [...request.cards.values()].filter((card) => !aliases.has(card.id)).map((card) => {
    const hiddenCards = hiddenByHolder.get(card.id) ?? [];
    const togglable = hiddenCards.length > 0 || levels.childrenByCard.has(card.id);

    return togglable && levels.depths.has(card.id) ? addDepthToggle(card, request, hiddenCards, isOpen(card.id, request, levels)) : card;
  });

  const resolveInChain = (chainIndex: number, key: string) => walk.chainHolders[chainIndex]?.get(key) ?? key;

  return {
    cards: new Map(kept.map((card) => [card.id, card])),
    resolve: (key) => aliases.get(key) ?? key,
    resolveInChain,
    shownChains: request.pathChains.map((chain, chainIndex) => removeRepeats(chain.map((key) => resolveInChain(chainIndex, key)))),
    deepest: measureDeepest(levels.depths, request.cards),
  };
}
