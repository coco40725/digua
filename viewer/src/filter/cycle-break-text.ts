import { translate, translatePlural } from '../i18n/translate';
import type { BreakEdge } from '../view-data/architecture';

type NameLookup = (id: string) => string;

export function listCutSiteLines(cut: BreakEdge, memberName: NameLookup): string[] {
  const sites = cut.sites ?? [];
  const siteLines = sites.map((site) => translate('canvas.dependency.cycleBreak.site', {
    path: `${site.path}:${site.line}`,
    kind: translate(`canvas.dependency.cycleBreak.kinds.${site.kind}`),
    from: memberName(site.from),
    to: memberName(site.to),
  }));
  const unlisted = cut.count - sites.length;
  const moreLines = unlisted > 0 ? [translatePlural('canvas.dependency.cycleBreak.more', unlisted)] : [];

  return [translate('canvas.dependency.cycleBreak.cell'), ...siteLines, ...moreLines];
}
