import type { ReviewUnit } from './review-units';
import { isWrittenTable } from './table-impacts';

function describeTables(unit: ReviewUnit): string {
  const written = unit.tables.filter(isWrittenTable).length;

  if (written > 0) {
    return `寫入 ${written} 張表`;
  }

  return unit.tables.length > 0 ? `只讀 ${unit.tables.length} 張表` : '沒碰到資料表';
}

export function describeUnitCaption(unit: ReviewUnit): string {
  return `${unit.title} 會走到 ${unit.changeKeys.length} 個改動，${describeTables(unit)}`;
}

export interface UnitFact {
  text: string;
  tone?: 'write';
}

export function listUnitFacts(unit: ReviewUnit): UnitFact[] {
  if (unit.isTest) {
    return [{ text: '測試路由，不計入' }];
  }

  const tableText = describeTables(unit);
  const tableFact: UnitFact = unit.tables.some(isWrittenTable) ? { text: tableText, tone: 'write' } : { text: tableText };

  return [{ text: `${unit.changeKeys.length} 個改動` }, tableFact];
}
