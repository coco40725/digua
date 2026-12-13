import { selectDefaultLayout } from '../filter/dependency-level';
import { buildEntryCatalog } from '../view-data/entry-catalog';
import { listMapProjects } from '../view-data/map-projects';
import { countCountedUnits, type ReviewUnit, type ReviewUnits, type UnitKind } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import { computeReportMark, listNumberedIds } from './numbered-ids';
import type { PlaceNumbers, PlaceRules } from './place';

const CLASS_PREFIX = 'class:';
const TABLE_PREFIX = 'table:';
const PLAIN_TARGET = /^(table|external):/;

function findFirstUnit(units: readonly ReviewUnit[]): string | undefined {
  return (units.find((unit) => !unit.isTest) ?? units[0])?.key;
}

function listStartTargets(report: ViewData): string[] {
  const classes = listMapProjects(report).flatMap((project) => project.modules.flatMap((module) => module.classes));
  const classTargets = classes.flatMap((cls) => [`${CLASS_PREFIX}${cls.key}`, ...cls.members.map((member) => `${cls.key}#${member}`)]);

  return [...classTargets, ...report.cards.map((card) => card.key).filter((key) => PLAIN_TARGET.test(key))];
}

function listTableNames(report: ViewData): string[] {
  const cardTables = report.cards.flatMap((card) => (card.key.startsWith(TABLE_PREFIX) ? [card.key.slice(TABLE_PREFIX.length)] : []));

  return [...(report.schema ?? []).map((table) => table.name), ...cardTables];
}

export function buildPlaceNumbers(report: ViewData, units: ReviewUnits): PlaceNumbers {
  const dependencies = report.architecture?.dependencies;
  const lists = {
    units: listNumberedIds([...units.page, ...units.api].map((unit) => unit.key)),
    spots: listNumberedIds([...(dependencies?.units ?? []), ...(dependencies?.externals ?? [])].map((spot) => spot.id)),
    targets: listNumberedIds(listStartTargets(report)),
    paths: listNumberedIds(buildEntryCatalog(report).flatMap((entry) => entry.paths.map((path) => path.key))),
    tables: listNumberedIds(listTableNames(report)),
  };

  return { ...lists, report: computeReportMark(Object.values(lists)) };
}

export function buildPlaceRules(report: ViewData, units: ReviewUnits): PlaceRules {
  const dependencies = report.architecture?.dependencies;
  const kinds: UnitKind[] = countCountedUnits(units.page) > 0 ? ['page', 'api'] : ['api', 'page'];

  return {
    modes: report.base === report.head ? ['architecture'] : ['review', 'architecture'],
    kinds,
    units: { page: new Set(units.page.map((unit) => unit.key)), api: new Set(units.api.map((unit) => unit.key)) },
    firstUnits: { page: findFirstUnit(units.page), api: findFirstUnit(units.api) },
    scopes: new Set(dependencies?.levels.flatMap((level) => (level.scope === undefined || level.scope === null ? [] : [level.scope])) ?? []),
    denseScopes: new Set(dependencies?.levels.flatMap((level) => (level.scope !== undefined && selectDefaultLayout(level) === 'explorer' ? [level.scope] : [])) ?? []),
    numbers: buildPlaceNumbers(report, units),
  };
}
