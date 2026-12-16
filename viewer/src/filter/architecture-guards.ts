import { translate } from '../i18n/translate';
import type { BoundaryConfigSummary, BoundaryRuleSummary, ClassKind, DependencyEdge, DependencyLevel, DependencyUnit, GuardSource, SystemClass, TestCoverage, TestReference } from '../view-data/architecture';
import { listArchitectureTestSources, mapClassRiskFacts, resolveTestCoverage, type ClassRiskFacts } from '../view-data/class-uses';
import { buildComplexityCheck } from './complexity-guards';
import { buildUnusedImportCheck } from './unused-import-guards';
import type { ViewData } from '../view-data/view-data';
import { countSourceRules, groupGuardSources, type GuardSourceGroup } from './guard-groups';

export type GuardStatus = 'block' | 'warn' | 'pass' | 'uncovered';
export type GuardCategory = 'dependency' | 'coverage' | 'framework';

interface UnitCoverageStats {
  tested: number;
  testable: number;
  riskUncovered: number;
  isPassive: boolean;
  tests: TestReference[];
}

export interface GuardFinding {
  id: string;
  checkId: string;
  title: string;
  reason: string;
  detail: string;
  scope?: string | null;
  unitId?: string;
  classKey?: string;
  cycleIndex?: number;
  breakReferences?: number;
  severity: 'block' | 'warn';
}

export interface GuardCheck {
  id: string;
  category: GuardCategory;
  status: GuardStatus;
  titleKey: string;
  descriptionKey: string;
  summary: string;
  sources: GuardSource[];
  sourceGroups: GuardSourceGroup[];
  findings: GuardFinding[];
}

interface GuardCounts {
  block: number;
  warn: number;
  pass: number;
  uncovered: number;
}

export interface ArchitectureGuards {
  checks: GuardCheck[];
  counts: GuardCounts;
  coverage: TestCoverage;
  boundarySources: GuardSource[];
  boundaryRules: BoundaryRuleSummary[];
  boundaryConfigs: BoundaryConfigSummary[];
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

function collectBoundarySources(report: ViewData): GuardSource[] {
  return (report.coverage.guard_sources ?? []).filter((source) => source.kind === 'dependency_boundary');
}

function describeViolatedRules(edge: DependencyEdge, boundaryRules: readonly BoundaryRuleSummary[]): string {
  return (edge.violated_rules ?? []).map((index) => boundaryRules[index]?.name).filter((name) => name !== undefined).join('、');
}

function collectFrameworkSources(report: ViewData): GuardSource[] {
  const fromScan = (report.coverage.guard_sources ?? []).filter((source) => source.kind === 'architecture_test' || source.kind === 'framework_guard');
  const fromTests = listArchitectureTestSources(report);
  const merged = new Map<string, GuardSource>();

  for (const source of [...fromScan, ...fromTests]) {
    merged.set(`${source.kind}:${source.path}`, source);
  }

  return [...merged.values()];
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
      const finding: GuardFinding = { id: `cycle:${level.scope ?? 'root'}:${cycleIndex}`, checkId: 'cycles', title: names.join(' → '), reason, detail: scopeName, scope: level.scope ?? null, unitId: members[0], cycleIndex, severity: 'block' };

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

      findings.push({ id: `violation:${level.scope ?? 'root'}:${edge.from}->${edge.to}`, checkId: 'boundaries', title: `${fromName} → ${toName}`, reason, detail: scopeName, scope: level.scope ?? null, unitId: edge.from, severity: 'block' });
    }
  }

  return findings;
}

function describeRiskReason(facts: ClassRiskFacts | undefined): string {
  const parts: string[] = [];

  if (facts?.isEntrypoint === true) parts.push(translate('guards.reason.riskEntrypoint'));
  if ((facts?.writtenTables.length ?? 0) > 0) parts.push(translate('guards.reason.riskWrites', { tables: facts?.writtenTables.slice(0, 3).join(', ') ?? '' }));
  if (facts?.hasExternalCall === true) parts.push(translate('guards.reason.riskExternal'));

  return translate('guards.reason.untestedRisk', { reasons: parts.join('、') || translate('guards.reason.riskEntrypoint') });
}

