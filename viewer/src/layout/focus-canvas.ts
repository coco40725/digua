import { translate } from '../i18n/translate';
import { mapClassImplementations } from '../view-data/class-implementations';
import { mapClassLineage } from '../view-data/class-lineage';
import { describeDispatchEdge, describeRegistration } from '../view-data/dispatch-edges';
import { classifyMember } from '../view-data/card-icons';
import { measureCardHeight, type CardModel, type CardRow, type EdgeModel } from '../view-data/card-model';
import type { LayoutGroup, LayoutStructure } from '../view-data/layout-groups';
import { extractFolder, formatSignature } from '../view-data/member-text';
import { REGION_LABELS, REGION_ORDER, type Region } from '../view-data/regions';
import type { SystemClass, SystemProject, SystemUse } from '../view-data/architecture';
import { listClassUses } from '../view-data/class-uses';
import type { ViewData } from '../view-data/view-data';
import { describeTableTag } from '../view-data/table-databases';
import { classifyExternalRegion, describeServiceDetail, EXTERNAL_PREFIX, EXTERNAL_TAGS, listServiceCalls } from '../view-data/external-services';
import { listMapProjects } from '../view-data/map-projects';

export interface FocusRequest {
  report: ViewData;
  starts: ReadonlyMap<string, string>;
  expandedCards: ReadonlySet<string>;
  shown?: ReadonlySet<string>;
}

interface PlacedClass {
  project: SystemProject;
  folder: string;
  cls: SystemClass;
}

interface FocusUse {
  from: PlacedClass;
  use: SystemUse;
}

interface FocusIndex {
  classesByKey: Map<string, PlacedClass>;
  usesByTarget: Map<string, FocusUse[]>;
}

const CLASS_PREFIX = 'class:';
const TABLE_PREFIX = 'table:';
const indexCache = new WeakMap<ViewData, FocusIndex>();

function describeFolder(project: SystemProject, moduleName: string, cls: SystemClass): string {
  return project.region === 'frontend' ? (extractFolder(cls.path) ?? project.name) : moduleName;
}

function findInnerFolder(folder: string, name: string): string | undefined {
  if (folder === name || folder.endsWith(`/${name}`)) {
    return '';
  }

  const marker = [`${name}/`, `${name}.`].find((prefix) => folder.startsWith(prefix));

  if (marker !== undefined) {
    return folder.slice(marker.length);
  }

  const index = folder.indexOf(`/${name}/`);

  return index < 0 ? undefined : folder.slice(index + name.length + 2);
}

export function describeFrameLabel(project: Pick<SystemProject, 'name'>, folder: string): string {
  const inner = findInnerFolder(folder, project.name) ?? folder;

  return inner === '' ? project.name : `${project.name} › ${inner}`;
}

function mapFocusIndex(report: ViewData): FocusIndex {
  const known = indexCache.get(report);

  if (known !== undefined) {
    return known;
  }

  const classesByKey = new Map<string, PlacedClass>();
  const usesByTarget = new Map<string, FocusUse[]>();

  for (const project of listMapProjects(report)) {
    for (const module of project.modules) {
      module.classes.forEach((cls) => classesByKey.set(cls.key, { project, folder: describeFolder(project, module.name, cls), cls }));
    }
  }

  for (const placed of classesByKey.values()) {
    listClassUses(placed.cls).forEach((use) => usesByTarget.set(use.target, [...(usesByTarget.get(use.target) ?? []), { from: placed, use }]));
  }

  const index = { classesByKey, usesByTarget };

  indexCache.set(report, index);

  return index;
}

function readClassStart(startId: string): { classKey: string; member?: string } | undefined {
  if (startId.startsWith(CLASS_PREFIX)) {
    return { classKey: startId.slice(CLASS_PREFIX.length) };
  }

  const separator = startId.indexOf('#');

  return separator > 0 && !/^(table|external|module|project|col):/.test(startId) ? { classKey: startId.slice(0, separator), member: startId.slice(separator + 1) } : undefined;
}

function collectStartUses(startId: string, index: FocusIndex): FocusUse[] {
  const classStart = readClassStart(startId);

  if (classStart === undefined) {
    return index.usesByTarget.get(startId) ?? [];
  }

  const placed = index.classesByKey.get(classStart.classKey);
  const outgoing = (placed === undefined ? [] : listClassUses(placed.cls)).filter((use) => classStart.member === undefined || use.member === classStart.member).map((use) => ({ from: placed as PlacedClass, use }));
  const incoming = (index.usesByTarget.get(`${CLASS_PREFIX}${classStart.classKey}`) ?? []).filter((entry) => classStart.member === undefined || entry.use.target_member === classStart.member);

  return [...outgoing, ...incoming];
}

