import type { TestLevel } from '../view-data/view-data';
import type { TestExample, TestFeature, TestRule, TestSide } from './test-catalog';

export interface TestFilter {
  query: string;
  side?: TestSide;
  level?: TestLevel;
}

export interface TestArea {
  name: string;
  features: TestFeature[];
}

export interface TextPart {
  text: string;
  isMatch: boolean;
}

export const COLLAPSED_EXAMPLES = 2;

const PATTERN_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

function splitNeedles(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter((needle) => needle !== '');
}

function hasEveryNeedle(text: string, needles: readonly string[]): boolean {
  const lowered = text.toLowerCase();

  return needles.every((needle) => lowered.includes(needle));
}

function hasSomeNeedle(text: string, needles: readonly string[]): boolean {
  const lowered = text.toLowerCase();

  return needles.some((needle) => lowered.includes(needle));
}

function filterRule(rule: TestRule, title: string, filter: TestFilter): TestRule | undefined {
  const needles = splitNeedles(filter.query);
  const examples = rule.examples.filter((example) => (filter.side === undefined || example.side === filter.side) && (filter.level === undefined || example.level === filter.level));
  const isFound = examples.some((example) => hasEveryNeedle([title, rule.name, example.name].join('\n'), needles));

  return isFound ? { ...rule, examples } : undefined;
}

export function filterTestFeatures(features: readonly TestFeature[], filter: TestFilter): TestFeature[] {
  return features
    .map((feature) => ({ ...feature, rules: feature.rules.map((rule) => filterRule(rule, `${feature.area} ${feature.title}`, filter)).filter((rule) => rule !== undefined) }))
    .filter((feature) => feature.rules.length > 0);
}

export function groupTestAreas(features: readonly TestFeature[]): TestArea[] {
  const areasByName = new Map<string, TestArea>();

  for (const feature of features) {
    const area = areasByName.get(feature.area) ?? { name: feature.area, features: [] };

    area.features.push(feature);
    areasByName.set(area.name, area);
  }

  return [...areasByName.values()];
}

export function countRules(features: readonly TestFeature[]): number {
  return features.reduce((sum, feature) => sum + feature.rules.length, 0);
}

export function countExamples(features: readonly TestFeature[]): number {
  return features.flatMap((feature) => feature.rules).reduce((sum, rule) => sum + rule.examples.length, 0);
}

export function listShownExamples(rule: TestRule, options: { query: string; isOpen: boolean; selectedId?: string }): TestExample[] {
  if (options.isOpen || rule.name === '') return rule.examples;

  const needles = splitNeedles(options.query);

  return rule.examples.filter((example, index) => index < COLLAPSED_EXAMPLES || example.id === options.selectedId || hasSomeNeedle(example.name, needles));
}

export function splitMatches(text: string, query: string): TextPart[] {
  const needles = splitNeedles(query);

  if (needles.length === 0) return [{ text, isMatch: false }];

  const pattern = new RegExp(`(${needles.map((needle) => needle.replace(PATTERN_CHARACTERS, String.raw`\$&`)).join('|')})`, 'gi');

  return text.split(pattern).map((part, index) => ({ text: part, isMatch: index % 2 === 1 })).filter((part) => part.text !== '');
}
