import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import { sourceFiles, splitVueBlocks, type SourceFile } from './sourceFiles';

const THEME_CSS = 'src/styles/theme.css';
const THEME_TOKENS = 'src/layout/theme-tokens.ts';
const ICON_GLYPH = /[←-⇿─-➿⬀-⯿‹›«»•]|\p{Extended_Pictographic}/u;
const SHADOW_PROPERTY = /(?:box-shadow|text-shadow|filter):\s*([^;]+);/g;

interface Found {
  file: string;
  text: string;
}

function readStyle(file: SourceFile): string {
  if (file.path.endsWith('.vue')) return splitVueBlocks(file.text).style;

  return file.path.endsWith('.css') ? file.text : '';
}

const readTemplate = (file: SourceFile) => (file.path.endsWith('.vue') ? splitVueBlocks(file.text).template : '');
const isTranslation = (file: SourceFile) => file.path.startsWith('src/i18n/') && file.path.endsWith('.ts');

function findAll(files: readonly SourceFile[], read: (file: SourceFile) => string, pattern: RegExp): Found[] {
  return files.flatMap((file) => [...read(file).matchAll(pattern)].map((match) => ({ file: file.path, text: match[0].trim().slice(0, 80) })));
}

const formatFound = (found: Found[]) => found.map((entry) => `${entry.file}: ${entry.text}`);

