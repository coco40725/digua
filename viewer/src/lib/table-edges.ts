import { CARD_PADDING, FOOTER_LINE, type CardModel, type EdgeModel } from './card-model';

export const TABLE_SUMMARY_LIMIT = 3;
export const TABLE_LAYOUT_EDGE_ID = 'layout:backend>database';

export interface TableMarking {
  cards: CardModel[];
  edges: EdgeModel[];
}

function isTableEdge(edge: EdgeModel, regionById: ReadonlyMap<string, string>): boolean {
  return regionById.get(edge.target) === 'database' && regionById.get(edge.source) !== 'database';
}

function groupTableTitles(edges: readonly EdgeModel[], titleById: ReadonlyMap<string, string>): Map<string, string[]> {
  const titlesBySource = new Map<string, Set<string>>();

  for (const edge of edges.filter((candidate) => candidate.onDemand)) {
    const titles = titlesBySource.get(edge.source) ?? new Set<string>();

    titles.add(titleById.get(edge.target) ?? edge.target);
    titlesBySource.set(edge.source, titles);
  }

  return new Map([...titlesBySource].map(([source, titles]) => [source, [...titles].sort()]));
}

export function describeTableSummary(titles: readonly string[]): string {
  const shown = titles.slice(0, TABLE_SUMMARY_LIMIT).join('、');

  return `碰到 ${titles.length} 張表：${shown}${titles.length > TABLE_SUMMARY_LIMIT ? '…' : ''}`;
}

function addTableSummary(card: CardModel, titles: readonly string[] | undefined): CardModel {
  if (titles === undefined || titles.length === 0) {
    return card;
  }

  const addedHeight = FOOTER_LINE + (card.footer.length === 0 ? CARD_PADDING * 2 : 0);

  return { ...card, footer: [...card.footer, describeTableSummary(titles)], height: card.height + addedHeight };
}

export function markTableEdges(cards: readonly CardModel[], edges: readonly EdgeModel[]): TableMarking {
  const regionById = new Map(cards.map((card) => [card.id, card.region as string]));
  const titleById = new Map(cards.map((card) => [card.id, card.title]));
  const marked = edges.map((edge) => (isTableEdge(edge, regionById) ? { ...edge, onDemand: true } : edge));
  const titlesBySource = groupTableTitles(marked, titleById);

  return { cards: cards.map((card) => addTableSummary(card, titlesBySource.get(card.id))), edges: marked };
}

export function filterShownEdges<Edge extends EdgeModel>(edges: readonly Edge[], activeIds: ReadonlySet<string>): Edge[] {
  return edges.filter((edge) => !edge.onDemand || edge.focused || activeIds.has(edge.source) || activeIds.has(edge.target));
}
