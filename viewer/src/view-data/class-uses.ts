import type { ClassKind, GuardSource, SystemClass, SystemProject, SystemUse, SystemUseKind, TestCoverage, TestReference } from './architecture';
import { readRawClass } from './raw/relations';
import type { ViewData } from './view-data';

const TABLE_PREFIX = 'table:';
const CLASS_PREFIX = 'class:';
const EXTERNAL_PREFIX = 'external:';
const TEST_DIRECTORIES = new Set(['test', 'e2e', 'tests', '__tests__', 'spec', 'specs', '__mocks__', 'testing']);
const TEST_PROJECT_SEGMENTS = new Set(['test', 'tests', 'spec', 'specs', 'e2e']);
const PASSIVE_KINDS: ReadonlySet<ClassKind | undefined> = new Set(['interface', 'enum', 'delegate']);
const ARCH_TEST_WORDS = new Set(['arch', 'architecture', 'layers', 'boundaries', 'dependency', 'dependencies']);
const ARCH_TEST_LEADING_WORDS = new Set(['layer', 'boundary']);
const ARCH_TEST_WORD_PAIRS = new Set(['graph rules', 'code rules', 'design rules', 'module layer', 'module boundary', 'project boundary', 'import boundary']);

function splitNameWords(fileName: string): string[] {
  return fileName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== '');
}

export function isArchitectureTestName(fileName: string): boolean {
  const words = splitNameWords(fileName);
  const hasPair = words.slice(1).some((word, index) => ARCH_TEST_WORD_PAIRS.has(`${words[index]} ${word}`));

  return hasPair || ARCH_TEST_LEADING_WORDS.has(words[0] ?? '') || words.some((word) => ARCH_TEST_WORDS.has(word));
}

function stripClassPrefix(target: string): string {
  return target.startsWith(CLASS_PREFIX) ? target.slice(CLASS_PREFIX.length) : target;
}

interface TableClassUse {
  table: string;
  classKey: string;
  className: string;
  isWrite: boolean;
}

interface ClassPairUse {
  fromClassKey: string;
  fromClassName: string;
  fromPath: string;
  toTarget: string;
  toClassKey?: string;
  toClassName: string;
  kind: SystemUseKind;
}

export function listClassUses(cls: SystemClass): readonly SystemUse[] {
  return readRawClass(cls).uses ?? [];
}

export function listClassUsesBetween(report: ViewData, fromSet: ReadonlySet<string>, toSet: ReadonlySet<string>): ClassPairUse[] {
  const classes = (report.architecture?.map.projects ?? [])
    .flatMap((project) => project.modules)
    .flatMap((module) => module.classes);
  const classesByKey = new Map(classes.map((cls) => [cls.key, cls]));

  return classes
    .filter((cls) => fromSet.has(cls.key))
    .flatMap((cls) => listClassUses(cls)
      .filter((use) => toSet.has(use.target) || toSet.has(stripClassPrefix(use.target)))
      .map((use): ClassPairUse => {
        const normalized = stripClassPrefix(use.target);
        const target = classesByKey.get(use.target) ?? classesByKey.get(normalized);

        return {
          fromClassKey: cls.key,
          fromClassName: cls.name,
          fromPath: cls.path,
          toTarget: normalized,
          toClassKey: target?.key,
          toClassName: target?.name ?? normalized.replace(/^(table:|external:)/, ''),
          kind: use.kind,
        };
      }));
}

export function listTableClassUses(report: ViewData): TableClassUse[] {
  const classes = (report.architecture?.map.projects ?? [])
    .flatMap((project) => project.modules)
    .flatMap((module) => module.classes);

  return classes.flatMap((cls) => listClassUses(cls)
    .filter((use) => use.target.startsWith(TABLE_PREFIX))
    .map((use) => ({
      table: use.target.slice(TABLE_PREFIX.length),
      classKey: cls.key,
      className: cls.name,
      isWrite: use.kind === 'writes',
    })));
}

function isTestProjectName(name: string): boolean {
  const segment = name.split('.').at(-1) ?? name;

  return TEST_PROJECT_SEGMENTS.has(segment.toLowerCase()) || segment.endsWith('Tests') || segment.endsWith('Test');
}

function isTestFilePath(path: string): boolean {
  const lower = path.toLowerCase();
  const segments = lower.split('/').slice(0, -1);

  if (segments.some((segment) => TEST_DIRECTORIES.has(segment))) {
    return true;
  }

  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(lower);
}

function isTestEntry(project: SystemProject, cls: SystemClass): boolean {
  return (project.region === 'backend' && isTestProjectName(project.name)) || isTestFilePath(cls.path);
}

function isDispatchUse(kind: SystemUseKind): boolean {
  return kind === 'implements' || kind === 'overrides';
}

function isHighRiskClass(cls: SystemClass, entrypointKeys: ReadonlySet<string>): boolean {
  if (entrypointKeys.has(cls.key)) {
    return true;
  }

  return listClassUses(cls).some((use) => (use.kind === 'writes' && use.target.startsWith(TABLE_PREFIX)) || use.target.startsWith(EXTERNAL_PREFIX));
}

