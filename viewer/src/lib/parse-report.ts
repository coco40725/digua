import type { ImpactReport } from './report-model';

export function parseReport(json: string): ImpactReport {
  return JSON.parse(json) as ImpactReport;
}
