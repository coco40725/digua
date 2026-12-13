import type { ExternalCall, ExternalKind } from '../view-data/details';
import type { ViewData } from '../view-data/view-data';

export type ExternalAccessFilter = 'all' | 'write' | 'read';
type ExternalAccessMode = 'read' | 'write' | 'unknown';

interface ExternalCallCaller {
  symbolId: string;
  target: string;
  access: ExternalAccessMode;
  verb?: string;
}

export interface ExternalTargetItem {
  key: string;
  label: string;
  kind: ExternalKind;
  verbs: readonly string[];
  valueTypes: readonly string[];
  readCount: number;
  writeCount: number;
  heuristic: boolean;
  callers: readonly ExternalCallCaller[];
}

export interface ExternalServiceSection {
  service: string;
  kind: ExternalKind;
  totalCalls: number;
  targets: readonly ExternalTargetItem[];
}

export interface ResolvedExternalSubject {
  title: string;
  calls: readonly ExternalCall[];
  kinds: readonly ExternalKind[];
  heuristic: boolean;
}

const HTTP_PATTERN = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|SEND)(?:\s+(.+))?$/i;
const CACHE_WRITE_WORDS = /(set|add|push|pop|inc|dec|del|remove|expire|persist|publish|refresh|rename|flush|swap|move)/i;
const CACHE_READ_WORDS = /(get|exists|contains|len|range|scan|keys|values|ttl|timetolive|ping|info|members|score|rank)/i;
const VALUE_TYPE_SUFFIX = /\s*(?:->\s*|\()([A-Za-z_][\w.<>, ?[\]]+)\)?$/;
const EXTERNAL_PREFIX = 'external:';

