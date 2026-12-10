import type { GutterGrid } from './gutter-grid';

const BEND_COST = 80;
const CROWD_COST = 0.2;
const FOREIGN_COST = 1.5;
const NEAR_COST = 0.5;
const TRUNK_SHARE = 0.25;
export const HORIZONTAL = 0;
export const VERTICAL = 1;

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
  trunk: ReadonlyMap<number, number>;
  areas: ReadonlySet<number>;
  forbidden: ReadonlySet<number>;
}

export interface SearchStart {
  node: number;
  axis: number;
  cost: number;
}

export interface SearchEnds {
  starts: readonly SearchStart[];
  goals: ReadonlyMap<number, number>;
}

interface GoalBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Search {
  grid: GutterGrid;
  goals: ReadonlyMap<number, number>;
  goalBox: GoalBox;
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

const readX = (grid: GutterGrid, node: number) => grid.xs[Math.floor(node / grid.ys.length)] ?? 0;
const readY = (grid: GutterGrid, node: number) => grid.ys[node % grid.ys.length] ?? 0;
const measureOutside = (value: number, low: number, high: number) => Math.max(0, low - value, value - high);

function measureGoalBox(grid: GutterGrid, goals: ReadonlyMap<number, number>): GoalBox {
  const xs = [...goals.keys()].map((node) => readX(grid, node));
  const ys = [...goals.keys()].map((node) => readY(grid, node));

  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function measureRemaining(search: Search, node: number): number {
  const { goalBox, grid } = search;

  return measureOutside(readX(grid, node), goalBox.left, goalBox.right) + measureOutside(readY(grid, node), goalBox.top, goalBox.bottom);
}

function measureStep(search: Search, axis: number, step: Step): number {
  const turn = step.axis === axis ? 0 : BEND_COST;
  const goal = search.goals.get(step.node);
  const landing = goal !== undefined && goal !== step.axis ? BEND_COST : 0;
  const area = search.grid.areas[step.segment] ?? -1;
  const foreign = area !== -1 && !search.rules.areas.has(area) ? FOREIGN_COST : 0;
  const near = search.grid.near[step.segment] === true ? NEAR_COST : 0;
  const own = search.rules.trunk.get(step.segment) ?? 0;
  const others = (search.rules.crowd.get(step.segment) ?? 0) - own;
  const share = own > 0 ? TRUNK_SHARE : 1;

  return step.length * share * (1 + CROWD_COST * others + foreign + near) + turn + landing;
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
      pushEntry(search.heap, { priority: cost + measureRemaining(search, step.node), order: search.pushed, state, cost });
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

function pushStarts(search: Search, starts: readonly SearchStart[]): void {
  for (const start of starts) {
    const state = start.node * 2 + start.axis;

    if (start.cost < (search.best.get(state) ?? Number.POSITIVE_INFINITY)) {
      search.best.set(state, start.cost);
      search.pushed += 1;
      pushEntry(search.heap, { priority: start.cost + measureRemaining(search, start.node), order: search.pushed, state, cost: start.cost });
    }
  }
}

export function findGutterPath(grid: GutterGrid, ends: SearchEnds, rules: SearchRules): number[] | undefined {
  const { goals } = ends;

  if (goals.size === 0 || ends.starts.length === 0) {
    return undefined;
  }

  const search: Search = { grid, goals, goalBox: measureGoalBox(grid, goals), rules, best: new Map(), previous: new Map(), heap: [], pushed: 0 };

  pushStarts(search, ends.starts);

  for (let entry = extractCheapest(search.heap); entry !== undefined; entry = extractCheapest(search.heap)) {
    if (goals.has(entry.state >> 1) && entry.cost <= (search.best.get(entry.state) ?? Number.POSITIVE_INFINITY)) {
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
