import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import type { CardNeighbors } from '../view-data/card-neighbors';
import type { LayoutStructure } from '../view-data/layout-groups';
import { collapseFocusStructure, findFocusGroupKey } from './focus-collapse';
import { formatNeighborGroupKey } from './neighbor-groups';

function createCard(id: string, title = id): CardModel {
  return {
    id, kind: 'class', title, tag: '類別', detail: '', region: 'backend', members: [], footer: [],
    changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 80,
  };
}

function createEdge(source: string, target: string, kind = 'calls'): EdgeModel {
  return { id: `${source}>${target}|${kind}`, source, target, sourceHandle: 'out', targetHandle: 'in', kind, focused: false, dimmed: false, indirect: false };
}

describe('collapseFocusStructure', () => {
  const focusId = 'class:IClock';
  const serviceMes = ['class:m1', 'class:m2', 'class:m3'];
  const serviceForms = ['class:f1', 'class:f2'];
  const apiCards = ['class:a1', 'class:a2'];
  const allUpstream = [...serviceMes, ...serviceForms, ...apiCards];
  const structure: LayoutStructure = {
    groups: [{ id: 'group:backend', region: 'backend', label: '後端', level: 0, children: [focusId, ...allUpstream, 'class:TaipeiClock'] }],
    cards: [createCard(focusId, 'IClock'), ...allUpstream.map((id) => createCard(id)), createCard('class:TaipeiClock', 'TaipeiClock')],
    edges: [...allUpstream.map((id) => createEdge(id, focusId)), createEdge(focusId, 'class:TaipeiClock', 'implements')],
  };
  const neighborsByCard = new Map<string, CardNeighbors>([
    [focusId, { up: allUpstream.map((id) => ({ id, title: id })), down: [{ id: 'class:TaipeiClock', title: 'TaipeiClock' }] }],
  ]);
  const pathsByCard = new Map<string, string[]>([
    ['class:m1', ['Ims.Service', 'MesSync']],
    ['class:m2', ['Ims.Service', 'MesSync']],
    ['class:m3', ['Ims.Service', 'MesSync']],
    ['class:f1', ['Ims.Service', 'Forms']],
    ['class:f2', ['Ims.Service', 'Forms']],
    ['class:a1', ['Ims.Api', 'ClientLogs']],
    ['class:a2', ['Ims.Api', 'ClientLogs']],
  ]);

  it('預設把大量上游收在第一層群組卡，少量下游直接展開', () => {
    const collapsed = collapseFocusStructure(structure, {
      neighborsByCard, pathsByCard, expandedGroups: new Set(), startIds: new Set([focusId]),
    });
    const titles = collapsed.cards.map((card) => card.title);

    expect(titles).toEqual(['IClock', 'TaipeiClock', 'Ims.Service', 'Ims.Api']);
    expect(collapsed.edges.filter((edge) => edge.target === focusId)).toHaveLength(2);
    expect(findFocusGroupKey(collapsed.cards[2]?.id ?? '')).toBe(formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service'));
  });

  it('展開一層後只拆開該群組的下一層，其他群組維持收合', () => {
    const serviceKey = formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service');
    const expandedOne = collapseFocusStructure(structure, {
      neighborsByCard, pathsByCard, expandedGroups: new Set([serviceKey]), startIds: new Set([focusId]),
    });

    expect(expandedOne.cards.map((card) => card.title)).toEqual(['IClock', 'TaipeiClock', 'MesSync', 'Forms', 'Ims.Api']);

    const mesKey = formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service/MesSync');
    const expandedTwo = collapseFocusStructure(structure, {
      neighborsByCard, pathsByCard, expandedGroups: new Set([serviceKey, mesKey]), startIds: new Set([focusId]),
    });

    expect(expandedTwo.cards.map((card) => card.title)).toEqual(['IClock', 'class:m1', 'class:m2', 'class:m3', 'TaipeiClock', 'Forms', 'Ims.Api']);
  });
});
