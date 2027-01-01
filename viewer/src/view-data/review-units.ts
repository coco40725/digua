import { findEdge } from './lookups';
import type { TableImpact, ViewData } from './view-data';
import type { ImpactPath, RawImpactPath } from './raw/impact-path';
import { readRawViewData } from './raw/relations';
import type { ReviewPathData, ReviewUnitData } from './raw/view-data';
import { translate } from '../i18n/translate';

export type { PathHop } from './architecture';
export type { ImpactPath } from './raw/impact-path';

export type UnitKind = 'page' | 'api';

export interface ReviewUnit {
  key: string;
  kind: UnitKind;
  title: string;
  entryKind?: string;
  isTest: boolean;
  changeKeys: string[];
  tables: TableImpact[];
  paths: ImpactPath[];
}

export type ReviewUnits = Record<UnitKind, ReviewUnit[]>;

const SCREEN_PATH_LABEL = translate('shell.reviewUnits.screenPathLabel');

export const SCREEN_PATH_HINT = translate('shell.reviewUnits.screenPathHint');

function toImpactPath(path: ReviewPathData, report: ViewData): RawImpactPath {
  return {
    key: path.key,
    changeKey: path.change_keys[0] ?? '',
    changeKeys: path.change_keys,
    symbolIds: path.symbol_ids,
    names: path.names,
    label: path.kind === 'screen' ? SCREEN_PATH_LABEL : path.label,
    routeKind: path.kind,
    edges: path.edges.flatMap((edgeId) => findEdge(report, edgeId) ?? []),
    cardDepths: path.card_depths,
    anchorCards: path.anchor_cards,
    collapseCards: path.collapse_cards,
    isUnfinished: path.truncated ?? false,
  };
}

function toReviewUnit(unit: ReviewUnitData, report: ViewData): ReviewUnit {
  return {
    key: unit.key,
    kind: unit.kind,
    title: unit.title,
    entryKind: unit.entry_kind,
    isTest: unit.is_test,
    changeKeys: unit.change_keys,
    tables: unit.tables,
    paths: unit.paths.map((path) => toImpactPath(path, report)),
  };
}

export function buildReviewUnits(report: ViewData): ReviewUnits {
  const units = readRawViewData(report).review.units.map((unit) => toReviewUnit(unit, report));

  return {
    page: units.filter((unit) => unit.kind === 'page'),
    api: units.filter((unit) => unit.kind === 'api'),
  };
}

export function countCountedUnits(units: readonly ReviewUnit[]): number {
  return units.filter((unit) => !unit.isTest).length;
}
