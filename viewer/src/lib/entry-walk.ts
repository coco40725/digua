import type { SystemClass, SystemEntrypoint, SystemMap, SystemUse } from './report-model';
import type { ImpactPath, PathHop } from './review-units';

export interface WalkLimits {
  depth: number;
  paths: number;
}

export interface WalkedPaths {
  paths: ImpactPath[];
  total: number;
}

interface WalkContext {
  classes: ReadonlyMap<string, SystemClass>;
  limits: WalkLimits;
  found: PathHop[][];
  total: number;
}

const DEFAULT_LIMITS: WalkLimits = { depth: 12, paths: 10 };
const COUNT_CAP = 500;
const CLASS_PREFIX = 'class:';

const classCache = new WeakMap<SystemMap, Map<string, SystemClass>>();

export function mapSystemClasses(map: SystemMap | undefined): Map<string, SystemClass> {
  if (map === undefined) {
    return new Map();
  }

  const cached = classCache.get(map) ?? new Map(map.projects.flatMap((project) => project.modules.flatMap((module) => module.classes.map((cls) => [cls.key, cls] as const))));

  classCache.set(map, cached);

  return cached;
}

function formatMemberLabel(classKey: string, cls: SystemClass | undefined, member: string): string {
  return classKey.startsWith('ts:') ? member : `${cls?.name ?? classKey.split('.').at(-1) ?? classKey}.${member}`;
}

export function formatHopKey(hop: PathHop): string {
  return hop.member === undefined ? hop.target : `${hop.target}#${hop.member}`;
}

function toHop(use: SystemUse, context: WalkContext): PathHop {
  if (!use.target.startsWith(CLASS_PREFIX)) {
    return { target: use.target, name: use.target.slice(use.target.indexOf(':') + 1), kind: use.kind };
  }

  const classKey = use.target.slice(CLASS_PREFIX.length);
  const cls = context.classes.get(classKey);
  const name = use.target_member === undefined ? (cls?.name ?? classKey) : formatMemberLabel(classKey, cls, use.target_member);

  return { target: use.target, member: use.target_member, name, kind: use.kind };
}

function listNextUses(hop: PathHop, context: WalkContext): SystemUse[] {
  if (!hop.target.startsWith(CLASS_PREFIX) || hop.member === undefined) {
    return [];
  }

  return (context.classes.get(hop.target.slice(CLASS_PREFIX.length))?.uses ?? []).filter((use) => use.member === hop.member);
}

function isLooped(trail: readonly PathHop[]): boolean {
  const last = trail.at(-1);

  return last !== undefined && trail.slice(0, -1).some((hop) => formatHopKey(hop) === formatHopKey(last));
}

function addTrail(trail: readonly PathHop[], context: WalkContext): void {
  context.total += 1;

  if (context.found.length < context.limits.paths) {
    context.found.push([...trail]);
  }
}

function walkHops(trail: readonly PathHop[], current: PathHop, context: WalkContext): void {
  const next = trail.length >= context.limits.depth || isLooped(trail) ? [] : listNextUses(current, context);

  if (next.length === 0) {
    addTrail(trail, context);
    return;
  }

  for (const use of next) {
    const hop = toHop(use, context);

    if (context.total < COUNT_CAP) {
      walkHops([...trail, hop], hop, context);
    }
  }
}

function buildWalkedPath(entry: SystemEntrypoint, trail: readonly PathHop[]): ImpactPath {
  const names = trail.map((hop) => hop.name);
  const label = names.length > 1 ? `${names.at(-2) ?? ''} → ${names.at(-1) ?? ''}` : (names[0] ?? entry.label);
  const symbolIds = trail.map(formatHopKey);

  return { key: `walk:${entry.id}|${symbolIds.join('>')}`, changeKey: '', symbolIds, names, label, hops: [...trail] };
}

export function walkEntrypoint(map: SystemMap, entry: SystemEntrypoint, limits: WalkLimits = DEFAULT_LIMITS): WalkedPaths {
  const classes = mapSystemClasses(map);
  const context: WalkContext = { classes, limits, found: [], total: 0 };
  const start: PathHop = { target: `${CLASS_PREFIX}${entry.class}`, member: entry.member, name: formatMemberLabel(entry.class, classes.get(entry.class), entry.member), kind: 'entry' };

  walkHops([start], start, context);

  return { paths: context.found.map((trail) => buildWalkedPath(entry, trail)), total: context.total };
}
