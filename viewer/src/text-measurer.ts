import { provideTextMeasurer, type TextFont } from './layout/card-width';

const FONT_VARIABLES: Record<TextFont, string> = { ui: '--font-ui', code: '--font-code' };

function readFontFamily(font: TextFont): string {
  return getComputedStyle(document.documentElement).getPropertyValue(FONT_VARIABLES[font]).trim();
}

export function provideCanvasTextMeasurer(): void {
  const context = document.createElement('canvas').getContext('2d');

  if (context === null) {
    return;
  }

  const families: Partial<Record<TextFont, string>> = {};

  provideTextMeasurer((text, fontSize, font) => {
    families[font] ??= readFontFamily(font);

    if (families[font] === '') {
      return undefined;
    }

    context.font = `${fontSize}px ${families[font]}`;

    return context.measureText(text).width;
  });
}