interface FindingLookup {
  classesByKey: ReadonlyMap<string, SystemClass>;
  unitsById: ReadonlyMap<string, DependencyUnit>;
  riskByClass: ReadonlyMap<string, ClassRiskFacts>;
}

function buildCoverageFindings(classKeys: readonly string[], lookup: FindingLookup): GuardFinding[] {
  return classKeys.map((classKey): GuardFinding => {
    const cls = lookup.classesByKey.get(classKey);
    const unit = lookup.unitsById.get(classKey);

    return { id: `test-coverage:${classKey}`, checkId: 'test-coverage', title: cls?.name ?? unit?.name ?? classKey, reason: describeRiskReason(lookup.riskByClass.get(classKey)), detail: cls?.path ?? '', scope: unit?.parent ?? null, unitId: unit?.id, classKey, severity: 'warn' };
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

        list.push({ id: `cycle-member:${memberId}:${cycleIndex}`, checkId: 'cycles', title: names, reason, detail: scopeName, scope: level.scope ?? null, unitId: memberId, classKey: memberId, cycleIndex, severity: 'block' });
        byClass.set(memberId, list);
      }
    });
  }
}

function describeBoundarySummary(sources: readonly GuardSource[], findings: readonly GuardFinding[], boundaries: BoundaryState): string {
  const unreadable = boundaries.configs.find((config) => config.status === 'unreadable');

  if (findings.length > 0) return translate('guards.checkSummary.boundariesViolated', { count: findings.length });
  if (unreadable !== undefined) return translate('guards.checkSummary.boundariesUnreadable', { path: unreadable.path });
  if (boundaries.rules.length > 0) return translate('guards.checkSummary.boundariesChecked', { rules: boundaries.rules.length, guarded: boundaries.guarded, total: boundaries.total });

  return sources.length > 0 ? translate('guards.checkSummary.boundariesUnmapped', { count: sources.length }) : translate('guards.checkSummary.boundariesUncovered');
}

function describeFrameworkSummary(sources: readonly GuardSource[]): string {
  if (sources.length === 0) return translate('guards.checkSummary.frameworkUncovered');

  const ruleCount = countSourceRules(sources);

  return ruleCount > 0 ? translate('guards.checkSummary.frameworkCovered', { count: sources.length, rules: ruleCount }) : translate('guards.checkSummary.frameworkCoveredFiles', { count: sources.length });
}

function describeCoverageSummary(coverage: TestCoverage, findings: readonly GuardFinding[]): string {
  if (coverage.test_class_count === 0) return translate('guards.checkSummary.coverageUncovered');

  return findings.length > 0 ? translate('guards.checkSummary.coverageRisk', { count: findings.length }) : translate('guards.checkSummary.coverageClear');
}

function countStatuses(checks: readonly GuardCheck[]): GuardCounts {
  return {
    block: checks.filter((check) => check.status === 'block').length,
    warn: checks.filter((check) => check.status === 'warn').length,
    pass: checks.filter((check) => check.status === 'pass').length,
    uncovered: checks.filter((check) => check.status === 'uncovered').length,
  };
}

interface BoundaryState {
  rules: readonly BoundaryRuleSummary[];
  configs: readonly BoundaryConfigSummary[];
  guarded: number;
  total: number;
}

function resolveBoundaryStatus(findings: readonly GuardFinding[], boundaries: BoundaryState): GuardStatus {
  if (findings.length > 0) return 'block';
  if (boundaries.configs.some((config) => config.status === 'unreadable')) return 'warn';

  return boundaries.rules.length > 0 ? 'pass' : 'uncovered';
}

function readBoundaryState(report: ViewData, levels: readonly DependencyLevel[]): BoundaryState {
  const dependencies = report.architecture?.dependencies;
  const edges = levels.flatMap((level) => level.edges);

  return { rules: dependencies?.boundary_rules ?? [], configs: dependencies?.boundary_configs ?? [], guarded: edges.filter((edge) => (edge.rules ?? []).length > 0).length, total: edges.length };
}

