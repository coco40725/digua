import type { TestCase, TestTag } from '../view-data/view-data';

export interface TestLayers {
  feature: string;
  rule: string;
}

const LABEL_PATTERN = /^([^\s：:]{1,16})[：:]\s*(\S.*)$/;
const COMPARED_NAMES = 8;
const SENTENCE_PATTERN = /[\u3400-\u9fff]{5}|\S+\s+\S+\s+\S+/;

function parseLabel(group: string): TestTag | undefined {
  const [, name, value] = LABEL_PATTERN.exec(group) ?? [];

  return name === undefined || value === undefined ? undefined : { name, value };
}

/** 測試自己標的分類，加上外層標題寫成「名稱：內容」的分類。 */
export function listTestTags(testCase: TestCase): TestTag[] {
  return [...testCase.tags, ...testCase.groups.map(parseLabel).filter((tag) => tag !== undefined)];
}

function findTagValue(tags: readonly TestTag[], name: string): string | undefined {
  return tags.find((tag) => tag.name === name)?.value;
}

function mapParents(tagLists: readonly TestTag[][], layers: TestLayers): Map<string, Set<string>> {
  const parentsByRule = new Map<string, Set<string>>();

  for (const tags of tagLists) {
    const feature = findTagValue(tags, layers.feature);
    const rule = findTagValue(tags, layers.rule);

    if (feature !== undefined && rule !== undefined) {
      parentsByRule.set(rule, (parentsByRule.get(rule) ?? new Set()).add(feature));
    }
  }

  return parentsByRule;
}

function isLayerPair(parentsByRule: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const rules = [...parentsByRule.keys()];
  const features = new Set([...parentsByRule.values()].flatMap((parents) => [...parents]));
  const sharedCount = [...parentsByRule.values()].filter((parents) => parents.size > 1).length;
  const sentenceCount = rules.filter((rule) => SENTENCE_PATTERN.test(rule)).length;

  return rules.length > 0 && features.size <= rules.length && sharedCount * 10 <= rules.length && sentenceCount * 2 > rules.length;
}

function listCommonNames(tagLists: readonly TestTag[][]): string[] {
  const countsByName = new Map<string, number>();

  for (const { name } of tagLists.flat()) {
    countsByName.set(name, (countsByName.get(name) ?? 0) + 1);
  }

  return [...countsByName].sort(([, one], [, other]) => other - one).slice(0, COMPARED_NAMES).map(([name]) => name);
}

/** 從標籤的內容認出哪一個是功能、哪一個是規則：一條規則只屬於一個功能，而且寫成一句話；認不出來就沒有。 */
export function findTestLayers(tagLists: readonly TestTag[][]): TestLayers | undefined {
  const names = listCommonNames(tagLists);
  const pairs = names.flatMap((feature) => names.filter((rule) => rule !== feature).map((rule) => ({ feature, rule })));
  const candidates = pairs.map((layers) => ({ layers, parentsByRule: mapParents(tagLists, layers) })).filter((pair) => isLayerPair(pair.parentsByRule));

  return candidates.sort((one, other) => other.parentsByRule.size - one.parentsByRule.size)[0]?.layers;
}

export function findLayerValues(tags: readonly TestTag[], layers: TestLayers | undefined): { feature: string; rule: string } | undefined {
  const feature = layers && findTagValue(tags, layers.feature);
  const rule = layers && findTagValue(tags, layers.rule);

  return feature === undefined || rule === undefined ? undefined : { feature, rule };
}
