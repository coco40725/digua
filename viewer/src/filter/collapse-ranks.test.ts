import { describe, expect, it } from 'vitest';
import { settleRanks, sortRanked, type RankRequest } from './collapse-ranks';

function requestRanks(links: readonly (readonly [string, string])[], starts: readonly string[], blocked: readonly string[] = []): RankRequest {
  const cards = [...new Set(links.flat())];
  const listLinked = (side: 0 | 1, card: string) => links.filter((link) => link[side] === card).map((link) => link[side === 0 ? 1 : 0]);

  return {
    starts, candidates: cards,
    feedersByCard: new Map(cards.map((card) => [card, listLinked(1, card)])),
    nextByCard: new Map(cards.map((card) => [card, listLinked(0, card)])),
    passes: (card) => !blocked.includes(card),
  };
}

describe('照預先排好的上下層，算出每張卡是被誰帶出來的', () => {
  it('離起點近的先排；同一層裡，前面那張卡帶出來的排前面', () => {
    const ranks = settleRanks(requestRanks([['A', 'C'], ['B', 'D'], ['C', 'E'], ['D', 'E'], ['B', 'C']], ['A', 'B']));

    expect(sortRanked(ranks)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(ranks.get('C')?.from).toBe('A');
    expect(ranks.get('E')?.from).toBe('C');
  });

  it('上層卡在清單裡排得比較後面，照樣挑排名前面的那張當帶出來的卡', () => {
    const ranks = settleRanks(requestRanks([['B', 'X'], ['A', 'X']], ['A', 'B']));

    expect(ranks.get('X')?.from).toBe('A');
  });

  it('同一張卡底下排在前面的子卡先排', () => {
    const ranks = settleRanks(requestRanks([['A', 'Second'], ['A', 'First']], ['A']));

    expect(sortRanked(ranks)).toEqual(['A', 'Second', 'First']);
  });

  it('擋住的卡不往下帶；繞成圈也算得完', () => {
    const ranks = settleRanks(requestRanks([['A', 'B'], ['B', 'C'], ['C', 'B'], ['C', 'D']], ['A'], ['C']));

    expect(sortRanked(ranks)).toEqual(['A', 'B', 'C']);
  });

  it('評估順序倒過來，結果一樣', () => {
    const request = requestRanks([['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'C'], ['C', 'E']], ['A']);
    const reversed = settleRanks({ ...request, candidates: [...request.candidates].reverse() });

    expect(sortRanked(reversed)).toEqual(sortRanked(settleRanks(request)));
    expect(reversed.get('C')?.from).toBe('B');
  });
});
