import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../../view-data/card-model';
import type { CardNeighbors } from '../../view-data/card-neighbors';
import { filterHiddenNeighbors, formatHiddenKey, removeFocusCards } from '../../filter/focus-hidden';

const card = (id: string, rowIds: string[] = []) => ({ id, members: rowIds.map((rowId) => ({ id: rowId })) }) as unknown as CardModel;
const edge = (source: string, target: string) => ({ id: `${source}>${target}`, source, target }) as EdgeModel;
const structure = {
  groups: [{ id: 'g', region: 'backend' as const, label: 'g', level: 0, children: ['service', 'repo', 'cache', 'impl'] }],
  cards: [card('service', ['service#Save']), card('repo'), card('cache'), card('impl')],
  edges: [edge('service', 'repo'), edge('service', 'cache'), edge('impl', 'service'), edge('service', 'impl')],
};
const neighborsByCard = new Map<string, CardNeighbors>([
  ['service', { up: [{ id: 'impl', title: 'impl' }], down: [{ id: 'repo', title: 'repo' }, { id: 'cache', title: 'cache' }, { id: 'impl', title: 'impl' }] }],
  ['impl', { up: [{ id: 'service', title: 'service' }], down: [{ id: 'service', title: 'service' }] }],
]);
const startIds = new Set(['service#Save']);

describe('功能：局部圖', () => {
  describe('規則：可以把鄰居從圖上拿掉，選到的卡拿不掉', () => {
    it('拿掉的卡和連到它的線都不畫，其他不變', () => {
      const shown = removeFocusCards(structure, new Set([formatHiddenKey('down', 'cache')]), startIds, neighborsByCard);

      expect(shown.cards.map((model) => model.id)).toEqual(['service', 'repo', 'impl']);
      expect(shown.edges.map((line) => line.id)).toEqual(['service>repo', 'impl>service', 'service>impl']);
    });

    it('選到的卡一定留著', () => {
      expect(removeFocusCards(structure, new Set([formatHiddenKey('up', 'service'), formatHiddenKey('down', 'service')]), startIds, neighborsByCard).cards).toHaveLength(4);
    });

    it('一張卡上下游都有，只在下游拿掉，它還留在上游', () => {
      const shown = removeFocusCards(structure, new Set([formatHiddenKey('down', 'impl')]), startIds, neighborsByCard);

      expect(shown.cards.map((model) => model.id)).toContain('impl');
      expect(shown.edges.map((line) => line.id)).toEqual(['service>repo', 'service>cache', 'impl>service']);
    });

    it('上下游都拿掉才真的不見', () => {
      const hidden = new Set([formatHiddenKey('down', 'impl'), formatHiddenKey('up', 'impl')]);

      expect(removeFocusCards(structure, hidden, startIds, neighborsByCard).cards.map((model) => model.id)).toEqual(['service', 'repo', 'cache']);
    });

    it('收合群組時也只拿掉那一邊', () => {
      const filtered = filterHiddenNeighbors(neighborsByCard, new Set([formatHiddenKey('down', 'impl')]));

      expect(filtered.get('service')?.up.map((neighbor) => neighbor.id)).toEqual(['impl']);
      expect(filtered.get('service')?.down.map((neighbor) => neighbor.id)).toEqual(['repo', 'cache']);
    });
  });
});
