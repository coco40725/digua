import type { TestCase, TestLevel } from '../view-data/view-data';
import { findLayerValues, findTestLayers, listTestTags } from './test-layers';

export type TestSide = 'backend' | 'frontend' | 'both';

export interface TestExample {
  id: string;
  name: string;
  level: TestLevel;
  side: TestSide;
  skipped: boolean;
}

export interface TestRule {
  key: string;
  name: string;
  examples: TestExample[];
}

export interface TestFeature {
  key: string;
  area: string;
  name: string;
  title: string;
  rules: TestRule[];
}

export interface TestCatalog {
  ruled: TestFeature[];
  plain: TestFeature[];
}

interface TestPlacement {
  area: string;
  feature: string;
  featureKey: string;
  title: string;
  rule: string;
  name: string;
}

const CSHARP_PREFIX = 'cs:';
const METHOD_NAME_PATTERN = /^([A-Za-z0-9]+)_(\w+)$/;
const AREA_DEPTH = 3;
const FEATURE_SEPARATOR = /[／/]/;

function findSide(testCase: TestCase): TestSide {
  if (testCase.level === 'e2e') return 'both';

  return testCase.id.startsWith(CSHARP_PREFIX) ? 'backend' : 'frontend';
}

function createRuledPlacement(testCase: TestCase, feature: string, rule: string): TestPlacement {
  const [area = feature, ...rest] = feature.split(FEATURE_SEPARATOR).map((part) => part.trim());

  return { area, feature: rest.length === 0 ? area : rest.join('／'), featureKey: feature, title: feature, rule, name: testCase.name };
}

function createMethodPlacement(testCase: TestCase): TestPlacement {
  const area = testCase.id.split(':')[1] ?? '';
  const feature = testCase.groups.join(' › ');
  const [, method = '', situation = testCase.name] = METHOD_NAME_PATTERN.exec(testCase.name) ?? [];

  return { area, feature, featureKey: `${area}|${testCase.location.path}|${feature}`, title: feature, rule: method, name: situation };
}

function createFilePlacement(testCase: TestCase): TestPlacement {
  const parts = testCase.location.path.split('/');
  const fileName = parts.at(-1) ?? '';
  const [feature = fileName, ...inner] = testCase.groups;
  const area = parts.slice(0, -1).slice(0, AREA_DEPTH).join('/');

  return { area, feature, featureKey: `${testCase.location.path}|${feature}`, title: feature, rule: inner.join(' › '), name: testCase.name };
}

function createPlainPlacement(testCase: TestCase): TestPlacement {
  return testCase.id.startsWith(CSHARP_PREFIX) ? createMethodPlacement(testCase) : createFilePlacement(testCase);
}

function groupFeatures(entries: readonly { testCase: TestCase; placement: TestPlacement }[]): TestFeature[] {
  const featuresByKey = new Map<string, TestFeature>();
  const rulesByKey = new Map<string, TestRule>();

  for (const { testCase, placement } of entries) {
    const feature = featuresByKey.get(placement.featureKey) ?? { key: placement.featureKey, area: placement.area, name: placement.feature, title: placement.title, rules: [] };
    const side = findSide(testCase);
    const ruleKey = [placement.featureKey, side, placement.rule].join('|');
    const rule = rulesByKey.get(ruleKey) ?? { key: ruleKey, name: placement.rule, examples: [] };

    if (rule.examples.length === 0) feature.rules.push(rule);

    rule.examples.push({ id: testCase.id, name: placement.name, level: testCase.level, side, skipped: testCase.skipped !== undefined });
    featuresByKey.set(feature.key, feature);
    rulesByKey.set(ruleKey, rule);
  }

  return [...featuresByKey.values()];
}

/** 把測試排成 功能 → 規則 → 例子；專案沒有標規則的測試，照它自己的類別、檔案和標題排。 */
export function buildTestCatalog(testCases: readonly TestCase[]): TestCatalog {
  const tagged = testCases.map((testCase) => ({ testCase, tags: listTestTags(testCase) }));
  const layersBySource = [true, false].map((isCsharp) => findTestLayers(tagged.filter((entry) => entry.testCase.id.startsWith(CSHARP_PREFIX) === isCsharp).map((entry) => entry.tags)));

  const placed = tagged.map(({ testCase, tags }) => {
    const layers = layersBySource[testCase.id.startsWith(CSHARP_PREFIX) ? 0 : 1];
    const values = findLayerValues(tags, layers);

    return { testCase, isRuled: values !== undefined, placement: values === undefined ? createPlainPlacement(testCase) : createRuledPlacement(testCase, values.feature, values.rule) };
  });

  return { ruled: groupFeatures(placed.filter((entry) => entry.isRuled)), plain: groupFeatures(placed.filter((entry) => !entry.isRuled)) };
}
