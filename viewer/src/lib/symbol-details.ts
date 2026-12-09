import { formatMemberName, resolveCard, type CardIdentity } from './card-keys';
import { translate } from './i18n/translate';
import type { ColumnAccess, ExternalCall, ExternalKind, GraphNode, ImpactReport, SourceLocation, SymbolDoc } from './report-model';
import type { ReviewChange, ReviewChangeKind } from './review-changes';

export type DetailTone = 'change' | 'added' | 'removed' | 'write' | 'guess' | 'plain';

export interface DetailTag {
  label: string;
  tone: DetailTone;
  hint?: string;
}

export interface SymbolDetails {
  name: string;
  owner: string;
  trail: string[];
  location?: SourceLocation;
  sourceUrl?: string;
  changeKind?: ReviewChangeKind;
  route?: string;
  diff?: string;
  accesses: ColumnAccess[];
  externals: ExternalCall[];
  documentation?: SymbolDoc;
}

export type DiffLineKind = 'added' | 'removed' | 'context' | 'hunk';

export interface DiffLine {
  kind: DiffLineKind;
  marker: string;
  text: string;
  indent: number;
  number?: number;
}

export const EXTERNAL_KIND_LABELS: Record<ExternalKind, string> = {
  http: 'HTTP',
  grpc: 'gRPC',
  storage: translate('details.externalKind.storage'),
  cache: translate('details.externalKind.cache'),
  queue: translate('details.externalKind.queue'),
  search: translate('details.externalKind.search'),
};

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const TAB_WIDTH = 4;

export function formatSourceUrl(report: ImpactReport, location: SourceLocation | undefined): string | undefined {
  if (report.source_url === undefined || location === undefined) {
    return undefined;
  }

  const lines = { '{revision}': report.head, '{sha}': report.head, '{path}': location.path, '{line}': String(location.start_line), '{start}': String(location.start_line), '{end}': String(location.end_line) };

  return Object.entries(lines).reduce((url, [token, value]) => url.replaceAll(token, value), report.source_url);
}

export function describeSymbolName(report: ImpactReport, symbolId: string): string {
  const node = report.graph.nodes.find((candidate) => candidate.id === symbolId);
  const owner = resolveCard(symbolId, node);

  return owner.kind === 'page' ? owner.title : `${owner.title}.${formatMemberName(symbolId, node)}`;
}

function listSymbolTrail(report: ImpactReport, card: CardIdentity, name: string): string[] {
  const project = report.system_map?.projects.find((candidate) => candidate.modules.some((module) => module.classes.some((cls) => cls.key === card.key)));
  const owner = card.title === name ? [] : [card.title];

  return project === undefined ? owner : [project.name, ...owner];
}

export function buildSymbolDetails(report: ImpactReport, changes: readonly ReviewChange[], symbolId: string): SymbolDetails {
  const node: GraphNode | undefined = report.graph.nodes.find((candidate) => candidate.id === symbolId);
  const change = changes.find((candidate) => candidate.symbolIds.includes(symbolId));
  const diffKey = change?.symbolIds.find((candidate) => report.diffs?.[candidate] !== undefined);
  const card = resolveCard(symbolId, node);
  const name = node?.layer === 'page' ? (node.entrypoint?.route ?? node.name) : formatMemberName(symbolId, node);

  return {
    name,
    owner: card.title,
    trail: listSymbolTrail(report, card, name),
    location: node?.location,
    sourceUrl: formatSourceUrl(report, node?.location),
    changeKind: change?.kind,
    route: node?.entrypoint?.route,
    diff: diffKey === undefined ? undefined : report.diffs?.[diffKey],
    accesses: (report.column_access ?? []).filter((access) => access.from === symbolId),
    externals: (report.external_calls ?? []).filter((call) => call.from === symbolId),
    documentation: report.docs?.[symbolId],
  };
}

export function classifyDiffLine(text: string): 'added' | 'removed' | 'context' {
  if (text.startsWith('+')) {
    return 'added';
  }

  return text.startsWith('-') ? 'removed' : 'context';
}

function measureIndent(text: string): number {
  const leading = /^[ \t]*/.exec(text)?.[0] ?? '';

  return [...leading].reduce((width, character) => width + (character === '\t' ? TAB_WIDTH : 1), 0);
}

function readDiffLine(line: string, counter: { old: number; new: number }): DiffLine {
  const hunk = HUNK_HEADER.exec(line);

  if (hunk) {
    counter.old = Number(hunk[1]);
    counter.new = Number(hunk[2]);

    return { kind: 'hunk', marker: '', text: line, indent: 0 };
  }

  const kind = classifyDiffLine(line);
  const number = kind === 'removed' ? counter.old : counter.new;

  counter.old += kind === 'added' ? 0 : 1;
  counter.new += kind === 'removed' ? 0 : 1;

  return { kind, marker: kind === 'context' ? '' : line.slice(0, 1), text: line.slice(1), indent: measureIndent(line.slice(1)), number: number > 0 ? number : undefined };
}

export function splitDiffLines(diff: string): DiffLine[] {
  const counter = { old: 0, new: 0 };

  return diff.split('\n').map((line) => readDiffLine(line, counter));
}

export function countDiffChanges(lines: readonly DiffLine[]): string {
  const added = lines.filter((line) => line.kind === 'added').length;
  const removed = lines.filter((line) => line.kind === 'removed').length;

  return `+${added} −${removed}`;
}

export function describeChangeTag(kind: ReviewChangeKind | undefined, label: string): DetailTag[] {
  if (kind === undefined) {
    return [];
  }

  return [{ label, tone: kind === 'added' || kind === 'removed' ? kind : 'change' }];
}
