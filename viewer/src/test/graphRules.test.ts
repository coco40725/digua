import { describe, expect, it } from 'vitest';
import { sourceFiles, type SourceFile } from './sourceFiles';

interface GraphRule {
  name: string;
  pattern: RegExp;
  allowed: Readonly<Record<string, string>>;
}

const RULES: readonly GraphRule[] = [
  {
    name: '讀 SystemClass 的 uses',
    pattern: /\.uses\b/,
    allowed: {
      'src/view-data/class-uses.ts': '只交出一個類別自己的 uses，一跳',
    },
  },
  {
    name: '拿類別自己的 uses',
    pattern: /\blistClassUses\(/,
    allowed: {
      'src/view-data/class-uses.ts': '定義的地方',
      'src/layout/focus-canvas.ts': '局部圖只畫選取的東西和直接相連的類別，只看一跳；agent 的焦點只畫列出來的卡之間的 uses，不往外找',
      'src/view-data/class-implementations.ts': '每個類別自己的實作線各讀一次，寫出誰實作誰，不往外找',
    },
  },
  {
    name: '讀 ViewData 或審查路徑的 edges',
    pattern: /\b(?:report|data|viewData|path)\??\.edges\b/,
    allowed: {
      'src/view-data/lookups.ts': '建邊的 id 查表，列出審查路徑用到的節點',
      'src/view-data/review-units.ts': '把路徑上的邊 id 換成 ViewData 的邊',
    },
  },
  {
    name: '讀架構路徑的 hops',
    pattern: /\.hops\b/,
    allowed: {
      'src/view-data/entry-catalog.ts': '把 ViewData 的架構路徑換成清單用的路徑',
      'src/view-data/route-parts.ts': '把一條路徑拆成頁面、API、後端、終點',
    },
  },
  {
    name: '解開完整的 ViewData 型別',
    pattern: /\breadRaw(?:ViewData|Class|Path)\(/,
    allowed: {
      'src/view-data/lookups.ts': '建邊的 id 查表',
      'src/view-data/review-units.ts': '把審查路徑換成畫面用的路徑',
      'src/view-data/review-links.ts': '把勾選路徑上的邊合成畫布的線，不往外找',
      'src/view-data/collapse-links.ts': '交出路徑上每張卡的上下層',
      'src/view-data/entry-catalog.ts': '把 ViewData 的架構路徑換成清單用的路徑',
      'src/view-data/route-parts.ts': '把一條路徑拆成頁面、API、後端、終點',
      'src/view-data/class-uses.ts': '交出一個類別自己的 uses',
    },
  },
  {
    name: '用佇列或堆疊一層一層往外找',
    pattern: /\.(?:shift|pop)\(\)|while \(\w+\.length(?: > 0)?\)/,
    allowed: {},
  },
  {
    name: '相依地圖的上下順序只讀 core 給的 rank 和 order，矩陣不自己排',
    pattern: /\b(?:card|ranked|unit)\.rank\b|\.sort\(\([^)]*\)\s*=>[^;\n]*\brank\b/,
    allowed: {
      'src/filter/dependency-level.ts': '把 core 的 rank、order 抄到卡片上',
      'src/filter/review-depth.ts': 'MR 審核的深度，跟相依地圖無關',
      'src/filter/collapse-ranks.ts': 'MR 審核收合時的排名，跟相依地圖無關',
      'src/layout/dependency-canvas.ts': '照 core 的 rank 分列擺卡片，不重算',
      'src/layout/dependency-explorer.ts': '照 core 給的 rank 分層列清單，不重算',
    },
  },
  {
    name: '相依地圖一層裡哪些單元跟其他單元沒有相連，只讀 core 給的 isolated，不從線算',
    pattern: /\bisolated\b\??\s*(?::|=(?!=))(?!\s*(?:(?:ranked|card)\.isolated\b|true\b|false\b|boolean\b))/,
    allowed: {},
  },
  {
    name: '一張卡底下藏著幾個循環，只讀 core 給的 nested_cycles，不把各層的 cycles 加起來',
    pattern: /\.levels\b[^;\n]*\.cycles\b|\bnested_cycles\s*(?::|=(?!=))/,
    allowed: {},
  },
  {
    name: 'walk 開頭的函式',
    pattern: /\bfunction walk[A-Z]|\bwalk[A-Z]\w* = /,
    allowed: {
      'src/layout/mechanism-canvas.ts': '走的是 core 算好的機制樹（/api/mechanism 的回答），把樹上每一層接成線；不讀 ViewData 的邊，也不多找任何節點',
    },
  },
  {
    name: 'while 迴圈',
    pattern: /\bwhile \(/,
    allowed: {
      'src/layout/depth-frames.ts': '沿著已經算好的 owners 往上找最近的框，只查表',
      'src/filter/unit-groups.ts': '比對路由字串的共同前綴，不碰卡片和線',
    },
  },
];

const RULE_FILES = new Set(['src/test/graphRules.test.ts', 'src/test/codeRules.test.ts']);
const isScanned = (file: SourceFile) => /^src\/(view-data|filter|layout|place|i18n|start|test)\/.*\.ts$/.test(file.path) && !RULE_FILES.has(file.path);

function listViolations(files: readonly SourceFile[], rule: GraphRule): string[] {
  return files.filter((file) => rule.allowed[file.path] === undefined && rule.pattern.test(file.text)).map((file) => file.path);
}

function listStaleAllowances(files: readonly SourceFile[], rule: GraphRule): string[] {
  return Object.keys(rule.allowed).filter((path) => !files.some((file) => file.path === path && rule.pattern.test(file.text)));
}

const findRule = (name: string) => RULES.find((rule) => rule.name === name) as GraphRule;

describe('判準本身', () => {
  const walker = 'while (queue.length > 0) {\n  const trail = queue.shift() ?? [];\n  for (const use of classes.get(key)?.uses ?? []) queue.push([...trail, use]);\n}';

  it('沿著 uses 一層一層往下走的寫法，三條規則都抓得到', () => {
    const file = { path: 'src/filter/route-reach.ts', text: walker };

    expect(listViolations([file], findRule('讀 SystemClass 的 uses'))).toEqual(['src/filter/route-reach.ts']);
    expect(listViolations([file], findRule('用佇列或堆疊一層一層往外找'))).toEqual(['src/filter/route-reach.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'function walkPaths() {}' }], findRule('walk 開頭的函式'))).toEqual(['src/layout/x.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'while (frontier.length) {}' }], findRule('用佇列或堆疊一層一層往外找'))).toEqual(['src/layout/x.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'while (current !== undefined) {}' }], findRule('while 迴圈'))).toEqual(['src/layout/x.ts']);
  });

  it('從 ViewData 的邊自己找鄰居也抓得到；畫布 EdgeModel 的 edges 不算', () => {
    const rule = findRule('讀 ViewData 或審查路徑的 edges');

    expect(listViolations([{ path: 'src/layout/x.ts', text: 'report.edges.filter((edge) => edge.from === id)' }], rule)).toEqual(['src/layout/x.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'request.data?.edges' }], rule)).toEqual(['src/layout/x.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'structure.edges.map(drawEdge)' }], rule)).toEqual([]);
  });

  it('從線算出哪些單元沒有相連抓得到；照抄 core 的 isolated 不算', () => {
    const rule = findRule('相依地圖一層裡哪些單元跟其他單元沒有相連，只讀 core 給的 isolated，不從線算');

    expect(listViolations([{ path: 'src/filter/x.ts', text: 'isolated: !level.edges.some((edge) => edge.from === ranked.id)' }], rule)).toEqual(['src/filter/x.ts']);
    expect(listViolations([{ path: 'src/layout/x.ts', text: 'const isolated = linkedIds.has(card.unit.id);' }], rule)).toEqual(['src/layout/x.ts']);
    expect(listViolations([{ path: 'src/filter/x.ts', text: 'isolated: ranked.isolated === true' }], rule)).toEqual([]);
  });

  it('從各層的 cycles 數出卡片底下藏著幾個循環抓得到；照抄 core 的 nested_cycles 不算', () => {
    const rule = findRule('一張卡底下藏著幾個循環，只讀 core 給的 nested_cycles，不把各層的 cycles 加起來');

    expect(listViolations([{ path: 'src/filter/x.ts', text: 'const hidden = map.levels.filter((level) => level.scope?.startsWith(unit.id)).reduce((sum, level) => sum + (level.cycles?.length ?? 0), 0);' }], rule)).toEqual(['src/filter/x.ts']);
    expect(listViolations([{ path: 'src/filter/x.ts', text: 'nested_cycles: countHiddenCycles(unit.id)' }], rule)).toEqual(['src/filter/x.ts']);
    expect(listViolations([{ path: 'src/filter/x.ts', text: 'const hidden = unit.nested_cycles ?? 0;' }], rule)).toEqual([]);
  });

  it('名單上的檔案照樣放行', () => {
    expect(listViolations([{ path: 'src/layout/depth-frames.ts', text: 'while (current !== undefined) {}' }], findRule('while 迴圈'))).toEqual([]);
  });

  it('測試資料也照樣掃，規則本身的測試檔除外', () => {
    expect(isScanned({ path: 'src/test/depth-fixtures.ts', text: '' })).toBe(true);
    expect(isScanned({ path: 'src/filter/review-depth.test.ts', text: '' })).toBe(true);
    expect(isScanned({ path: 'src/test/graphRules.test.ts', text: '' })).toBe(false);
  });
});

describe('view-data、filter、layout、place、start 和測試資料不自己走圖：節點、線、路徑、上下層都從 ViewData 來', () => {
  const files = sourceFiles().filter(isScanned);

  it('掃描範圍不是空的', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(RULES.map((rule) => [rule.name, rule] as const))('%s：只有名單上的檔案可以', (_name, rule) => {
    expect(listViolations(files, rule)).toEqual([]);
  });

  it.each(RULES.map((rule) => [rule.name, rule] as const))('%s：名單上的檔案真的還用到，用不到就從名單拿掉', (_name, rule) => {
    expect(listStaleAllowances(files, rule)).toEqual([]);
  });
});
