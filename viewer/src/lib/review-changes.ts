import type { EntrypointPath, ReviewChangeKind, SourceLocation, TableImpact, ViewData } from '../view-data/view-data';

export type { ReviewChangeKind } from '../view-data/view-data';

export interface ReviewChange {
  key: string;
  symbolIds: string[];
  name: string;
  kind: ReviewChangeKind;
  location?: SourceLocation;
  entrypoints: EntrypointPath[];
  tables: TableImpact[];
}

export function listReviewChanges(report: ViewData): ReviewChange[] {
  return report.review.changes.map((change) => ({
    key: change.key,
    symbolIds: change.symbol_ids,
    name: change.name,
    kind: change.kind,
    location: change.location,
    entrypoints: change.entrypoints,
    tables: change.tables,
  }));
}
