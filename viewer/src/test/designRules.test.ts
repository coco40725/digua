import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import { readScript, sourceFiles, splitVueBlocks, type SourceFile } from './sourceFiles';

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

const HOVER_EVENT = /^(?:@|v-on:)(?:mouseenter|mouseover|mousemove|pointerenter|pointerover|pointermove|node-mouse-enter|node-mouse-move)\b/;
const TAP_OR_FOCUS_EVENT = /^(?:@|v-on:)(?:click|node-click|focus|focusin)\b/;
const CLIPPED_TEXT = /overflow(?:-x)?:\s*(?:hidden|clip)/;
const NO_WRAP = /white-space:\s*nowrap/;
const VISUALLY_HIDDEN = /\bclip(?:-path)?:/;

export function listCssBlocks(style: string): { selector: string; body: string }[] {
  return [...style.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((match) => ({ selector: (match[1] ?? '').trim().replace(/\s+/g, ' '), body: match[2] ?? '' }));
}

export function listTruncatedText(style: string): string[] {
  const ellipsis = [...style.matchAll(/text-overflow:\s*ellipsis|(?:-webkit-)?line-clamp:\s*[^;]+/g)].map((match) => match[0]);
  const clipped = listCssBlocks(style)
    .filter((block) => CLIPPED_TEXT.test(block.body) && NO_WRAP.test(block.body) && !VISUALLY_HIDDEN.test(block.body))
    .map((block) => `${block.selector} { overflow: hidden; white-space: nowrap }`);

  return [...ellipsis, ...clipped];
}

export function listEllipsisStrings(script: string): string[] {
  const texts = [...script.matchAll(/(['"`])((?:(?!\1)[^\n\\]|\\.)*)\1/g)].map((match) => (match[2] ?? '').replace(/\$\{[^}]*\}/g, '{x}'));

  return texts.filter((text) => text.includes('…') || /\.\.\.(?![\w$[({])/.test(text));
}

export function listListEllipsisTranslations(source: string): string[] {
  return [...source.matchAll(/'([^'\n]*)'/g)].map((match) => match[1] ?? '').filter((text) => /(?:[,，、]|\s)…|…[^\s|]|\.\.\./.test(text));
}

export function listOpeningTags(template: string): string[] {
  return [...template.matchAll(/<[A-Za-z][\w.-]*(?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\/?>/g)].map((match) => match[0]);
}

export function listHoverOnlyTags(template: string): string[] {
  return listOpeningTags(template).filter((tag) => {
    const attributes = [...tag.matchAll(/\s([@:\w.-]+)(?==|\s|\/?>)/g)].map((match) => match[1] ?? '');

    return attributes.some((name) => HOVER_EVENT.test(name)) && !attributes.some((name) => TAP_OR_FOCUS_EVENT.test(name));
  }).map((tag) => tag.replace(/\s+/g, ' ').slice(0, 120));
}

export function listHoverOnlyReveals(style: string): string[] {
  return listCssBlocks(style)
    .filter((block) => /:hover/.test(block.selector) && /(?:^|[\s;])(?:opacity|visibility|display)\s*:/.test(block.body))
    .filter((block) => block.selector.split(',').every((selector) => selector.includes(':hover')))
    .map((block) => block.selector);
}

describe('判準本身', () => {
  it('文字被截掉：ellipsis、line-clamp，或同一條規則裡 overflow: hidden 加 nowrap；只給螢幕閱讀器的隱藏字不算', () => {
    expect(listTruncatedText('.a { text-overflow: ellipsis; } .b { -webkit-line-clamp: 2; }')).toEqual(['text-overflow: ellipsis', '-webkit-line-clamp: 2']);
    expect(listTruncatedText('.c { overflow: hidden; white-space: nowrap; }')).toEqual(['.c { overflow: hidden; white-space: nowrap }']);
    expect(listTruncatedText('.sr-only { overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }')).toEqual([]);
    expect(listTruncatedText('.d { overflow: hidden; } .e { white-space: nowrap; }')).toEqual([]);
  });

  it('程式裡的字串不拿「…」或「...」接在被切掉的字後面', () => {
    expect(listEllipsisStrings("const a = `${name.slice(0, 8)}…`; const b = 'ok'; const c = [...list]; const d = `${[...keys][0]}`; const e = 'wait...';")).toEqual(['{x}…', 'wait...']);
  });

  it('翻譯字串的「…」只能接在字後面當「進行中」或輸入提示，不能接在名單、逗號、空白後面', () => {
    expect(listListEllipsisTranslations("a: '讀取中…', b: 'Find a file…', c: 'Reading {name}… | Reading {name}…', d: 'Touches {names}, …', e: '{names} …', f: 'x...', g: 'a…b'")).toEqual(['Touches {names}, …', '{names} …', 'x...', 'a…b']);
  });

  it('滑鼠移進來才有反應的元素，同一個元素也要有 click 或 focus', () => {
    expect(listHoverOnlyTags('<li @mouseenter="a" @mouseleave="b"><td @mouseenter="c" @focus="c"></td><VueFlow\n  @node-mouse-enter="d"\n  @node-click="d"\n/></li>')).toEqual(['<li @mouseenter="a" @mouseleave="b">']);
    expect(listHoverOnlyTags('<div @mousemove="m" @focusin="m"><span @pointerenter="p">')).toEqual(['<span @pointerenter="p">']);
  });

  it(':hover 才顯示的東西，同一條規則要有不靠滑鼠的選擇器', () => {
    expect(listHoverOnlyReveals('.card:hover .x, .card.selected .x { opacity: 1; } .row:hover .y { display: block; } .z:hover { color: red; }')).toEqual(['.row:hover .y']);
  });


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

  it('文字不截斷：不用 ellipsis、line-clamp，也不用 overflow: hidden 加 nowrap 把字切掉', () => {
    const found = files.flatMap((file) => listTruncatedText(readStyle(file)).map((text) => `${file.path}: ${text}`));

    expect(found).toEqual([]);
  });

  it('程式不自己把字串切短再補「…」；翻譯字串的「…」不表示還有沒列出的', () => {
    const fromCode = files.filter((file) => !isTranslation(file)).flatMap((file) => listEllipsisStrings(readScript(file)).map((text) => `${file.path}: ${text}`));
    const fromTemplates = files.flatMap((file) => listEllipsisStrings(readTemplate(file)).map((text) => `${file.path}: ${text}`));
    const fromTranslations = files.filter(isTranslation).flatMap((file) => listListEllipsisTranslations(file.text).map((text) => `${file.path}: ${text}`));

    expect([...fromCode, ...fromTemplates, ...fromTranslations]).toEqual([]);
  });

  it('滑鼠停上去才有的反應，點一下或鍵盤移過去也要有：同一個元素要有 click 或 focus', () => {
    const found = files.flatMap((file) => listHoverOnlyTags(readTemplate(file)).map((tag) => `${file.path}: ${tag}`));

    expect(found).toEqual([]);
  });

  it(':hover 才顯示的東西，選取或鍵盤 focus 時也要顯示', () => {
    const found = files.flatMap((file) => listHoverOnlyReveals(readStyle(file)).map((selector) => `${file.path}: ${selector}`));

    expect(found).toEqual([]);
  });

  it('系統要求減少動態時，全域把 transition 和 animation 歸零', () => {
    const theme = files.find((file) => file.path === THEME_CSS)?.text ?? '';
    const reduced = theme.split('@media (prefers-reduced-motion: reduce)')[1]?.split(/\n}\n/)[0] ?? '';

    expect(reduced).toContain('transition-duration: 0s !important;');
    expect(reduced).toContain('animation-duration: 0s !important;');
  });
});
