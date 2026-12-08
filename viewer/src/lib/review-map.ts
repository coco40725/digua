import { formatMemberName, resolveCard } from './card-keys';
import type { ChangeTone } from './card-model';
import { formatRestKey, listFolderKeys } from './folder-tree';
import type { ImpactReport, SystemClass, SystemProject, SystemUse } from './report-model';
import type { ReviewChange, ReviewChangeKind } from './review-changes';
import type { ImpactPath } from './review-units';
import { listMapProjects } from './frontend-features';

interface PathScope {
  classKeys: Set<string>;
  tables: Set<string>;
  services: Set<string>;
}

const TABLE_PREFIX = 'table:';
const EXTERNAL_PREFIX = 'external:';
const CLASS_PREFIX = 'class:';
const PROJECT_PREFIX = 'project:';
const CLASS_CARD_KINDS = new Set(['class', 'interface', 'file']);
const TONES_BY_KIND: Record<ReviewChangeKind, ChangeTone> = { added: 'added', body: 'modified', removed: 'removed', signature: 'modified' };

function listPathIds(paths: readonly ImpactPath[]): Set<string> {
  return new Set(paths.flatMap((path) => [...path.symbolIds, ...(path.edges ?? []).flatMap((edge) => [edge.from, edge.to])]));
}

function collectScope(report: ImpactReport, paths: readonly ImpactPath[]): PathScope {
  const nodes = new Map(report.graph.nodes.map((node) => [node.id, node]));
  const pathIds = listPathIds(paths);
  const tables = new Set([...pathIds].filter((id) => id.startsWith(TABLE_PREFIX)).map((id) => id.slice(TABLE_PREFIX.length)));
  const cards = [...pathIds].filter((id) => !id.startsWith(TABLE_PREFIX)).map((id) => resolveCard(id, nodes.get(id)));
  const classKeys = new Set(cards.filter((card) => CLASS_CARD_KINDS.has(card.kind)).map((card) => card.key));
  const services = new Set((report.external_calls ?? []).filter((call) => pathIds.has(call.from)).map((call) => call.service));

  return { classKeys, tables, services };
}

function isUseKept(use: SystemUse, scope: PathScope): boolean {
  if (use.target.startsWith(TABLE_PREFIX)) {
    return scope.tables.has(use.target.slice(TABLE_PREFIX.length));
  }

  if (use.target.startsWith(EXTERNAL_PREFIX)) {
    return scope.services.has(use.target.slice(EXTERNAL_PREFIX.length));
  }

  return scope.classKeys.has(use.target.slice(CLASS_PREFIX.length));
}

function filterProject(project: SystemProject, scope: PathScope): SystemProject {
  const modules = project.modules.map((module) => ({
    ...module,
    classes: module.classes.filter((cls) => scope.classKeys.has(cls.key)).map((cls): SystemClass => ({ ...cls, uses: (cls.uses ?? []).filter((use) => isUseKept(use, scope)) })),
  }));

  return { ...project, modules: modules.filter((module) => module.classes.length > 0) };
}

export function filterReport(report: ImpactReport, paths: readonly ImpactPath[]): ImpactReport {
  const scope = collectScope(report, paths);
  const projects = listMapProjects(report).map((project) => filterProject(project, scope)).filter((project) => project.modules.length > 0);

  return {
    ...report,
    system_map: report.system_map && { ...report.system_map, projects, links: [] },
    schema: report.schema?.filter((table) => scope.tables.has(table.name)),
    tables: report.tables?.filter((table) => scope.tables.has(table.table)),
    external_calls: report.external_calls?.filter((call) => scope.services.has(call.service)),
  };
}

export function listChangeTones(report: ImpactReport, changes: readonly ReviewChange[]): Map<string, ChangeTone> {
  const nodes = new Map(report.graph.nodes.map((node) => [node.id, node]));

  return new Map(changes.flatMap((change) => change.symbolIds.map((symbolId): [string, ChangeTone] => {
    const node = nodes.get(symbolId);

    return [`${resolveCard(symbolId, node).key}#${formatMemberName(symbolId, node)}`, TONES_BY_KIND[change.kind]];
  })));
}

export function listReviewExpansion(report: ImpactReport): Set<string> {
  const folderKeys = listFolderKeys(report);
  const projectKeys = listMapProjects(report).map((project) => `${PROJECT_PREFIX}${project.name}`);

  return new Set([...folderKeys, ...[...folderKeys, ...projectKeys].map(formatRestKey)]);
}
