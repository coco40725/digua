export type Rank = readonly number[];

export interface RankedCard {
  rank: Rank;
  from?: string;
}

export interface RankRequest {
  starts: readonly string[];
  candidates: readonly string[];
  feedersByCard: ReadonlyMap<string, readonly string[]>;
  nextByCard: ReadonlyMap<string, readonly string[]>;
  passes: (card: string) => boolean;
}

export function compareRanks(left: Rank, right: Rank): number {
  if (left.length !== right.length) {
    return left.length - right.length;
  }

  const differing = left.findIndex((step, index) => step !== right[index]);

  return differing === -1 ? 0 : (left[differing] ?? 0) - (right[differing] ?? 0);
}

function findBestFeed(card: string, ranks: ReadonlyMap<string, RankedCard>, request: RankRequest): RankedCard | undefined {
  const feeds = (request.feedersByCard.get(card) ?? []).flatMap((feeder) => {
    const fed = ranks.get(feeder);

    return fed === undefined || !request.passes(feeder) ? [] : [{ rank: [...fed.rank, (request.nextByCard.get(feeder) ?? []).indexOf(card)], from: feeder }];
  });

  return feeds.reduce<RankedCard | undefined>((best, feed) => (best === undefined || compareRanks(feed.rank, best.rank) < 0 ? feed : best), undefined);
}

function advanceRank(card: string, ranks: Map<string, RankedCard>, request: RankRequest): boolean {
  const best = findBestFeed(card, ranks, request);
  const known = ranks.get(card);

  if (best === undefined || (known !== undefined && compareRanks(best.rank, known.rank) >= 0)) {
    return false;
  }

  ranks.set(card, best);

  return true;
}

export function settleRanks(request: RankRequest): Map<string, RankedCard> {
  const ranks = new Map<string, RankedCard>(request.starts.map((card, index) => [card, { rank: [index] }]));
  const fixed = new Set(request.starts);
  const ranked = request.candidates.filter((card) => !fixed.has(card));

  for (let pass = 0; pass <= ranked.length; pass += 1) {
    const improved = ranked.filter((card) => advanceRank(card, ranks, request));

    if (improved.length === 0) {
      return ranks;
    }
  }

  return ranks;
}

export function sortRanked(ranks: ReadonlyMap<string, RankedCard>): string[] {
  return [...ranks].sort(([, left], [, right]) => compareRanks(left.rank, right.rank)).map(([card]) => card);
}
