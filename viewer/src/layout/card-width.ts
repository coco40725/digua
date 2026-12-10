import { translate } from '../i18n/translate';
import { KIND_WORDS } from '../view-data/card-icons';
import { CARD_WIDTH, type CardModel, type CardRow } from '../view-data/card-model';
import { isRouteText, splitAtWordBreaks } from './code-text';

export type TextFont = 'ui' | 'code';

const SIDE_PADDING = 14 * 2;
const BORDER = 1 * 2;
const GAP = 8;
const ICON = 60;
const DETAILS_BUTTON = 22;
const SIGNATURE_PULL = 4;
const TITLE_SIZE = 16;
const TITLE_WEIGHT = 1.06;
const ROW_SIZE = 14;
const NOTE_SIZE = 13;
const SIGNATURE_SIZE = 12;
const STRUCTURE_TOGGLE_TEXT = `${translate('canvas.card.fullStructure')} →`;
const SAFETY = 1.06;
const CODE_ADVANCE = 0.62;
const NARROW_UI = new Set([...'ijlI|!.,:;\'`']);
const SLIM_UI = new Set([...'frt()[]{} -']);
const WIDE_UI = new Set([...'mwMW@%']);

function isWideCharacter(codePoint: number): boolean {
  return codePoint >= 0x2e80 || (codePoint >= 0x1100 && codePoint <= 0x115f);
}

function measureUiCharacter(character: string): number {
  if (NARROW_UI.has(character)) {
    return 0.28;
  }

  if (SLIM_UI.has(character)) {
    return 0.36;
  }

  if (WIDE_UI.has(character)) {
    return 0.88;
  }

  return character >= 'A' && character <= 'Z' ? 0.66 : 0.56;
}

function measureCharacter(character: string, font: TextFont): number {
  if (isWideCharacter(character.codePointAt(0) ?? 0)) {
    return 1;
  }

  return font === 'code' ? CODE_ADVANCE : measureUiCharacter(character);
}

export function measureTextWidth(text: string, fontSize: number, font: TextFont): number {
  return [...text].reduce((width, character) => width + measureCharacter(character, font), 0) * fontSize * SAFETY;
}

type TextMeasurer = (text: string, fontSize: number, font: TextFont) => number | undefined;

let measureInBrowser: TextMeasurer = () => undefined;

export function provideTextMeasurer(measurer: TextMeasurer): void {
  measureInBrowser = measurer;
}

export function measureRenderedWidth(text: string, fontSize: number, font: TextFont): number {
  return measureInBrowser(text, fontSize, font) ?? measureTextWidth(text, fontSize, font);
}

function splitWrapTokens(text: string): string[] {
  return text.split(/(?<=\s)/).flatMap((word) => splitAtWordBreaks(word));
}

export function countWrappedLines(text: string, width: number, fontSize: number, font: TextFont): number {
  let lines = 1;
  let used = 0;

  for (const token of splitWrapTokens(text)) {
    const tokenWidth = measureTextWidth(token.trimEnd(), fontSize, font);

    if (used > 0 && used + tokenWidth > width) {
      lines += 1;
      used = 0;
    }

    lines += Math.max(0, Math.ceil(tokenWidth / width) - 1);
    used = tokenWidth > width ? tokenWidth % width : used + measureTextWidth(token, fontSize, font);
  }

  return lines;
}

function measureRowWidth(row: CardRow): number {
  const label = measureTextWidth(row.label, ROW_SIZE, 'ui');
  const signature = row.signature ? GAP - SIGNATURE_PULL + measureTextWidth(row.signature, SIGNATURE_SIZE, 'code') : 0;
  const note = row.note ? GAP + measureTextWidth(row.note, NOTE_SIZE, 'ui') : 0;

  return SIDE_PADDING + ICON + GAP + label + signature + note + GAP + DETAILS_BUTTON;
}

function measureTitleWidth(card: CardModel): number {
  const title = measureTextWidth(card.title, TITLE_SIZE, isRouteText(card.title) ? 'code' : 'ui') * TITLE_WEIGHT;
  const toggle = card.structure === 'closed' || card.structure === 'open' ? GAP + measureTextWidth(STRUCTURE_TOGGLE_TEXT, NOTE_SIZE, 'ui') : 0;

  return SIDE_PADDING + title + GAP + DETAILS_BUTTON + toggle;
}

function readSubline(card: CardModel): string {
  return card.location ?? (card.detail === card.title ? '' : card.detail);
}

function measureNoteLine(text: string): number {
  return SIDE_PADDING + measureTextWidth(text, NOTE_SIZE, isRouteText(text) ? 'code' : 'ui');
}

const KIND_WORD_SIZE = 11;
const KIND_WORD_GAP = 6;

function measureSubline(card: CardModel): number {
  const subline = readSubline(card);
  const kindWord = card.detailKind && subline ? measureTextWidth(KIND_WORDS[card.detailKind], KIND_WORD_SIZE, 'code') + KIND_WORD_GAP : 0;

  const lineage = card.lineage ? measureTextWidth(` · ${card.lineage}`, NOTE_SIZE, 'code') : 0;

  return measureNoteLine(subline) + kindWord + lineage;
}

export function measureCardWidth(card: CardModel, minimumWidth = CARD_WIDTH): number {
  const widths = [measureTitleWidth(card), measureSubline(card), ...card.members.map(measureRowWidth), ...card.footer.map(measureNoteLine)];

  return Math.max(minimumWidth, Math.ceil(Math.max(...widths) + BORDER));
}

export function readCardWidth(card: CardModel): number {
  return card.width ?? measureCardWidth(card);
}
