import { translate, translatePlural } from '../i18n/translate';
import { CARD_PADDING, FOOTER_LINE, type CardModel, type EdgeModel } from '../view-data/card-model';

const TABLE_SUMMARY_LIMIT = 3;
export const TABLE_LAYOUT_EDGE_ID = 'layout:backend>database';

export interface TableMarking {
  cards: CardModel[];
  edges: EdgeModel[];
}

function isTableEdge(edge: EdgeModel, regionById: ReadonlyMap<string, string>, tableIds: ReadonlySet<string>): boolean {
  return tableIds.has(edge.target) && regionById.get(edge.source) !== 'database';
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

function describeTableSummary(titles: readonly string[]): string[] {
  const separator = translate('canvas.listSeparator');
  const chunks = Array.from({ length: Math.ceil(titles.length / TABLE_SUMMARY_LIMIT) }, (_, index) => titles.slice(index * TABLE_SUMMARY_LIMIT, (index + 1) * TABLE_SUMMARY_LIMIT).join(separator));
  const [first = '', ...rest] = chunks;

  return [translatePlural('canvas.tableEdges.summary', titles.length, { names: rest.length > 0 ? `${first}${separator}` : first }), ...rest.map((chunk, index) => (index < rest.length - 1 ? `${chunk}${separator}` : chunk))];
}

function addTableSummary(card: CardModel, titles: readonly string[] | undefined): CardModel {
  if (titles === undefined || titles.length === 0) {
    return card;
  }

  const lines = describeTableSummary(titles);
  const addedHeight = FOOTER_LINE * lines.length + (card.footer.length === 0 ? CARD_PADDING * 2 : 0);

  return { ...card, footer: [...card.footer, ...lines], height: card.height + addedHeight };
}

export function markTableEdges(cards: readonly CardModel[], edges: readonly EdgeModel[]): TableMarking {
  const regionById = new Map(cards.map((card) => [card.id, card.region as string]));
  const titleById = new Map(cards.map((card) => [card.id, card.title]));
  const tableIds = new Set(cards.filter((card) => card.kind === 'table').map((card) => card.id));
  const marked = edges.map((edge) => (isTableEdge(edge, regionById, tableIds) ? { ...edge, onDemand: true } : edge));
  const titlesBySource = groupTableTitles(marked, titleById);

  return { cards: cards.map((card) => addTableSummary(card, titlesBySource.get(card.id))), edges: marked };
}
