import { translate, translatePlural } from '../i18n/translate';
import type { BoundaryRuleSummary, ClassKind, DependencyEdge, DependencyLevel, DependencyUnit, SystemClass, TestCoverage, TestReference } from '../view-data/architecture';
import { mapClassRiskFacts, resolveTestCoverage, type ClassRiskFacts } from '../view-data/class-uses';
import type { ViewData } from '../view-data/view-data';
import { buildBoundaryRules, describeBoundaries, type BoundaryRules } from './boundary-rules';
import { buildCodeRules, type CodeRules } from './code-rules';

export type GuardCheckId = 'cycles' | 'boundaries' | 'untested' | 'codeRules';

interface UnitCoverageStats {
  tested: number;
  testable: number;
  riskUncovered: number;
  isPassive: boolean;
  tests: TestReference[];
}

export interface GuardFinding {
  id: string;
  checkId: GuardCheckId;
  title: string;
  reason: string;
  cause: string;
  detail: string;
  scope?: string | null;
  unitId?: string;
  classKey?: string;
  cycleIndex?: number;
  breakReferences?: number;
}

export interface GuardCheck {
  id: GuardCheckId;
  needsAttention: boolean;
  summary: string;
  findings: GuardFinding[];
}

export interface ArchitectureGuards {
  checks: GuardCheck[];
  attentionCount: number;
  coverage: TestCoverage;
  boundaries: BoundaryRules;
  codeRules: CodeRules;
  boundaryRules: BoundaryRuleSummary[];
  unitCoverage: ReadonlyMap<string, UnitCoverageStats>;
  findingsByClass: ReadonlyMap<string, GuardFinding[]>;
}

const PASSIVE_KINDS: ReadonlySet<ClassKind | undefined> = new Set(['interface', 'enum', 'delegate']);

function mapSystemClasses(report: ViewData): Map<string, SystemClass> {
  const classes = (report.architecture?.map.projects ?? [])
    .flatMap((project) => project.modules)
    .flatMap((module) => module.classes);

  return new Map(classes.map((cls) => [cls.key, cls]));
}

function describeViolatedRules(edge: DependencyEdge, boundaryRules: readonly BoundaryRuleSummary[]): string {
  return (edge.violated_rules ?? []).map((index) => boundaryRules[index]?.name).filter((name) => name !== undefined).join(translate('guards.list.separator'));
}

function listCycleFindings(levels: readonly DependencyLevel[], unitsById: ReadonlyMap<string, DependencyUnit>): GuardFinding[] {
  const findings: GuardFinding[] = [];

  for (const level of levels) {
    const scopeName = level.scope === undefined ? '' : (unitsById.get(level.scope)?.name ?? level.scope);
    const levelCycles = level.cycles ?? [];

    levelCycles.forEach((members, cycleIndex) => {
      const names = members.map((memberId) => unitsById.get(memberId)?.name ?? memberId);
      const reason = scopeName === '' ? translate('guards.reason.cycle') : translate('guards.reason.cycleInScope', { scope: scopeName });

      const breakReferences = level.cycle_breaks?.[cycleIndex]?.references;
      const finding: GuardFinding = { id: `cycle:${level.scope ?? 'root'}:${cycleIndex}`, checkId: 'cycles', title: names.join(' → '), reason, cause: '', detail: scopeName, scope: level.scope ?? null, unitId: members[0], cycleIndex };

      findings.push(breakReferences === undefined ? finding : { ...finding, breakReferences });
    });
  }

  return findings;
}

function listViolationFindings(levels: readonly DependencyLevel[], unitsById: ReadonlyMap<string, DependencyUnit>, boundaryRules: readonly BoundaryRuleSummary[]): GuardFinding[] {
  const findings: GuardFinding[] = [];

  for (const level of levels) {
    const scopeName = level.scope === undefined ? '' : (unitsById.get(level.scope)?.name ?? level.scope);
    const violatedEdges = level.edges.filter((edge) => edge.violation === true);

    for (const edge of violatedEdges) {
      const fromName = unitsById.get(edge.from)?.name ?? edge.from;
      const toName = unitsById.get(edge.to)?.name ?? edge.to;
      const rules = describeViolatedRules(edge, boundaryRules);
      const reason = scopeName === '' ? translate('guards.reason.boundary', { rules }) : translate('guards.reason.boundaryInScope', { scope: scopeName, rules });

      findings.push({ id: `violation:${level.scope ?? 'root'}:${edge.from}->${edge.to}`, checkId: 'boundaries', title: `${fromName} → ${toName}`, reason, cause: rules, detail: scopeName, scope: level.scope ?? null, unitId: edge.from });
    }
  }

  return findings;
}

