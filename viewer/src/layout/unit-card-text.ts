import { translate, translatePlural } from '../i18n/translate';
import { describeKindSummary, formatUnitName } from '../filter/unit-facts';
import type { CycleLinks } from '../filter/dependency-level';
import type { DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { countWrappedLines } from './card-width';

export interface UnitCardSource {
  unit: DependencyUnit;
  cycleLinks?: CycleLinks;
  outside?: boolean;
  parentName?: string;
}

export interface UnitCardText {
  title: string;
  subline: string;
  kinds: string;
}

const CARD_INNER = 232 - 2 * 14 - 2;
const GO_ICON = 14 + 8;
const TITLE = { size: 16, line: 22.4 };
const NOTE = { size: 13, line: 19.5 };
const KINDS = { size: 11, line: 14 };

function describeSize(unit: DependencyUnit): string {
  const count = unit.class_count ?? 0;

  return unit.region === 'frontend' ? translatePlural('canvas.folder.files', count) : translatePlural('canvas.folder.classes', count);
}

function describeSubline(source: UnitCardSource): string {
  if (source.outside === true) {
    return source.parentName === undefined ? translate('canvas.dependency.outsideRoot') : translate('canvas.dependency.outside', { parent: source.parentName });
  }

  if (source.unit.kind === 'class') {
    return translate('canvas.dependency.focusHint');
  }

  const size = describeSize(source.unit);

  return source.cycleLinks === undefined ? size : `${translate('canvas.dependency.cycleLinks', { ...source.cycleLinks })} · ${size}`;
}

export function describeUnitCard(source: UnitCardSource, detailed: boolean): UnitCardText {
  const showsFacts = detailed && source.unit.kind !== 'class';

  return {
    title: showsFacts ? formatUnitName(source.unit) : source.unit.name,
    subline: describeSubline(source),
    kinds: showsFacts ? describeKindSummary(source.unit) : '',
  };
}

function measureUnitTextHeight(text: UnitCardText): number {
  const titleLines = countWrappedLines(text.title, CARD_INNER - GO_ICON, TITLE.size * 1.06, 'ui');
  const sublineLines = countWrappedLines(text.subline, CARD_INNER, NOTE.size, 'ui');
  const kindsLines = text.kinds === '' ? 1 : countWrappedLines(text.kinds, CARD_INNER, KINDS.size, 'code');

  return (titleLines - 1) * TITLE.line + (sublineLines - 1) * NOTE.line + (kindsLines - 1) * KINDS.line;
}

const TABLE_PREVIEW = 2;

export function describeExternalSubline(group: ExternalGroup): string {
  const count = group.members.length;
  const separator = translate('canvas.listSeparator');

  if (group.kind !== 'database') {
    return translate('canvas.dependency.external.listed', { label: translatePlural('canvas.dependency.external.services', count), names: group.members.join(separator) });
  }

  const tables = translatePlural('canvas.dependency.external.tables', count);
  const preview = group.members.slice(0, TABLE_PREVIEW).join(separator);
  const hidden = count - TABLE_PREVIEW;

  if (preview === '') {
    return tables;
  }

  const names = hidden > 0 ? `${preview}${separator}${translatePlural('canvas.dependency.external.moreTables', hidden)}` : preview;

  return translate('canvas.dependency.external.listed', { label: tables, names });
}

export function measureExternalExtraHeight(group: ExternalGroup): number {
  return Math.ceil((countWrappedLines(describeExternalSubline(group), CARD_INNER, NOTE.size, 'ui') - 1) * NOTE.line);
}

export function measureUnitsExtraHeight(sources: readonly UnitCardSource[], detailed: boolean): number {
  return Math.ceil(Math.max(0, ...sources.map((source) => measureUnitTextHeight(describeUnitCard(source, detailed)))));
}