export function splitShadowLayers(value: string): string[] {
  const layers: string[] = [];
  let depth = 0;
  let current = '';

  for (const char of value) {
    depth += Number(char === '(') - Number(char === ')');

    if (char === ',' && depth === 0) {
      layers.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  return [...layers, current.trim()].filter((layer) => layer !== '');
}

export function isBlurredWithoutShadowToken(layer: string): boolean {
  const lengths = layer.replace(/\b(inset|var\([^)]*\))/g, ' ').match(/-?\d*\.?\d+(px)?/g) ?? [];
  const blur = Number.parseFloat(lengths[2] ?? '0');

  return blur > 0 && !layer.includes('var(--shadow)');
}

export function listIconGlyphs(template: string): string[] {
  const textNodes = [...template.matchAll(/>([^<]*)</g)].map((match) => (match[1] ?? '').replace(/\{\{[\s\S]*?\}\}/g, 'x'));

  return textNodes.filter((text) => ICON_GLYPH.test(text.at(0) ?? '') || ICON_GLYPH.test(text.at(-1) ?? '')).map((text) => text.trim());
}

export function listButtonSvgViewBoxes(template: string): string[] {
  const buttons = [...template.matchAll(/<button\b[\s\S]*?<\/button>/g)].map((match) => match[0]);

  return buttons.flatMap((button) => [...button.matchAll(/<svg\b[^>]*viewBox="([^"]*)"/g)].map((match) => match[1] ?? '')).filter((viewBox) => viewBox !== '0 0 16 16');
}

describe('判準本身', () => {
  it('模糊的陰影要用 --shadow；只有外環可以用別的顏色', () => {
    expect(splitShadowLayers('0 0 0 2px var(--accent), 0 6px 18px var(--shadow)')).toEqual(['0 0 0 2px var(--accent)', '0 6px 18px var(--shadow)']);
    expect(isBlurredWithoutShadowToken('0 0 0 2px var(--accent)')).toBe(false);
    expect(isBlurredWithoutShadowToken('0 6px 18px var(--shadow)')).toBe(false);
    expect(isBlurredWithoutShadowToken('0 0 12px var(--accent)')).toBe(true);
    expect(isBlurredWithoutShadowToken('inset 0 0 0 1px var(--accent)')).toBe(false);
  });

  it('箭頭、符號或 emoji 貼著標籤邊界就算拿字當圖示；前後空一格、夾在兩段字中間的是連接詞', () => {
    expect(listIconGlyphs('<a>{{ label }} ↗</a><span>← 回去</span><span>a → b</span><b>x</b> → <b>y</b><i>›</i>')).toEqual(['x ↗', '← 回去', '›']);
  });

  it('按鈕裡的 SVG 只能用 16 單位 viewBox', () => {
    expect(listButtonSvgViewBoxes('<button><svg viewBox="0 0 12 12"></svg></button><span><svg viewBox="0 0 8 8" /></span>')).toEqual(['0 0 12 12']);
  });
});

describe('DESIGN.md：寫成機器擋得住的規則', () => {
  const files = sourceFiles();
  const styled = files.filter((file) => file.path !== THEME_CSS);

  it('顏色只寫在 theme.css 和 theme-tokens.ts，其他地方用 var(--token)', () => {
    const outside = files.filter((file) => file.path !== THEME_CSS && file.path !== THEME_TOKENS);
    const found = [
      ...findAll(outside, (file) => file.text, /#[0-9a-fA-F]{3,8}\b(?![-\w])|\b(?:rgba?|hsla?)\(/g),
      ...findAll(styled, readStyle, /(?:^|[\s:,(])(?:white|black|red|green|blue|orange|yellow|purple|pink|gray|grey)(?=[\s;,)])/g),
    ];

    expect(formatFound(found)).toEqual([]);
  });

  it('字型只能用 --font-ui 或 --font-code（等寬字只走 --font-code）', () => {
    const found = findAll(styled, readStyle, /font-family:\s*([^;]+);/g).filter((entry) => !/font-family:\s*(var\(--font-(ui|code)\)|inherit);/.test(entry.text));

    expect(formatFound(found)).toEqual([]);
  });

  it('不從網路載入字型、樣式、腳本或圖示', () => {
    const remote = /(?:url\(\s*['"]?|@import\s+['"]|\b(?:src|href)=")(?:https?:)?\/\//g;
    const found = [
      ...findAll(files, readStyle, remote),
      ...findAll(files, readTemplate, remote),
      ...[...indexHtml.matchAll(remote)].map((match) => ({ file: 'index.html', text: match[0] })),
    ];

    expect(formatFound(found)).toEqual([]);
  });

  it('不拿文字符號或 emoji 當圖示：畫面文字、CSS content、翻譯字串都不以符號開頭或結尾', () => {
    const fromTemplates = files.flatMap((file) => listIconGlyphs(readTemplate(file)).map((text) => ({ file: file.path, text })));
    const fromCss = findAll(files, readStyle, /content:\s*["'][^"']*["']/g).filter((entry) => ICON_GLYPH.test(entry.text));
    const fromTranslations = findAll(files.filter(isTranslation), (file) => file.text, /'[^'\n]*'/g)
      .filter((entry) => ICON_GLYPH.test(entry.text.slice(1, 2)) || ICON_GLYPH.test(entry.text.slice(-2, -1)));
    const emoji = findAll(files, (file) => file.text, /\p{Extended_Pictographic}/gu);

    expect(formatFound([...fromTemplates, ...fromCss, ...fromTranslations, ...emoji])).toEqual([]);
  });

  it('按鈕上的 SVG 圖示用 16 單位 viewBox', () => {
    const found = files.flatMap((file) => listButtonSvgViewBoxes(readTemplate(file)).map((viewBox) => `${file.path}: ${viewBox}`));

    expect(found).toEqual([]);
  });

  it('陰影只用 --shadow：彩色只能是沒有模糊的外環', () => {
    const found = files.flatMap((file) => [...readStyle(file).matchAll(SHADOW_PROPERTY)]
      .flatMap((match) => splitShadowLayers(match[1] ?? ''))
      .filter((layer) => isBlurredWithoutShadowToken(layer) || /drop-shadow\(/.test(layer))
      .map((layer) => `${file.path}: ${layer}`));

    expect(found).toEqual([]);
  });

  it('選取和目前位置不用單邊色條：亮藍只畫完整外框', () => {
    const found = findAll(files, readStyle, /border-(?:left|right|top|bottom)(?:-color)?:[^;]*var\(--accent\)[^;]*;/g);

    expect(formatFound(found)).toEqual([]);
  });

  it('分區底色只混 4% 以下', () => {
    const theme = files.find((file) => file.path === THEME_CSS)?.text ?? '';
    const tints = [...theme.matchAll(/--(\w+)-bg:\s*color-mix\([^)]*\)\s*(\d+(?:\.\d+)?)%/g)].map((match) => ({ region: match[1] ?? '', percent: Number(match[2]) }));

    expect(tints.map((tint) => tint.region)).toEqual(['frontend', 'backend', 'database', 'external']);
    expect(tints.filter((tint) => tint.percent > 4)).toEqual([]);
  });

  it('系統要求減少動態時，全域把 transition 和 animation 歸零', () => {
    const theme = files.find((file) => file.path === THEME_CSS)?.text ?? '';
    const reduced = theme.split('@media (prefers-reduced-motion: reduce)')[1]?.split(/\n}\n/)[0] ?? '';

    expect(reduced).toContain('transition-duration: 0s !important;');
    expect(reduced).toContain('animation-duration: 0s !important;');
  });
});
