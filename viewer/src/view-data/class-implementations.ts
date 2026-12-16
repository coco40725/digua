import { listClassUses } from './class-uses';
import { listMapProjects } from './map-projects';
import { describeClassKey } from './type-names';
import type { ViewData } from './view-data';

export interface ClassImplementations {
  lineByClass: ReadonlyMap<string, string>;
  noteByMember: ReadonlyMap<string, string>;
}

interface Implementation {
  owner: string;
  implementer: string;
  implementerMember: string;
  interfaceType: string;
  interfaceMember: string;
}

const CLASS_PREFIX = 'class:';
const TS_PREFIX = 'ts:';
const DISPATCH_KINDS = new Set(['implements', 'overrides']);
const implementationCache = new WeakMap<ViewData, ClassImplementations>();

function readInterfaceType(owner: string, member: string): string {
  const separator = member.indexOf('.');

  return separator > 0 ? member.slice(0, separator) : describeClassKey(owner);
}

function readInterfaceMember(owner: string, member: string): string {
  return member.includes('.') ? member : `${describeClassKey(owner)}.${member}`;
}

function listImplementations(report: ViewData): Implementation[] {
  return listMapProjects(report).flatMap((project) => project.modules.flatMap((module) => module.classes.flatMap((cls) => listClassUses(cls).flatMap((use): Implementation[] => {
    if (!DISPATCH_KINDS.has(use.kind) || use.structural === true || use.member === undefined || use.target_member === undefined) {
      return [];
    }

    return [{ owner: cls.key, implementer: use.target.replace(CLASS_PREFIX, ''), implementerMember: use.target_member, interfaceType: readInterfaceType(cls.key, use.member), interfaceMember: readInterfaceMember(cls.key, use.member) }];
  }))));
}

function addEntry(map: Map<string, Set<string>>, key: string, value: string): void {
  map.set(key, new Set([...(map.get(key) ?? []), value]));
}

function describeFileCount(type: string, count: number): string {
  return `${type} implemented in ${count} ${count === 1 ? 'file' : 'files'}`;
}

function describeImplementers(implementations: readonly Implementation[]): Map<string, string> {
  const filesByType = new Map<string, Set<string>>();
  const typesByOwner = new Map<string, Set<string>>();

  for (const entry of implementations) {
    addEntry(filesByType, `${entry.owner}|${entry.interfaceType}`, entry.implementer);
    addEntry(typesByOwner, entry.owner, entry.interfaceType);
  }

  return new Map([...typesByOwner].map(([owner, types]) => [owner, [...types].map((type) => describeFileCount(type, filesByType.get(`${owner}|${type}`)?.size ?? 0)).join(' · ')]));
}

function describeImplemented(implementations: readonly Implementation[]): Map<string, string> {
  const typesByImplementer = new Map<string, Set<string>>();

  implementations.forEach((entry) => addEntry(typesByImplementer, entry.implementer, entry.interfaceType));

  return new Map([...typesByImplementer].map(([implementer, types]) => [implementer, `implements ${[...types].join(', ')}`]));
}

function buildClassImplementations(report: ViewData): ClassImplementations {
  const implementations = listImplementations(report);
  const implemented = describeImplemented(implementations.filter((entry) => entry.implementer.startsWith(TS_PREFIX)));
  const implementers = describeImplementers(implementations.filter((entry) => entry.owner.startsWith(TS_PREFIX)));
  const keys = new Set([...implemented.keys(), ...implementers.keys()]);
  const lineByClass = new Map([...keys].map((key) => [key, [implemented.get(key), implementers.get(key)].filter((line) => line !== undefined).join(' · ')]));
  const membersByRow = new Map<string, Set<string>>();

  implementations.forEach((entry) => addEntry(membersByRow, `${entry.implementer}#${entry.implementerMember}`, entry.interfaceMember));

  return { lineByClass, noteByMember: new Map([...membersByRow].map(([row, members]) => [row, `implements ${[...members].join(', ')}`])) };
}

export function mapClassImplementations(report: ViewData): ClassImplementations {
  const cached = implementationCache.get(report);

  if (cached !== undefined) {
    return cached;
  }

  const built = buildClassImplementations(report);

  implementationCache.set(report, built);

  return built;
}