function listMemberRows(placed: PlacedClass, involved: ReadonlySet<string>, expanded: boolean, notes: ReadonlyMap<string, string>): { memberRows: CardRow[]; hidden: number } {
  const members = expanded ? placed.cls.members : placed.cls.members.filter((member) => involved.has(member));
  const memberRows = members.map((member): CardRow => {
    const signature = placed.cls.member_signatures?.[member];
    const id = `${placed.cls.key}#${member}`;

    return { id, label: member, note: notes.get(id) ?? '', tone: 'plain', dimmed: false, icon: classifyMember({ name: member, region: placed.project.region, signature }), signature: formatSignature(signature) };
  });

  return { memberRows, hidden: placed.cls.members.length - members.length };
}

function describeMoreLabel(placed: PlacedClass, involved: ReadonlySet<string>, expanded: boolean, hidden: number): string | undefined {
  if (expanded) {
    return placed.cls.members.length > involved.size ? translate('canvas.more.showUsed') : undefined;
  }

  return hidden > 0 ? translate('canvas.more.others', { count: hidden }) : undefined;
}

function classifyClassKind(placed: PlacedClass): 'file' | 'interface' | 'class' {
  if (placed.project.region === 'frontend') {
    return 'file';
  }

  return /^I[A-Z]/.test(placed.cls.name) ? 'interface' : 'class';
}

const TAGS_BY_KIND = { file: translate('canvas.tag.file'), interface: translate('canvas.tag.interface'), class: translate('canvas.tag.class') };

function describeCardLocation(placed: PlacedClass): string | undefined {
  const folder = extractFolder(placed.cls.path);

  return folder === placed.folder ? undefined : folder;
}

function buildClassCard(placed: PlacedClass, involved: ReadonlySet<string>, request: FocusRequest, footer: readonly string[]): CardModel {
  const id = `${CLASS_PREFIX}${placed.cls.key}`;
  const expanded = request.expandedCards.has(id);
  const { memberRows, hidden } = listMemberRows(placed, involved, expanded, mapClassImplementations(request.report).noteByMember);
  const moreLabel = describeMoreLabel(placed, involved, expanded, hidden);
  const kind = classifyClassKind(placed);

  return {
    id, kind, title: placed.cls.name, tag: TAGS_BY_KIND[kind], detail: placed.cls.path.split('/').at(-1) ?? placed.cls.path,
    location: describeCardLocation(placed), lineage: mapClassLineage(request.report).get(placed.cls.key), region: placed.project.region, members: memberRows, footer: [...footer], changed: false, dimmed: false, dashed: false,
    expandable: moreLabel !== undefined, expanded, moreLabel, x: 0, y: 0, height: measureCardHeight(memberRows.length + (moreLabel ? 1 : 0), footer.length),
  };
}

function buildTargetCard(target: string, report: ViewData): CardModel {
  if (target.startsWith(TABLE_PREFIX)) {
    return { id: target, kind: 'table', title: target.slice(TABLE_PREFIX.length), tag: describeTableTag(report, target.slice(TABLE_PREFIX.length)), detail: '', region: 'database', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(0) };
  }

  const service = target.slice(EXTERNAL_PREFIX.length);
  const calls = listServiceCalls(report, service);

  return { id: target, kind: 'external', title: service, tag: EXTERNAL_TAGS[calls[0]?.kind ?? 'http'], detail: describeServiceDetail(calls), region: classifyExternalRegion(calls[0]?.kind), members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(0) };
}

function listRegistrationsByTarget(uses: readonly FocusUse[]): Map<string, string[]> {
  const registrationsByTarget = new Map<string, string[]>();

  for (const { use } of uses.filter((entry) => entry.use.kind === 'runs' && entry.use.registration !== undefined)) {
    const label = describeRegistration(use.registration!);
    const known = registrationsByTarget.get(use.target) ?? [];

    registrationsByTarget.set(use.target, known.includes(label) ? known : [...known, label]);
  }

  return registrationsByTarget;
}

function classifyUseEdge(use: SystemUse): string {
  if (use.target.startsWith(EXTERNAL_PREFIX)) {
    return 'external';
  }

  return use.structural === true ? 'references' : use.kind;
}

function buildUseEdge(entry: FocusUse, cards: ReadonlyMap<string, CardModel>): EdgeModel | undefined {
  const source = `${CLASS_PREFIX}${entry.from.cls.key}`;
  const targetClass = entry.use.target.startsWith(CLASS_PREFIX) ? entry.use.target.slice(CLASS_PREFIX.length) : undefined;
  const sourceRow = entry.use.member === undefined ? undefined : `${entry.from.cls.key}#${entry.use.member}`;
  const targetRow = targetClass === undefined || entry.use.target_member === undefined ? undefined : `${targetClass}#${entry.use.target_member}`;
  const hasRow = (cardId: string, rowId: string | undefined) => rowId !== undefined && cards.get(cardId)?.members.some((row) => row.id === rowId) === true;

  if (!cards.has(source) || !cards.has(entry.use.target) || source === entry.use.target) {
    return undefined;
  }

  const sourceHandle = hasRow(source, sourceRow) ? `out:${sourceRow}` : 'out';
  const targetHandle = hasRow(entry.use.target, targetRow) ? `in:${targetRow}` : 'in';
  const kind = classifyUseEdge(entry.use);

  return { id: `${source}|${sourceHandle}>${entry.use.target}|${targetHandle}|${kind}`, source, target: entry.use.target, sourceHandle, targetHandle, kind, focused: false, dimmed: false, indirect: false, label: describeDispatchEdge(kind) };
}

