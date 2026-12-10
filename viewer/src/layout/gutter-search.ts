import type { GutterGrid } from './gutter-grid';

const BEND_COST = 80;
const CROWD_COST = 0.2;
const FOREIGN_COST = 1.5;
const NEAR_COST = 0.5;
const HORIZONTAL = 0;
const VERTICAL = 1;

interface Step {
  node: number;
  axis: number;
  length: number;
  segment: number;
}

interface HeapEntry {
  priority: number;
  order: number;
  state: number;
  cost: number;
}

export interface SearchRules {
  crowd: ReadonlyMap<number, number>;
  areas: ReadonlySet<number>;
  forbidden: ReadonlySet<number>;
}

interface Search {
  grid: GutterGrid;
  end: number;
  rules: SearchRules;
  best: Map<number, number>;
  previous: Map<number, number>;
  heap: HeapEntry[];
  pushed: number;
}

const isBefore = (one: HeapEntry, other: HeapEntry) => one.priority < other.priority || (one.priority === other.priority && one.order < other.order);

function moveEntries(heap: HeapEntry[], one: number, other: number): void {
  const first = heap[one] as HeapEntry;

  heap[one] = heap[other] as HeapEntry;
  heap[other] = first;
}

function pushEntry(heap: HeapEntry[], entry: HeapEntry): void {
  heap.push(entry);

  for (let index = heap.length - 1; index > 0 && isBefore(heap[index] as HeapEntry, heap[(index - 1) >> 1] as HeapEntry); index = (index - 1) >> 1) {
    moveEntries(heap, index, (index - 1) >> 1);
  }
}

function selectSmallerChild(heap: readonly HeapEntry[], index: number): number {
  const left = index * 2 + 1;
  const right = left + 1;

  return right < heap.length && isBefore(heap[right] as HeapEntry, heap[left] as HeapEntry) ? right : left;
}

function extractCheapest(heap: HeapEntry[]): HeapEntry | undefined {
  const top = heap[0];
  const last = heap.length - 1;

  moveEntries(heap, 0, Math.max(0, last));
  heap.length = Math.max(0, last);

  for (let index = 0, child = selectSmallerChild(heap, 0); child < heap.length && isBefore(heap[child] as HeapEntry, heap[index] as HeapEntry); index = child, child = selectSmallerChild(heap, child)) {
    moveEntries(heap, index, child);
  }

  return top;
}

function listSteps(grid: GutterGrid, node: number): Step[] {
  const height = grid.ys.length;
  const column = Math.floor(node / height);
  const row = node % height;
  const measureColumn = (from: number) => (grid.xs[from + 1] ?? 0) - (grid.xs[from] ?? 0);
  const measureRow = (from: number) => (grid.ys[from + 1] ?? 0) - (grid.ys[from] ?? 0);
  const steps: (Step | false)[] = [
    grid.openRight[node] === true && { node: node + height, axis: HORIZONTAL, length: measureColumn(column), segment: node * 2 },
    column > 0 && grid.openRight[node - height] === true && { node: node - height, axis: HORIZONTAL, length: measureColumn(column - 1), segment: (node - height) * 2 },
    grid.openDown[node] === true && { node: node + 1, axis: VERTICAL, length: measureRow(row), segment: node * 2 + 1 },
    row > 0 && grid.openDown[node - 1] === true && { node: node - 1, axis: VERTICAL, length: measureRow(row - 1), segment: (node - 1) * 2 + 1 },
  ];

  return steps.filter((step): step is Step => step !== false);
}

function measureRemaining(grid: GutterGrid, node: number, end: number): number {
  const height = grid.ys.length;
  const horizontal = Math.abs((grid.xs[Math.floor(node / height)] ?? 0) - (grid.xs[Math.floor(end / height)] ?? 0));

  return horizontal + Math.abs((grid.ys[node % height] ?? 0) - (grid.ys[end % height] ?? 0));
}

function measureStep(search: Search, axis: number, step: Step): number {
  const turn = step.axis === axis ? 0 : BEND_COST;
  const landing = step.node === search.end && step.axis === HORIZONTAL ? BEND_COST : 0;
  const area = search.grid.areas[step.segment] ?? -1;
  const foreign = area !== -1 && !search.rules.areas.has(area) ? FOREIGN_COST : 0;
  const near = search.grid.near[step.segment] === true ? NEAR_COST : 0;

  return step.length * (1 + CROWD_COST * (search.rules.crowd.get(step.segment) ?? 0) + foreign + near) + turn + landing;
}

function expandEntry(search: Search, entry: HeapEntry): void {
  const node = entry.state >> 1;

  for (const step of listSteps(search.grid, node).filter((candidate) => !search.rules.forbidden.has(candidate.segment))) {
    const state = step.node * 2 + step.axis;
    const cost = entry.cost + measureStep(search, entry.state & 1, step);

    if (cost < (search.best.get(state) ?? Number.POSITIVE_INFINITY)) {
      search.best.set(state, cost);
      search.previous.set(state, entry.state);
      search.pushed += 1;
      pushEntry(search.heap, { priority: cost + measureRemaining(search.grid, step.node, search.end), order: search.pushed, state, cost });
    }
  }
}

function traceStates(previous: ReadonlyMap<number, number>, last: number): number[] {
  const nodes: number[] = [];

  for (let state: number | undefined = last; state !== undefined; state = previous.get(state)) {
    nodes.unshift(state >> 1);
  }

  return nodes;
}

export function findGutterPath(grid: GutterGrid, ends: [number, number], rules: SearchRules): number[] | undefined {
  const [start, end] = ends;
  const startState = start * 2 + VERTICAL;
  const search: Search = { grid, end, rules, best: new Map([[startState, 0]]), previous: new Map(), heap: [], pushed: 0 };

  pushEntry(search.heap, { priority: measureRemaining(grid, start, end), order: 0, state: startState, cost: 0 });

  for (let entry = extractCheapest(search.heap); entry !== undefined; entry = extractCheapest(search.heap)) {
    if (entry.state >> 1 === end) {
      return traceStates(search.previous, entry.state);
    }

    if (entry.cost <= (search.best.get(entry.state) ?? Number.POSITIVE_INFINITY)) {
      expandEntry(search, entry);
    }
  }

  return undefined;
}

export function listPathSegments(grid: GutterGrid, nodes: readonly number[]): number[] {
  const height = grid.ys.length;

  return nodes.slice(1).map((node, index) => {
    const from = nodes[index] ?? node;
    const lower = Math.min(from, node);

    return Math.abs(node - from) === height ? lower * 2 : lower * 2 + 1;
  });
}