function describeRisk(facts: ClassRiskFacts | undefined): string {
  const separator = translate('guards.list.separator');
  const tables = facts?.writtenTables ?? [];
  const parts = [
    ...(facts?.isEntrypoint === true ? [translate('guards.reason.entrypoint')] : []),
    ...(tables.length > 0 ? [translate('guards.reason.writes', { tables: tables.join(separator) })] : []),
    ...(facts?.hasExternalCall === true ? [translate('guards.reason.external')] : []),
  ];

  return parts.join(separator) || translate('guards.reason.entrypoint');
}

interface FindingLookup {
  classesByKey: ReadonlyMap<string, SystemClass>;
  unitsById: ReadonlyMap<string, DependencyUnit>;
  riskByClass: ReadonlyMap<string, ClassRiskFacts>;
}

function buildUntestedFindings(classKeys: readonly string[], lookup: FindingLookup): GuardFinding[] {
  return classKeys.map((classKey): GuardFinding => {
    const cls = lookup.classesByKey.get(classKey);
    const unit = lookup.unitsById.get(classKey);
    const cause = describeRisk(lookup.riskByClass.get(classKey));

    return { id: `untested:${classKey}`, checkId: 'untested', title: cls?.name ?? unit?.name ?? classKey, reason: translate('guards.reason.untested', { reasons: cause }), cause, detail: cls?.path ?? '', scope: unit?.parent ?? null, unitId: unit?.id, classKey };
  });
}

function createCoverageStats(isPassive: boolean, tests: TestReference[]): UnitCoverageStats {
  return { tested: isPassive || tests.length === 0 ? 0 : 1, testable: isPassive ? 0 : 1, riskUncovered: 0, isPassive, tests };
}

function listAncestorIds(unit: DependencyUnit, unitsById: ReadonlyMap<string, DependencyUnit>): string[] {
  const ancestors: string[] = [];
  let cursor = unit.parent;

  for (let depth = 0; depth < 16 && cursor !== undefined; depth += 1) {
    ancestors.push(cursor);
    cursor = unitsById.get(cursor)?.parent;
  }

  return ancestors;
}

function addAncestorsCoverage(unit: DependencyUnit, leaf: UnitCoverageStats, unitsById: ReadonlyMap<string, DependencyUnit>, statsById: Map<string, UnitCoverageStats>): void {
  for (const ancestorId of listAncestorIds(unit, unitsById)) {
    const parent = statsById.get(ancestorId) ?? { tested: 0, testable: 0, riskUncovered: 0, isPassive: false, tests: [] };

    parent.tested += leaf.tested;
    parent.testable += leaf.testable;
    parent.riskUncovered += leaf.riskUncovered;
    statsById.set(ancestorId, parent);
  }
}

function buildUnitCoverageMap(units: readonly DependencyUnit[], classesByKey: ReadonlyMap<string, SystemClass>, coverage: TestCoverage): Map<string, UnitCoverageStats> {
  const statsById = new Map<string, UnitCoverageStats>();
  const riskSet = new Set(coverage.high_risk_uncovered ?? []);
  const unitsById = new Map(units.map((unit) => [unit.id, unit]));

  for (const unit of units) {
    if (unit.kind !== 'class') {
      statsById.set(unit.id, { tested: 0, testable: 0, riskUncovered: 0, isPassive: false, tests: [] });
      continue;
    }

    const cls = classesByKey.get(unit.id);
    const stats = createCoverageStats(PASSIVE_KINDS.has(cls?.kind), coverage.tests_by_class?.[unit.id] ?? []);

    stats.riskUncovered = riskSet.has(unit.id) ? 1 : 0;
    statsById.set(unit.id, stats);
    addAncestorsCoverage(unit, stats, unitsById, statsById);
  }

  return statsById;
}