function buildGroups(cards: readonly CardModel[], placedById: ReadonlyMap<string, PlacedClass>): LayoutGroup[] {
  const framesByKey = new Map<string, LayoutGroup>();

  return REGION_ORDER.flatMap((region: Region) => {
    const regionCards = cards.filter((card) => card.region === region);
    const children = regionCards.flatMap((card): (LayoutGroup | string)[] => {
      const placed = placedById.get(card.id);

      if (placed === undefined) {
        return [card.id];
      }

      const key = `group:focus:${placed.project.name}|${placed.folder}`;
      const known = framesByKey.get(key);

      if (known !== undefined) {
        known.children.push(card.id);

        return [];
      }

      const frame: LayoutGroup = { id: key, region, label: describeFrameLabel(placed.project, placed.folder), hint: placed.project.path, level: 1, children: [card.id] };

      framesByKey.set(key, frame);

      return [frame];
    });

    return children.length === 0 ? [] : [{ id: `group:${region}`, region, label: REGION_LABELS[region], level: 0, children }];
  });
}

class FocusNodes {
  readonly placedById = new Map<string, PlacedClass>();
  readonly involvedByClass = new Map<string, Set<string>>();
  readonly targets = new Set<string>();

  addClass(placed: PlacedClass, member: string | undefined): void {
    this.placedById.set(`${CLASS_PREFIX}${placed.cls.key}`, placed);

    if (member !== undefined) {
      this.involvedByClass.set(placed.cls.key, new Set([...(this.involvedByClass.get(placed.cls.key) ?? []), member]));
    }
  }

  addStart(startId: string, index: FocusIndex): void {
    const classStart = readClassStart(startId);
    const placed = classStart === undefined ? undefined : index.classesByKey.get(classStart.classKey);

    if (placed !== undefined) {
      this.addClass(placed, classStart?.member);
    } else if (/^(table|external):/.test(startId)) {
      this.targets.add(startId);
    }
  }

  addUse(entry: FocusUse, index: FocusIndex): void {
    const targetClass = entry.use.target.startsWith(CLASS_PREFIX) ? index.classesByKey.get(entry.use.target.slice(CLASS_PREFIX.length)) : undefined;

    this.addClass(entry.from, entry.use.member);

    if (targetClass === undefined) {
      this.targets.add(entry.use.target);
    } else {
      this.addClass(targetClass, entry.use.target_member);
    }
  }
}

function collectNeighborUses(request: FocusRequest, index: FocusIndex, nodes: FocusNodes): FocusUse[] {
  const uses = [...request.starts].filter(([, direction]) => direction !== 'hidden').flatMap(([startId]) => collectStartUses(startId, index));

  uses.forEach((entry) => nodes.addUse(entry, index));

  return uses;
}

function isShownEnd(nodes: FocusNodes, classKey: string, member: string | undefined): boolean {
  const involved = nodes.involvedByClass.get(classKey);

  return member === undefined || involved === undefined || involved.has(member);
}

function isShownUse(placed: PlacedClass, use: SystemUse, nodes: FocusNodes): boolean {
  const targetClass = use.target.startsWith(CLASS_PREFIX) ? use.target.slice(CLASS_PREFIX.length) : undefined;
  const isTargetShown = targetClass === undefined ? nodes.targets.has(use.target) : nodes.placedById.has(use.target) && isShownEnd(nodes, targetClass, use.target_member);

  return isTargetShown && isShownEnd(nodes, placed.cls.key, use.member);
}

function collectShownUses(shown: ReadonlySet<string>, index: FocusIndex, nodes: FocusNodes): FocusUse[] {
  shown.forEach((shownId) => nodes.addStart(shownId, index));

  return [...nodes.placedById.values()].flatMap((placed) => listClassUses(placed.cls).filter((use) => isShownUse(placed, use, nodes)).map((use) => ({ from: placed, use })));
}

export function buildFocusStructure(request: FocusRequest): LayoutStructure {
  const index = mapFocusIndex(request.report);
  const nodes = new FocusNodes();

  [...request.starts.keys()].forEach((startId) => nodes.addStart(startId, index));

  const uses = request.shown === undefined ? collectNeighborUses(request, index, nodes) : collectShownUses(request.shown, index, nodes);
  const registrations = listRegistrationsByTarget(uses);
  const classCards = [...nodes.placedById.values()].map((placed) => buildClassCard(placed, nodes.involvedByClass.get(placed.cls.key) ?? new Set(), request, registrations.get(`${CLASS_PREFIX}${placed.cls.key}`) ?? []));
  const cards = [...classCards, ...[...nodes.targets].map((target) => buildTargetCard(target, request.report))];
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  const edges = [...new Map(uses.flatMap((entry) => buildUseEdge(entry, cardsById) ?? []).map((edge) => [edge.id, edge])).values()];

  return { groups: buildGroups(cards, nodes.placedById), cards, edges };
}
