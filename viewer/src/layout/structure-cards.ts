import type { CanvasModel, CardModel, EdgeModel } from '../view-data/card-model';
import { readCardWidth } from './card-width';
import type { ViewData } from '../view-data/view-data';
import { buildTableCard, collectColumnUses } from './schema-canvas';
import { findSchemaTable, findTableEntry } from '../view-data/schema-tables';

const STRUCTURE_GAP = 48;
const STACK_GAP = 24;

function markStructure(card: CardModel, report: ViewData, opened: ReadonlySet<string>): CardModel {
  if (card.kind !== 'table' || !findSchemaTable(report.schema, card.title)) {
    return card;
  }

  return { ...card, structure: opened.has(card.title) ? 'open' : 'closed' };
}

function buildLinkEdge(source: CardModel, target: CardModel): EdgeModel {
  return {
    id: `${source.id}>${target.id}`, source: source.id, target: target.id, sourceHandle: 'out', targetHandle: 'in',
    kind: 'structure', focused: false, dimmed: false, indirect: true,
  };
}

export function addStructureCards(canvas: CanvasModel, report: ViewData, openedTables: readonly string[]): CanvasModel {
  const opened = new Set(openedTables);
  const cards = canvas.cards.map((card) => markStructure(card, report, opened));
  const database = canvas.regions.find((box) => box.region === 'database');
  const uses = collectColumnUses(report);
  const left = (database ? database.x + database.width : Math.max(0, ...cards.map((card) => card.x + readCardWidth(card)))) + STRUCTURE_GAP;
  const sources = cards.filter((card) => card.structure === 'open').sort((first, second) => first.y - second.y);
  const structures: CardModel[] = [];
  let nextTop = Number.NEGATIVE_INFINITY;

  for (const source of sources) {
    const table = findSchemaTable(report.schema, source.title);

    if (table) {
      const card = { ...buildTableCard(table, findTableEntry(uses, source.title), false), title: source.title, id: `structure:${source.title}`, structure: 'panel' as const, changed: false, x: left, y: Math.max(source.y, nextTop) };

      structures.push(card);
      nextTop = card.y + card.height + STACK_GAP;
    }
  }

  return {
    cards: [...cards, ...structures],
    edges: [...canvas.edges, ...structures.map((card) => buildLinkEdge(cards.find((source) => source.id === `table:${card.title}`) ?? card, card))],
    regions: canvas.regions,
  };
}
