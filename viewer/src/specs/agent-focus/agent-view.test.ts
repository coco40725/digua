import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import type { ReviewState } from '../../composables/useReviewState';
import { readAgentView } from '../../composables/useServeBridge';

const createState = (cardIds: readonly string[]) => ({
  mode: ref('architecture'),
  selection: ref({ kind: 'class', id: cardIds[0] }),
  traceStarts: ref(new Map(cardIds.map((cardId) => [cardId, 'both']))),
  selectedUnit: ref(),
  agentRestriction: ref(),
}) as unknown as ReviewState;

describe('功能：agent 聚焦', () => {
  describe('規則：畫面上選的東西最多告訴 agent 20 個，並保留總共選了幾個', () => {
    it('局部圖放了 21 張卡，告訴 agent 前 20 張，總數寫 21', () => {
      const cardIds = Array.from({ length: 21 }, (_, index) => `class:Card${index + 1}`);
      const view = readAgentView(createState(cardIds));

      expect(view.selected).toEqual(cardIds.slice(0, 20));
      expect(view.selectedTotal).toBe(21);
    });
  });
});