function classifyHttpAccess(verb: string): ExternalAccessMode {
  const upper = verb.toUpperCase();

  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') return 'read';
  if (upper === 'POST' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE') return 'write';

  return 'unknown';
}

function classifyCacheAccess(verb: string): ExternalAccessMode {
  if (CACHE_WRITE_WORDS.test(verb)) return 'write';

  return CACHE_READ_WORDS.test(verb) ? 'read' : 'unknown';
}

function parseCacheTarget(raw: string): { keyLabel: string; verb: string; valueType?: string; access: ExternalAccessMode } {
  const trimmed = raw.trim();
  const space = trimmed.indexOf(' ');
  const verb = space < 0 ? trimmed : trimmed.slice(0, space);
  let rest = space < 0 ? '' : trimmed.slice(space + 1).trim();
  let valueType: string | undefined;
  const typeMatch = VALUE_TYPE_SUFFIX.exec(rest);

  if (typeMatch !== null && typeMatch[1] !== undefined) {
    valueType = typeMatch[1].trim();
    rest = rest.slice(0, typeMatch.index).trim();
  }

  return { keyLabel: rest === '' ? verb : rest, verb, valueType, access: classifyCacheAccess(verb) };
}

function parseExternalTarget(call: ExternalCall): { groupKey: string; label: string; verb?: string; valueType?: string; access: ExternalAccessMode } {
  if (call.kind === 'http') {
    const match = HTTP_PATTERN.exec(call.target.trim());

    if (match !== null) {
      const verb = (match[1] ?? 'HTTP').toUpperCase();
      const endpoint = (match[2] ?? '').trim();
      const label = endpoint === '' ? verb : `${verb} ${endpoint}`;

      return { groupKey: label, label, verb, access: classifyHttpAccess(verb) };
    }
  }

  if (call.kind === 'cache') {
    const parsed = parseCacheTarget(call.target);

    return { groupKey: parsed.keyLabel, label: parsed.keyLabel, verb: parsed.verb, valueType: parsed.valueType, access: parsed.access };
  }

  return { groupKey: call.target, label: call.target, access: 'unknown' };
}

export function resolveExternalSubject(report: ViewData, serviceOrGroupId: string): ResolvedExternalSubject {
  const allCalls = report.external_calls ?? [];
  const group = report.architecture?.dependencies?.externals.find((candidate) => candidate.id === serviceOrGroupId);

  if (group !== undefined && group.kind !== 'service') {
    const memberNames = new Set(group.members.map((member) => (member.startsWith(EXTERNAL_PREFIX) ? member.slice(EXTERNAL_PREFIX.length) : member)));
    const calls = allCalls.filter((call) => memberNames.has(call.service));

    return { title: group.name, calls, kinds: [...new Set(calls.map((call) => call.kind))], heuristic: calls.some((call) => call.heuristic) };
  }

  const normalized = serviceOrGroupId.startsWith(EXTERNAL_PREFIX) ? serviceOrGroupId.slice(EXTERNAL_PREFIX.length) : serviceOrGroupId;
  const calls = allCalls.filter((call) => call.service === normalized);

  return { title: normalized, calls, kinds: [...new Set(calls.map((call) => call.kind))], heuristic: calls.some((call) => call.heuristic) };
}

interface TargetBucket {
  label: string;
  kind: ExternalKind;
  verbs: Set<string>;
  valueTypes: Set<string>;
  readCount: number;
  writeCount: number;
  heuristic: boolean;
  callers: ExternalCallCaller[];
}

function isAccessFilterMatch(access: ExternalAccessMode, filter: ExternalAccessFilter): boolean {
  if (filter === 'write') return access === 'write';
  if (filter === 'read') return access === 'read';

  return true;
}

function addCallToBuckets(buckets: Map<string, TargetBucket>, call: ExternalCall, filter: ExternalAccessFilter, needle: string): void {
  const parsed = parseExternalTarget(call);

  if (!isAccessFilterMatch(parsed.access, filter)) return;
  if (needle !== '' && !`${call.service} ${call.target} ${call.from}`.toLowerCase().includes(needle)) return;

  const entry = buckets.get(parsed.groupKey) ?? { label: parsed.label, kind: call.kind, verbs: new Set(), valueTypes: new Set(), readCount: 0, writeCount: 0, heuristic: false, callers: [] };

  if (parsed.verb !== undefined) entry.verbs.add(parsed.verb);
  if (parsed.valueType !== undefined) entry.valueTypes.add(parsed.valueType);
  if (parsed.access === 'read') entry.readCount += 1;
  if (parsed.access === 'write') entry.writeCount += 1;
  entry.heuristic = entry.heuristic || call.heuristic;
  entry.callers.push({ symbolId: call.from, target: call.target, access: parsed.access, verb: parsed.verb });
  buckets.set(parsed.groupKey, entry);
}

function buildTargetItems(calls: readonly ExternalCall[], filter: ExternalAccessFilter, needle: string): ExternalTargetItem[] {
  const buckets = new Map<string, TargetBucket>();

  for (const call of calls) {
    addCallToBuckets(buckets, call, filter, needle);
  }

  return [...buckets.entries()]
    .map(([key, entry]): ExternalTargetItem => ({
      key,
      label: entry.label,
      kind: entry.kind,
      verbs: [...entry.verbs],
      valueTypes: [...entry.valueTypes],
      readCount: entry.readCount,
      writeCount: entry.writeCount,
      heuristic: entry.heuristic,
      callers: entry.callers,
    }))
    .sort((left, right) => right.writeCount - left.writeCount || right.callers.length - left.callers.length || left.label.localeCompare(right.label));
}

export function groupExternalCalls(calls: readonly ExternalCall[], filter: ExternalAccessFilter, query: string): ExternalServiceSection[] {
  const needle = query.trim().toLowerCase();
  const byService = new Map<string, ExternalCall[]>();

  for (const call of calls) {
    const list = byService.get(call.service) ?? [];

    list.push(call);
    byService.set(call.service, list);
  }

  return [...byService.entries()]
    .flatMap(([service, serviceCalls]): ExternalServiceSection[] => {
      const targets = buildTargetItems(serviceCalls, filter, needle);

      return targets.length === 0 ? [] : [{ service, kind: serviceCalls[0]?.kind ?? 'http', totalCalls: targets.reduce((sum, item) => sum + item.callers.length, 0), targets }];
    })
    .sort((left, right) => right.totalCalls - left.totalCalls || left.service.localeCompare(right.service));
}
