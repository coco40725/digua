import { describe, expect, it } from 'vitest';
import { sourceFiles } from '../test/sourceFiles';
import { CARD_BORDER, CARD_DIVIDER, CARD_HEADER, CARD_PADDING, FOOTER_LINE, ROW_HEIGHT, measureCardHeight, measureRowCenter } from '../view-data/card-model';

const cardCss = `\n${sourceFiles().find((file) => file.path === 'src/components/card-node.css')?.text ?? ''}`;
const themeCss = sourceFiles().find((file) => file.path === 'src/styles/theme.css')?.text ?? '';

function readRule(selector: string): string {
  const start = cardCss.indexOf(`\n${selector} {`);

  return start < 0 ? '' : cardCss.slice(start, cardCss.indexOf('}', start));
}

function readPixels(selector: string, property: string): number | undefined {
  const value = new RegExp(`\\n\\s*${property}:\\s*([^;]+);`).exec(readRule(selector))?.[1]?.trim() ?? '';
  const resolved = value.replace(/var\(--([\w-]+)\)/g, (_, token: string) => new RegExp(`--${token}:\\s*([^;]+);`).exec(themeCss)?.[1] ?? '');

  return /^\d+px/.test(resolved) ? Number.parseFloat(resolved) : undefined;
}

describe('不是規則：計算細節', () => {
  it('列高、卡片頭、上下留白、外框、分隔線、頁尾行高', () => {
    expect(readPixels('.members li', 'height')).toBe(ROW_HEIGHT);
    expect(readPixels('header', 'height')).toBe(CARD_HEADER);
    expect(readPixels('.members', 'padding')).toBe(CARD_PADDING / 2);
    expect(readPixels('.more.only-row', 'margin')).toBe(CARD_PADDING / 2);
    expect(readPixels('.more', 'height')).toBe(ROW_HEIGHT);
    expect(readPixels('.card', 'border')).toBe(CARD_BORDER);
    expect(readPixels('header + .members,\nheader + .more,\nheader + .footer', 'border-top')).toBe(CARD_DIVIDER);
    expect(readPixels('.footer', 'padding')).toBe(CARD_PADDING);
    expect(readPixels('.footer li', 'line-height')).toBe(FOOTER_LINE);
  });

  it('沒有成員時不畫分隔線，高度只有外框加卡片頭', () => {
    expect(measureCardHeight(0)).toBe(CARD_BORDER * 2 + CARD_HEADER);
    expect(measureCardHeight(2)).toBe(CARD_BORDER * 2 + CARD_HEADER + CARD_DIVIDER + CARD_PADDING + ROW_HEIGHT * 2);
    expect(measureRowCenter(1) - measureRowCenter(0)).toBe(ROW_HEIGHT);
  });
});
