import { translate, translatePlural } from '../i18n/translate';
import { CARD_PADDING, FOOTER_LINE, type CardModel } from '../view-data/card-model';
import type { LayoutGroup } from '../view-data/layout-groups';
import { REGION_LABELS, REGION_ORDER, type Region } from '../view-data/regions';
import { formatDepthKey, isDepthRegion, type DepthView } from '../filter/review-depth';

export interface FrameRequest {
  cards: readonly CardModel[];
  view: DepthView;
  overrides: ReadonlyMap<string, boolean>;
  unitKey: string;
  projectByCard?: ReadonlyMap<string, string>;
}

export interface FramePlan {
  groups: LayoutGroup[];
  cards: CardModel[];
}

const FRAME_LABELS: Partial<Record<Region, 'canvas.frame.files' | 'canvas.frame.classes'>> = { frontend: 'canvas.frame.files', backend: 'canvas.frame.classes' };
const MIN_FRAMED_CHILDREN = 2;

function formatFrameId(ownerId: string): string {
  return `group:frame:${ownerId}`;
}

function groupOwnedCards(cardsById: ReadonlyMap<string, CardModel>, view: DepthView): Map<string, string[]> {
  const ownedByOwner = new Map<string, string[]>();

  view.owners.forEach((owner, child) => {
    if (cardsById.has(owner) && cardsById.has(child)) {
      ownedByOwner.set(owner, [...(ownedByOwner.get(owner) ?? []), child]);
    }
  });

  return ownedByOwner;
}

function isFramed(owner: CardModel, ownedCount: number, request: FrameRequest): boolean {
  const depth = request.view.depths.get(owner.id) ?? 0;
  const isOpenedByHand = isDepthRegion(owner.region) && request.overrides.get(formatDepthKey(owner.region, request.unitKey, owner.id)) === true;

  return depth > 0 && (ownedCount >= MIN_FRAMED_CHILDREN || (isOpenedByHand && ownedCount > 0));
}

function findFramedAncestor(cardId: string | undefined, framed: ReadonlySet<string>, view: DepthView): string | undefined {
  const passed = new Set<string>();
  let current = cardId;

  while (current !== undefined && !framed.has(current) && !passed.has(current)) {
    passed.add(current);
    current = view.owners.get(current);
  }

  return current !== undefined && framed.has(current) ? current : undefined;
}

function isOnFrameLoop(owner: string, parentFrames: ReadonlyMap<string, string | undefined>): boolean {
  const passed = new Set<string>([owner]);
  let current = parentFrames.get(owner);

  while (current !== undefined && !passed.has(current)) {
    passed.add(current);
    current = parentFrames.get(current);
  }

  return current === owner;
}

function mapParentFrames(framed: ReadonlySet<string>, view: DepthView): Map<string, string | undefined> {
  const parentFrames = new Map([...framed].map((owner) => [owner, findFramedAncestor(view.owners.get(owner), framed, view)]));

  for (const owner of framed) {
    if (isOnFrameLoop(owner, parentFrames)) {
      parentFrames.set(owner, undefined);
    }
  }

  return parentFrames;
}

function createFrame(owner: CardModel, ownedCount: number): LayoutGroup {
  return {
    id: formatFrameId(owner.id),
    region: owner.region,
    label: translatePlural(FRAME_LABELS[owner.region] ?? 'canvas.frame.generic', ownedCount, { owner: owner.title }),
    hint: translate('canvas.frame.hint', { owner: owner.title }),
    level: 1,
    depthKey: owner.depthToggle?.key,
    anchorId: owner.id,
    children: [],
  };
}

function createProjectGroup(region: Region, project: string): LayoutGroup {
  return { id: `group:project:${region}:${project}`, region, label: project, hint: translate('canvas.frame.project', { project }), level: 1, children: [] };
}

function findProjectGroup(cardId: string, regionGroup: LayoutGroup, request: FrameRequest, projectGroups: Map<string, LayoutGroup>): LayoutGroup {
  const project = request.projectByCard?.get(cardId);

  if (project === undefined) {
    return regionGroup;
  }

  const key = `${regionGroup.region}|${project}`;
  const known = projectGroups.get(key);

  if (known !== undefined) {
    return known;
  }

  const created = createProjectGroup(regionGroup.region, project);

  projectGroups.set(key, created);
  regionGroup.children.push(created);

  return created;
}

function applyLevels(group: LayoutGroup, level: number): LayoutGroup {
  return { ...group, level, children: group.children.map((child) => (typeof child === 'string' ? child : applyLevels(child, level + 1))) };
}

function markSharedCard(card: CardModel, view: DepthView, cardsById: ReadonlyMap<string, CardModel>): CardModel {
  const others = (view.sharedOwners.get(card.id) ?? []).map((owner) => cardsById.get(owner)?.title ?? owner);

  if (others.length === 0) {
    return card;
  }

  const addedHeight = FOOTER_LINE + (card.footer.length === 0 ? CARD_PADDING * 2 : 0);

  return { ...card, footer: [...card.footer, translate('canvas.frame.sharedWith', { names: others.join(translate('canvas.listSeparator')) })], height: card.height + addedHeight };
}

export function buildDepthFrames(request: FrameRequest): FramePlan {
  const cardsById = new Map(request.cards.map((card) => [card.id, card]));
  const ownedByOwner = groupOwnedCards(cardsById, request.view);
  const framed = new Set([...ownedByOwner].filter(([owner, owned]) => {
    const ownerCard = cardsById.get(owner);

    return ownerCard !== undefined && isFramed(ownerCard, owned.length, request);
  }).map(([owner]) => owner));
  const regionGroups = new Map(REGION_ORDER.map((region): [string, LayoutGroup] => [region, { id: `group:${region}`, region, label: REGION_LABELS[region], level: 0, children: [] }]));
  const frames = new Map([...framed].flatMap((owner) => {
    const ownerCard = cardsById.get(owner);

    return ownerCard === undefined ? [] : [[owner, createFrame(ownerCard, ownedByOwner.get(owner)?.length ?? 0)] as const];
  }));
  const projectGroups = new Map<string, LayoutGroup>();
  const findContainer = (ancestor: string | undefined, region: Region, cardId: string) => {
    const framedAncestor = findFramedAncestor(ancestor, framed, request.view);
    const frame = framedAncestor === undefined ? undefined : frames.get(framedAncestor);
    const regionGroup = regionGroups.get(region);

    return frame ?? (regionGroup && findProjectGroup(cardId, regionGroup, request, projectGroups));
  };

  for (const card of request.cards) {
    findContainer(framed.has(card.id) ? card.id : request.view.owners.get(card.id), card.region, card.id)?.children.push(card.id);
  }

  const parentFrames = mapParentFrames(framed, request.view);

  for (const [owner, frame] of frames) {
    (frames.get(parentFrames.get(owner) ?? '') ?? findContainer(undefined, frame.region, owner))?.children.push(frame);
  }

  const cards = request.cards.map((card) => {
    const marked = markSharedCard(card, request.view, cardsById);

    return framed.has(card.id) ? { ...marked, depthToggle: undefined } : marked;
  });

  return { groups: REGION_ORDER.flatMap((region) => regionGroups.get(region) ?? []).map((group) => applyLevels(group, 0)), cards };
}
