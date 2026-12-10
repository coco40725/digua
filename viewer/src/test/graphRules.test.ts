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
      'src/lib/architecture-edges.ts': '點選類別或方法時，把那個類別自己的 uses 畫成線，只看一跳',
      'src/lib/focus-canvas.ts': '局部圖只畫選取的東西和直接相連的類別，只看一跳',
    },
  },
  {
    name: '讀 ViewData 或審查路徑的 edges',
    pattern: /\b(?:report|data|viewData|path)\??\.edges\b/,
    allowed: {
      'src/view-data/lookups.ts': '建邊的 id 查表，列出審查路徑用到的節點',
      'src/lib/review-units.ts': '把路徑上的邊 id 換成 ViewData 的邊',
      'src/lib/review-links.ts': '把勾選路徑上的邊合成畫布的線，不往外找',
    },
  },
  {
    name: '讀架構路徑的 hops',
    pattern: /\.hops\b/,
    allowed: {
      'src/lib/entry-catalog.ts': '把 ViewData 的架構路徑換成清單用的路徑',
      'src/lib/route-columns.ts': '把勾選的路徑一站一站排成欄',
      'src/lib/route-map-marks.ts': '在架構圖上標出勾選路徑經過的卡',
    },
  },
  {
    name: '用佇列或堆疊一層一層往外找',
    pattern: /\.(?:shift|pop)\(\)|while \(\w+\.length(?: > 0)?\)/,
    allowed: {},
  },
  {
    name: 'walk 開頭的函式',
    pattern: /\bfunction walk[A-Z]|\bwalk[A-Z]\w* = /,
    allowed: {},
  },
  {
    name: 'while 迴圈',
    pattern: /\bwhile \(/,
    allowed: {
      'src/lib/depth-frames.ts': '沿著已經算好的 owners 往上找最近的框，只查表',
      'src/lib/unit-groups.ts': '比對路由字串的共同前綴，不碰卡片和線',
    },
  },
];

const RULE_FILES = new Set(['src/test/graphRules.test.ts', 'src/test/codeRules.test.ts']);
const isScanned = (file: SourceFile) => /^src\/(lib|view-data|test)\/.*\.ts$/.test(file.path) && !RULE_FILES.has(file.path);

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
    const file = { path: 'src/lib/route-reach.ts', text: walker };

    expect(listViolations([file], findRule('讀 SystemClass 的 uses'))).toEqual(['src/lib/route-reach.ts']);
    expect(listViolations([file], findRule('用佇列或堆疊一層一層往外找'))).toEqual(['src/lib/route-reach.ts']);
    expect(listViolations([{ path: 'src/lib/x.ts', text: 'function walkPaths() {}' }], findRule('walk 開頭的函式'))).toEqual(['src/lib/x.ts']);
    expect(listViolations([{ path: 'src/lib/x.ts', text: 'while (frontier.length) {}' }], findRule('用佇列或堆疊一層一層往外找'))).toEqual(['src/lib/x.ts']);
    expect(listViolations([{ path: 'src/lib/x.ts', text: 'while (current !== undefined) {}' }], findRule('while 迴圈'))).toEqual(['src/lib/x.ts']);
  });

  it('從 ViewData 的邊自己找鄰居也抓得到；畫布 EdgeModel 的 edges 不算', () => {
    const rule = findRule('讀 ViewData 或審查路徑的 edges');

    expect(listViolations([{ path: 'src/lib/x.ts', text: 'report.edges.filter((edge) => edge.from === id)' }], rule)).toEqual(['src/lib/x.ts']);
    expect(listViolations([{ path: 'src/lib/x.ts', text: 'request.data?.edges' }], rule)).toEqual(['src/lib/x.ts']);
    expect(listViolations([{ path: 'src/lib/x.ts', text: 'structure.edges.map(drawEdge)' }], rule)).toEqual([]);
  });

  it('名單上的檔案照樣放行', () => {
    expect(listViolations([{ path: 'src/lib/depth-frames.ts', text: 'while (current !== undefined) {}' }], findRule('while 迴圈'))).toEqual([]);
  });

  it('測試資料也照樣掃，規則本身的測試檔除外', () => {
    expect(isScanned({ path: 'src/test/depth-fixtures.ts', text: '' })).toBe(true);
    expect(isScanned({ path: 'src/lib/review-depth.test.ts', text: '' })).toBe(true);
    expect(isScanned({ path: 'src/test/graphRules.test.ts', text: '' })).toBe(false);
  });
});

describe('lib、view-data 和測試資料不自己走圖：節點、線、路徑、上下層都從 ViewData 來', () => {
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
