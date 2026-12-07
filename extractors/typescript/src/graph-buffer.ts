import type { EdgeEntry, ExternalCall, OutboundRequest, SymbolEntry, UnresolvedEntry } from './snapshot-model.ts';

export class GraphBuffer {
  readonly #symbolsById = new Map<string, SymbolEntry>();
  readonly #edgesByKey = new Map<string, EdgeEntry>();
  readonly #unresolved: UnresolvedEntry[] = [];
  readonly #requests: OutboundRequest[] = [];
  readonly #externalCallsByKey = new Map<string, ExternalCall>();

  hasSymbol(id: string): boolean {
    return this.#symbolsById.has(id);
  }

  addSymbol(symbol: SymbolEntry): void {
    if (!this.#symbolsById.has(symbol.id)) {
      this.#symbolsById.set(symbol.id, symbol);
    }
  }

  updateRoute(id: string, route: string): void {
    const symbol = this.#symbolsById.get(id);

    if (symbol !== undefined) {
      this.#symbolsById.set(id, { ...symbol, name: `route ${route}`, entrypoint: { kind: 'page', route } });
    }
  }

  cloneRoute(sourceId: string, cloneId: string, route: string): void {
    const symbol = this.#symbolsById.get(sourceId);

    if (symbol === undefined) {
      return;
    }

    this.#symbolsById.set(cloneId, { ...symbol, id: cloneId, name: `route ${route}`, entrypoint: { kind: 'page', route } });

    for (const edge of [...this.#edgesByKey.values()].filter((candidate) => candidate.from === sourceId)) {
      this.addEdge({ ...edge, from: cloneId });
    }
  }

  addEdge(edge: EdgeEntry): void {
    const key = [edge.from, edge.to, edge.kind, edge.resolution].join('\u0000');

    if (edge.from !== edge.to && !this.#edgesByKey.has(key)) {
      this.#edgesByKey.set(key, edge);
    }
  }

  addUnresolved(unresolved: UnresolvedEntry): void {
    this.#unresolved.push(unresolved);
  }

  addRequest(request: OutboundRequest): void {
    this.#requests.push(request);
  }

  addExternalCall(call: ExternalCall): void {
    const key = [call.from, call.service, call.kind, call.target].join('\u0000');

    if (!this.#externalCallsByKey.has(key)) {
      this.#externalCallsByKey.set(key, call);
    }
  }

  listSymbols(): SymbolEntry[] {
    return [...this.#symbolsById.values()].sort((left, right) => compareText(left.id, right.id));
  }

  listEdges(): EdgeEntry[] {
    return [...this.#edgesByKey.entries()]
      .sort(([leftKey], [rightKey]) => compareText(leftKey, rightKey))
      .map(([, edge]) => edge);
  }

  listUnresolved(): UnresolvedEntry[] {
    return [...this.#unresolved];
  }

  listRequests(): OutboundRequest[] {
    return [...this.#requests];
  }

  listExternalCalls(): ExternalCall[] {
    return [...this.#externalCallsByKey.values()];
  }
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}