function resolveCoverageStatus(coverage: TestCoverage, findings: readonly GuardFinding[]): GuardStatus {
  if (coverage.test_class_count === 0) return 'uncovered';

  return findings.length > 0 ? 'warn' : 'pass';
}

function buildGuardChecks(report: ViewData, levels: readonly DependencyLevel[], lookup: FindingLookup, coverage: TestCoverage): { checks: GuardCheck[]; boundarySources: GuardSource[] } {
  const cycleFindings = listCycleFindings(levels, lookup.unitsById);
  const boundarySources = collectBoundarySources(report);
  const boundaries = readBoundaryState(report, levels);
  const violationFindings = listViolationFindings(levels, lookup.unitsById, boundaries.rules);
  const coverageFindings = buildCoverageFindings(coverage.high_risk_uncovered ?? [], lookup);
  const frameworkSources = collectFrameworkSources(report);
  const complexity = buildComplexityCheck(report);
  const unusedImports = buildUnusedImportCheck(report);

  return {
    boundarySources,
    checks: [
      { id: 'cycles', category: 'dependency', status: cycleFindings.length > 0 ? 'block' : 'pass', titleKey: 'guards.checks.cycles.title', descriptionKey: 'guards.checks.cycles.description', summary: cycleFindings.length > 0 ? translate('guards.checkSummary.cyclesFound', { count: cycleFindings.length }) : translate('guards.checkSummary.cyclesClear'), sources: [], sourceGroups: [], findings: cycleFindings },
      { id: 'boundaries', category: 'dependency', status: resolveBoundaryStatus(violationFindings, boundaries), titleKey: 'guards.checks.boundaries.title', descriptionKey: 'guards.checks.boundaries.description', summary: describeBoundarySummary(boundarySources, violationFindings, boundaries), sources: boundarySources, sourceGroups: groupGuardSources(boundarySources), findings: violationFindings },
      { id: 'test-coverage', category: 'coverage', status: resolveCoverageStatus(coverage, coverageFindings), titleKey: 'guards.checks.testCoverage.title', descriptionKey: 'guards.checks.testCoverage.description', summary: describeCoverageSummary(coverage, coverageFindings), sources: [], sourceGroups: [], findings: coverageFindings },
      { id: 'complexity', category: 'framework', status: complexity.status, titleKey: 'guards.checks.complexity.title', descriptionKey: 'guards.checks.complexity.description', summary: complexity.summary, sources: complexity.sources, sourceGroups: complexity.sourceGroups, findings: [] },
      { id: 'unused-imports', category: 'framework', status: unusedImports.status, titleKey: 'guards.checks.unusedImports.title', descriptionKey: 'guards.checks.unusedImports.description', summary: unusedImports.summary, sources: unusedImports.sources, sourceGroups: unusedImports.sourceGroups, findings: [] },
      { id: 'framework-guards', category: 'framework', status: frameworkSources.length > 0 ? 'pass' : 'uncovered', titleKey: 'guards.checks.frameworkGuards.title', descriptionKey: 'guards.checks.frameworkGuards.description', summary: describeFrameworkSummary(frameworkSources), sources: frameworkSources, sourceGroups: groupGuardSources(frameworkSources), findings: [] },
    ],
  };
}

export function buildArchitectureGuards(report: ViewData): ArchitectureGuards {
  const units = report.architecture?.dependencies?.units ?? [];
  const levels = report.architecture?.dependencies?.levels ?? [];
  const lookup: FindingLookup = { classesByKey: mapSystemClasses(report), unitsById: new Map(units.map((unit) => [unit.id, unit])), riskByClass: mapClassRiskFacts(report) };
  const coverage = resolveTestCoverage(report);
  const { checks, boundarySources } = buildGuardChecks(report, levels, lookup, coverage);

  const dependencies = report.architecture?.dependencies;

  return { checks, counts: countStatuses(checks), coverage, boundarySources, boundaryRules: dependencies?.boundary_rules ?? [], boundaryConfigs: dependencies?.boundary_configs ?? [], unitCoverage: buildUnitCoverageMap(units, lookup.classesByKey, coverage), findingsByClass: mapFindingsByClass(checks, levels, lookup.unitsById) };
}
