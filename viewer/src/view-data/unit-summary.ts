import { translate, translatePlural } from '../i18n/translate';
import type { ReviewUnit } from './review-units';
import { isWrittenTable } from './table-impacts';

function describeTables(unit: ReviewUnit): string {
  const written = unit.tables.filter(isWrittenTable).length;

  if (written > 0) {
    return translatePlural('shell.unitSummary.writesTables', written);
  }

  return unit.tables.length > 0 ? translatePlural('shell.unitSummary.readsOnly', unit.tables.length) : translate('shell.unitSummary.noTables');
}

export function describeUnitCaption(unit: ReviewUnit): string {
  return translatePlural('shell.unitSummary.caption', unit.changeKeys.length, { title: unit.title, tables: describeTables(unit) });
}

export function describeUnfinishedPaths(unit: ReviewUnit): string | undefined {
  const unfinished = unit.paths.filter((path) => path.isUnfinished).length;

  return unfinished > 0 ? translatePlural('shell.unitSummary.unfinishedPaths', unfinished) : undefined;
}

export interface UnitFact {
  text: string;
}

export function listUnitFacts(unit: ReviewUnit): UnitFact[] {
  if (unit.isTest) {
    return [{ text: translate('shell.unitSummary.testRoute') }];
  }

  return [{ text: translatePlural('shell.unitSummary.changeCount', unit.changeKeys.length) }];
}
