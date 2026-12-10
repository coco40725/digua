import { translate, translatePlural } from '../i18n/translate';
import type { BreakEdge, CycleBreak } from '../view-data/architecture';

type NameLookup = (id: string) => string;

const readFileName = (path: string) => path.split('/').at(-1) ?? path;

function describeCutPlace(cut: BreakEdge): string {
  const site = cut.sites?.[0];

  return cut.count === 1 && site !== undefined ? `${readFileName(site.path)}:${site.line}` : translatePlural('canvas.dependency.cycleBreak.count', cut.count);
}

function describeCutEdge(cut: BreakEdge, unitName: NameLookup): string {
  return translate('canvas.dependency.cycleBreak.edge', { from: unitName(cut.from), to: unitName(cut.to), where: describeCutPlace(cut) });
}

export function describeCycleBreak(cycleBreak: CycleBreak, unitName: NameLookup): string {
  const edges = cycleBreak.edges.map((cut) => describeCutEdge(cut, unitName)).join(translate('canvas.listSeparator'));
  const key = cycleBreak.exact ? 'canvas.dependency.cycleBreak.exact' : 'canvas.dependency.cycleBreak.greedy';

  return translatePlural(key, cycleBreak.references, { edges });
}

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
