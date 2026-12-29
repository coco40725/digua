import type { BoundaryCheckEntry, BoundaryConfigEntry, ChannelTouch, EdgeEntry, ExternalCall, OutboundRequest, ProjectEntry, SnapshotDocument, SymbolEntry, TestCaseEntry, UnresolvedEntry } from './snapshot-model.ts';

function mergeTouchLines(known: EdgeEntry, added: EdgeEntry): EdgeEntry {
  const knownLines = known.evidence?.touch_lines;
  const addedLines = added.evidence?.touch_lines;

  if (known.evidence === undefined || knownLines === undefined || addedLines === undefined) {
    return known;
  }

  const lines = [...new Set([...knownLines, ...addedLines])].sort((first, second) => first - second);

  return { ...known, evidence: { ...known.evidence, touch_lines: lines } };
}

export class SnapshotBuilder {
  readonly #projects: ProjectEntry[] = [];
  readonly #symbolsById = new Map<string, SymbolEntry>();
  readonly #edgesByKey = new Map<string, EdgeEntry>();
  readonly #unresolved: UnresolvedEntry[] = [];
  readonly #boundaryConfigsByPath = new Map<string, BoundaryConfigEntry>();
  readonly #requests: OutboundRequest[] = [];
  readonly #sendersBySource = new Map<string, string>();
  readonly #externalCallsByKey = new Map<string, ExternalCall>();
  readonly #channelTouchesByKey = new Map<string, ChannelTouch>();
  readonly #testCases: TestCaseEntry[] = [];

  addProject(project: ProjectEntry): void {
    this.#projects.push(project);
  }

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

    const known = this.#edgesByKey.get(key);

    if (edge.from === edge.to) {
      return;
    }

    this.#edgesByKey.set(key, known === undefined ? edge : mergeTouchLines(known, edge));
  }

  hasBoundaryConfig(configPath: string): boolean {
    return this.#boundaryConfigsByPath.has(configPath);
  }

  addBoundaryConfig(config: BoundaryConfigEntry): void {
    this.#boundaryConfigsByPath.set(config.path, config);
  }

  addBoundaryChecks(configPath: string, ruleName: string, checks: readonly BoundaryCheckEntry[]): void {
    const rule = this.#boundaryConfigsByPath.get(configPath)?.rules.find((candidate) => candidate.name === ruleName);

    rule?.checks.push(...checks);
  }

  addUnresolved(unresolved: UnresolvedEntry): void {
    this.#unresolved.push(unresolved);
  }

  addRequest(request: OutboundRequest): void {
    this.#requests.push(request);
  }

  addRequestSender(sourceId: string, senderId: string): void {
    if (!this.#sendersBySource.has(sourceId)) {
      this.#sendersBySource.set(sourceId, senderId);
    }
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
    return this.#requests.map((request) => {
      const senderId = request.via ?? this.#sendersBySource.get(request.from);

      return senderId === undefined || senderId === request.from ? request : { ...request, via: senderId };
    });
  }

  addChannelTouch(touch: ChannelTouch): void {
    const key = [touch.from, touch.channel, touch.op, touch.evidence?.path ?? '', touch.evidence?.line ?? 0].join('|');

    if (!this.#channelTouchesByKey.has(key)) {
      this.#channelTouchesByKey.set(key, touch);
    }
  }

  replaceChannelTouches(touches: readonly ChannelTouch[]): void {
    this.#channelTouchesByKey.clear();
    touches.forEach((touch) => this.addChannelTouch(touch));
  }

  listChannelTouches(): ChannelTouch[] {
    return [...this.#channelTouchesByKey.values()];
  }

  listExternalCalls(): ExternalCall[] {
    return [...this.#externalCallsByKey.values()];
  }

  addTestCase(testCase: TestCaseEntry): void {
    this.#testCases.push(testCase);
  }

  build(revision: string, extractor: SnapshotDocument['extractor']): SnapshotDocument {
    return {
      schema_version: 1,
      revision,
      extractor,
      projects: [...this.#projects],
      symbols: this.listSymbols(),
      edges: this.listEdges(),
      db_access: [],
      unresolved: this.listUnresolved(),
      outbound_requests: this.listRequests(),
      external_calls: this.listExternalCalls(),
      ...(this.#boundaryConfigsByPath.size === 0 ? {} : { boundary_configs: [...this.#boundaryConfigsByPath.values()] }),
      ...(this.#channelTouchesByKey.size === 0 ? {} : { channel_touches: this.listChannelTouches() }),
      ...(this.#testCases.length === 0 ? {} : { test_cases: [...this.#testCases] }),
    };
  }
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}
