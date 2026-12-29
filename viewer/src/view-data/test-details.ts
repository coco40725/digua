import { resolveTestCoverage } from './class-uses';
import { findClass } from './lookups';
import type { TestCase, ViewData } from './view-data';

export interface UsedClass {
  key: string;
  name: string;
}

export function findTestCase(report: ViewData, testId: string): TestCase | undefined {
  return report.test_cases?.find((testCase) => testCase.id === testId);
}

export function listUsedClasses(report: ViewData, testCase: TestCase): UsedClass[] {
  return Object.entries(resolveTestCoverage(report).tests_by_class ?? {})
    .filter(([, references]) => references.some((reference) => reference.path === testCase.location.path))
    .map(([key]) => ({ key, name: findClass(report, key)?.name ?? key }))
    .sort((one, other) => one.name.localeCompare(other.name));
}
