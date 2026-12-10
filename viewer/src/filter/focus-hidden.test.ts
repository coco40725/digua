import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { removeFocusCards } from './focus-hidden';

const card = (id: string, rowIds: string[] = []) => ({ id, members: rowIds.map((rowId) => ({ id: rowId })) }) as unknown as CardModel;
const edge = (source: string, target: string) => ({ id: `${source}>${target}`, source, target }) as EdgeModel;
const structure = {
  groups: [{ id: 'g', region: 'backend' as const, label: 'g', level: 0, children: ['service', 'repo', 'cache'] }],
  cards: [card('service', ['service#Save']), card('repo'), card('cache')],
  edges: [edge('service', 'repo'), edge('service', 'cache')],
};

describe('焦點區用眼睛拿掉鄰居', () => {
  it('拿掉的卡和連到它的線都不畫，其他照舊', () => {
    const shown = removeFocusCards(structure, new Set(['cache']), new Set(['service#Save']));

    expect(shown.cards.map((model) => model.id)).toEqual(['service', 'repo']);
    expect(shown.edges.map((line) => line.id)).toEqual(['service>repo']);
    expect(shown.groups[0]?.children).toEqual(['service', 'repo']);
  });

  it('選取的卡本身拿不掉', () => {
    expect(removeFocusCards(structure, new Set(['service']), new Set(['service#Save'])).cards).toHaveLength(3);
  });
});