function collectClassPartition(report: ViewData): { tests: SystemClass[]; production: Map<string, SystemClass> } {
  const tests: SystemClass[] = [];
  const production = new Map<string, SystemClass>();
  const entries = (report.architecture?.map.projects ?? []).flatMap((project) =>
    project.modules.flatMap((module) => module.classes.map((cls) => ({ project, cls }))),
  );

  for (const { project, cls } of entries) {
    if (isTestEntry(project, cls)) {
      tests.push(cls);
    } else {
      production.set(cls.key, cls);
    }
  }

  return { tests, production };
}

function mapDirectTests(tests: readonly SystemClass[], production: ReadonlyMap<string, SystemClass>): Record<string, TestReference[]> {
  const mapByClass = new Map<string, Map<string, TestReference>>();

  for (const testClass of tests) {
    const reference: TestReference = { key: testClass.key, name: testClass.name, path: testClass.path };

    for (const use of listClassUses(testClass)) {
      const targetKey = stripClassPrefix(use.target);

      if (!isDispatchUse(use.kind) && production.has(targetKey)) {
        const bucket = mapByClass.get(targetKey) ?? new Map<string, TestReference>();

        bucket.set(reference.key, reference);
        mapByClass.set(targetKey, bucket);
      }
    }
  }

  return Object.fromEntries([...mapByClass.entries()].map(([classKey, refs]) => [classKey, [...refs.values()]]));
}

function collectReferencedKeys(production: ReadonlyMap<string, SystemClass>): Set<string> {
  const referenced = new Set<string>();

  for (const cls of production.values()) {
    for (const use of listClassUses(cls)) {
      const targetKey = stripClassPrefix(use.target);

      if (!isDispatchUse(use.kind) && use.target.startsWith(CLASS_PREFIX) && targetKey !== cls.key) {
        referenced.add(targetKey);
      }
    }
  }

  return referenced;
}

function isLineageReferenced(report: ViewData, classKey: string, referenced: ReadonlySet<string>): boolean {
  const lineage = report.architecture?.lineage?.[classKey];

  return lineage !== undefined && [...(lineage.implements ?? []), ...(lineage.extends ?? [])].some((parentKey) => referenced.has(parentKey));
}

export function resolveTestCoverage(report: ViewData): TestCoverage {
  if (report.architecture?.test_coverage !== undefined) {
    return report.architecture.test_coverage;
  }

  const { tests, production } = collectClassPartition(report);
  const testsByClass = mapDirectTests(tests, production);
  const testableKeys = [...production.values()].filter((cls) => !PASSIVE_KINDS.has(cls.kind)).map((cls) => cls.key);
  const entrypointKeys = new Set((report.architecture?.map.entrypoints ?? []).map((entry) => entry.class));
  const referenced = collectReferencedKeys(production);
  const highRiskUncovered = testableKeys.filter((key) => testsByClass[key] === undefined && isHighRiskClass(production.get(key) as SystemClass, entrypointKeys));
  const orphanClasses = testableKeys.filter((key) => !entrypointKeys.has(key) && !referenced.has(key) && testsByClass[key] === undefined && !isLineageReferenced(report, key, referenced));

  return {
    test_class_count: tests.length,
    testable_class_count: testableKeys.length,
    tested_class_count: testableKeys.filter((key) => testsByClass[key] !== undefined).length,
    tests_by_class: testsByClass,
    high_risk_uncovered: highRiskUncovered,
    orphan_classes: orphanClasses,
  };
}

export function listArchitectureTestSources(report: ViewData): GuardSource[] {
  const { tests } = collectClassPartition(report);
  const sourcesByPath = new Map<string, GuardSource>();

  for (const cls of tests) {
    if (cls.path !== '' && isArchitectureTestName(cls.path.slice(cls.path.lastIndexOf('/') + 1)) && !sourcesByPath.has(cls.path)) {
      sourcesByPath.set(cls.path, { kind: 'architecture_test', tool: 'architecture-test', path: cls.path, rules: cls.members });
    }
  }

  return [...sourcesByPath.values()];
}

export interface ClassRiskFacts {
  isEntrypoint: boolean;
  writtenTables: string[];
  hasExternalCall: boolean;
}

export function mapClassRiskFacts(report: ViewData): Map<string, ClassRiskFacts> {
  const entrypointKeys = new Set((report.architecture?.map.entrypoints ?? []).map((entry) => entry.class));
  const { production } = collectClassPartition(report);
  const factsByClass = new Map<string, ClassRiskFacts>();

  for (const [key, cls] of production) {
    const uses = listClassUses(cls);
    const writtenTables = [...new Set(uses.filter((use) => use.kind === 'writes' && use.target.startsWith(TABLE_PREFIX)).map((use) => use.target.slice(TABLE_PREFIX.length)))];
    const hasExternalCall = uses.some((use) => use.target.startsWith(EXTERNAL_PREFIX));
    const isEntrypoint = entrypointKeys.has(key);

    if (isEntrypoint || writtenTables.length > 0 || hasExternalCall) {
      factsByClass.set(key, { isEntrypoint, writtenTables, hasExternalCall });
    }
  }

  return factsByClass;
}
