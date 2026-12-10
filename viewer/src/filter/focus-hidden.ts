import type { CardModel } from '../view-data/card-model';
import type { LayoutGroup, LayoutStructure } from '../view-data/layout-groups';

function hasStart(card: CardModel, startIds: ReadonlySet<string>): boolean {
  return startIds.has(card.id) || card.members.some((row) => startIds.has(row.id));
}

function filterGroup(group: LayoutGroup, keptIds: ReadonlySet<string>): LayoutGroup {
  const children = group.children.flatMap((child): (LayoutGroup | string)[] => {
    if (typeof child === 'string') {
      return keptIds.has(child) ? [child] : [];
    }

    const kept = filterGroup(child, keptIds);

    return kept.children.length > 0 ? [kept] : [];
  });

  return { ...group, children };
}

export function removeFocusCards(structure: LayoutStructure, hiddenIds: ReadonlySet<string>, startIds: ReadonlySet<string>): LayoutStructure {
  if (hiddenIds.size === 0) {
    return structure;
  }

  const cards = structure.cards.filter((card) => !hiddenIds.has(card.id) || hasStart(card, startIds));
  const keptIds = new Set(cards.map((card) => card.id));
  const groups = structure.groups.map((group) => filterGroup(group, keptIds)).filter((group) => group.children.length > 0);

  return { groups, cards, edges: structure.edges.filter((edge) => keptIds.has(edge.source) && keptIds.has(edge.target)) };
}