function mapFindingsByClass(checks: readonly GuardCheck[], levels: readonly DependencyLevel[], unitsById: ReadonlyMap<string, DependencyUnit>): Map<string, GuardFinding[]> {
  const byClass = new Map<string, GuardFinding[]>();

  for (const check of checks) {
    for (const finding of check.findings) {
      if (finding.classKey === undefined) continue;

      const list = byClass.get(finding.classKey) ?? [];

      list.push(finding);
      byClass.set(finding.classKey, list);
    }
  }

  addCycleFindingsByClass(levels, unitsById, byClass);

  return byClass;
}

function addCycleFindingsByClass(levels: readonly DependencyLevel[], unitsById: ReadonlyMap<string, DependencyUnit>, byClass: Map<string, GuardFinding[]>): void {
  for (const level of levels) {
    const scopeName = level.scope === undefined ? '' : (unitsById.get(level.scope)?.name ?? level.scope);
    const reason = scopeName === '' ? translate('guards.reason.cycle') : translate('guards.reason.cycleInScope', { scope: scopeName });

    (level.cycles ?? []).forEach((members, cycleIndex) => {
      const names = members.map((memberId) => unitsById.get(memberId)?.name ?? memberId).join(' → ');

      for (const memberId of members) {
        if (unitsById.get(memberId)?.kind !== 'class') continue;

        const list = byClass.get(memberId) ?? [];

        list.push({ id: `cycle-member:${memberId}:${cycleIndex}`, checkId: 'cycles', title: names, reason, cause: '', detail: scopeName, scope: level.scope ?? null, unitId: memberId, classKey: memberId, cycleIndex });
        byClass.set(memberId, list);
      }
    });
  }
}

function describeCycles(findings: readonly GuardFinding[]): string {
  const single = findings.filter((finding) => finding.breakReferences === 1).length;

  if (findings.length === 0) return translate('guards.cycles.clear');

  return single > 0 && findings.length > 1 ? translate('guards.cycles.foundSingle', { count: findings.length, single }) : translatePlural('guards.cycles.found', findings.length);
}

function describeUntested(coverage: TestCoverage, findings: readonly GuardFinding[]): string {
  if (coverage.test_class_count === 0) return translate('guards.untested.noTests');

  return findings.length > 0 ? translatePlural('guards.untested.found', findings.length) : translate('guards.untested.clear');
}

export function buildArchitectureGuards(report: ViewData): ArchitectureGuards {
  const units = report.architecture?.dependencies?.units ?? [];
  const levels = report.architecture?.dependencies?.levels ?? [];
  const lookup: FindingLookup = { classesByKey: mapSystemClasses(report), unitsById: new Map(units.map((unit) => [unit.id, unit])), riskByClass: mapClassRiskFacts(report) };
  const coverage = resolveTestCoverage(report);
  const boundaries = buildBoundaryRules(report);
  const codeRules = buildCodeRules(report);
  const cycles = listCycleFindings(levels, lookup.unitsById);
  const violations = listViolationFindings(levels, lookup.unitsById, boundaries.rules);
  const untested = buildUntestedFindings(coverage.high_risk_uncovered ?? [], lookup);
  const checks: GuardCheck[] = [
    { id: 'cycles', needsAttention: cycles.length > 0, summary: describeCycles(cycles), findings: cycles },
    { id: 'boundaries', needsAttention: violations.length > 0 || boundaries.unreadableConfigs.length > 0 || boundaries.rules.length === 0, summary: describeBoundaries(boundaries, violations.length), findings: violations },
    { id: 'untested', needsAttention: coverage.test_class_count === 0 || untested.length > 0, summary: describeUntested(coverage, untested), findings: untested },
    { id: 'codeRules', needsAttention: codeRules.needsAttention, summary: codeRules.summary, findings: [] },
  ];

  return { checks, attentionCount: checks.filter((check) => check.needsAttention).length, coverage, boundaries, codeRules, boundaryRules: boundaries.rules, unitCoverage: buildUnitCoverageMap(units, lookup.classesByKey, coverage), findingsByClass: mapFindingsByClass(checks, levels, lookup.unitsById) };
}
