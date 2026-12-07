import { measureRowCenter, type CardModel, type EdgeModel } from './card-model';

type Point = { x: number; y: number };

const JOG = 16;

function findRowY(card: CardModel | undefined, handle: string, side: 'in:' | 'out:'): number | undefined {
  if (card === undefined || card.kind === 'database' || !handle.startsWith(side)) {
    return undefined;
  }

  const index = card.members.findIndex((row) => row.id === handle.slice(side.length));

  return index < 0 ? undefined : card.y + measureRowCenter(index);
}

function isVerticalTurn(route: readonly Point[]): boolean {
  const [first, second, third] = route;

  return first !== undefined && second !== undefined && third !== undefined && first.y === second.y && second.x === third.x;
}

function insertRowJog(route: readonly Point[], rowY: number | undefined): Point[] {
  const [first, second] = route;

  if (rowY === undefined || first === undefined || second === undefined || rowY === first.y) {
    return [...route];
  }

  if (isVerticalTurn(route)) {
    return [{ x: first.x, y: rowY }, { x: second.x, y: rowY }, ...route.slice(2)];
  }

  const turnX = first.x + Math.sign(second.x - first.x) * Math.min(JOG, Math.abs(second.x - first.x) / 2);

  return [{ x: first.x, y: rowY }, { x: turnX, y: rowY }, { x: turnX, y: first.y }, ...route.slice(1)];
}

export function resolveRowRoute(edge: EdgeModel, routes: ReadonlyMap<string, Point[]>, cardsById: ReadonlyMap<string, CardModel>): Point[] | undefined {
  const route = routes.get(edge.id) ?? routes.get(edge.routeKey ?? edge.id);

  if (route === undefined) {
    return undefined;
  }

  const fromRow = insertRowJog(route, findRowY(cardsById.get(edge.source), edge.sourceHandle, 'out:'));

  return insertRowJog(fromRow.reverse(), findRowY(cardsById.get(edge.target), edge.targetHandle, 'in:')).reverse();
}
