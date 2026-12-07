import { measureCardHeight, type CardModel } from './card-model';

export interface FoldRun {
  key: string;
  members: string[];
}

const MIN_FOLDED = 2;
const FOLDABLE_KINDS: ReadonlySet<CardModel['kind']> = new Set(['class', 'interface', 'file']);

function mapNeighbors(chains: readonly (readonly string[])[]): { incoming: Map<string, Set<string>>; outgoing: Map<string, Set<string>> } {
  const incoming = new Map<string, Set<string>>();
  const outgoing = new Map<string, Set<string>>();
  const addNeighbor = (target: Map<string, Set<string>>, key: string, neighbor: string) => target.set(key, new Set([...(target.get(key) ?? []), neighbor]));

  chains.forEach((chain) => chain.slice(1).forEach((key, index) => {
    const previous = chain[index] ?? key;

    if (previous !== key) {
      addNeighbor(outgoing, previous, key);
      addNeighbor(incoming, key, previous);
    }
  }));

  return { incoming, outgoing };
}

function splitRuns(chain: readonly string[], isPassing: (key: string) => boolean, readGroup: (key: string) => string): string[][] {
  const runs: string[][] = [[]];

  chain.forEach((key) => {
    const current = runs.at(-1) ?? [];
    const last = current.at(-1);

    if (!isPassing(key)) {
      runs.push([]);
    } else if (last !== undefined && readGroup(last) !== readGroup(key)) {
      runs.push([key]);
    } else {
      current.push(key);
    }
  });

  return runs.filter((run) => run.length >= MIN_FOLDED);
}

export function findFoldRuns(chains: readonly (readonly string[])[], isQuiet: (key: string) => boolean, unitKey: string, readGroup: (key: string) => string = () => ''): FoldRun[] {
  const { incoming, outgoing } = mapNeighbors(chains);
  const isPassing = (key: string) => isQuiet(key) && incoming.get(key)?.size === 1 && outgoing.get(key)?.size === 1;
  const claimed = new Set<string>();
  const candidates = chains.flatMap((chain) => splitRuns(chain, isPassing, readGroup)).sort((left, right) => right.length - left.length);
  const runs = candidates.filter((members) => {
    const isFree = members.every((member) => !claimed.has(member));

    members.forEach((member) => isFree && claimed.add(member));

    return isFree;
  });

  return runs.map((members) => ({ key: `fold:${unitKey}|${members[0] ?? ''}`, members }));
}

export function isFoldable(card: CardModel | undefined): boolean {
  return card !== undefined && FOLDABLE_KINDS.has(card.kind) && !card.changed && (card.region === 'frontend' || card.region === 'backend')
    && card.members.every((row) => row.note === '');
}

export function buildFoldCard(run: FoldRun, cards: ReadonlyMap<string, CardModel>): CardModel {
  const names = run.members.map((key) => cards.get(key)?.title ?? key);
  const first = cards.get(run.members[0] ?? '');

  return {
    id: run.key, kind: 'fold', title: `中間經過 ${names.length} 個類別`, titleHint: names.join(' → '), tag: '收起的呼叫', detail: '沒有改動，也沒有分岔',
    region: first?.region ?? 'backend', members: [], footer: names, changed: false, dimmed: first?.dimmed ?? false, dashed: false,
    expandable: true, expanded: false, moreLabel: '展開 ▸', x: 0, y: 0, height: measureCardHeight(1, names.length),
  };
}

export interface FoldedCards {
  cards: Map<string, CardModel>;
  resolve: (key: string) => string;
}

export function mergeQuietCards(cards: ReadonlyMap<string, CardModel>, chains: readonly (readonly string[])[], expanded: ReadonlySet<string>, unitKey: string): FoldedCards {
  const runs = findFoldRuns(chains, (key) => isFoldable(cards.get(key)), unitKey, (key) => cards.get(key)?.region ?? '');
  const folded = runs.filter((run) => !expanded.has(run.key));
  const aliases = new Map(folded.flatMap((run) => run.members.map((member) => [member, run.key] as const)));
  const openers = new Map(runs.filter((run) => expanded.has(run.key)).map((run) => [run.members[0] ?? '', run] as const));
  const kept = [...cards.values()].filter((card) => !aliases.has(card.id)).map((card) => {
    const run = openers.get(card.id);

    return run ? { ...card, foldKey: run.key, foldLabel: `收起中間 ${run.members.length} 個` } : card;
  });

  return {
    cards: new Map([...kept, ...folded.map((run) => buildFoldCard(run, cards))].map((card) => [card.id, card])),
    resolve: (key) => aliases.get(key) ?? key,
  };
}
