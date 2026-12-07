import { CARD_WIDTH, type CardModel, type EdgeModel } from './card-model';

export interface EdgeSides {
  sourceHandle: string;
  targetHandle: string;
}

const CARD_LEVEL = new Set(['out', 'in']);

export function resolveEdgeSides(edge: EdgeModel, cardsById: ReadonlyMap<string, CardModel>): EdgeSides {
  const source = cardsById.get(edge.source);
  const target = cardsById.get(edge.target);

  if (!source || !target || !CARD_LEVEL.has(edge.sourceHandle) || !CARD_LEVEL.has(edge.targetHandle)) {
    return { sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle };
  }

  if (target.x >= source.x + CARD_WIDTH) {
    return { sourceHandle: 'out', targetHandle: 'in' };
  }

  return target.y > source.y ? { sourceHandle: 'out-bottom', targetHandle: 'in-top' } : { sourceHandle: 'out-top', targetHandle: 'in-bottom' };
}
