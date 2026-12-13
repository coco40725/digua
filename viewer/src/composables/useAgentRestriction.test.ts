import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { AgentFocusPlan } from '../filter/agent-focus-plan';
import type { CanvasTab } from '../filter/canvas-tabs';
import type { AgentFocus } from '../view-data/agent-focus';
import type { PlaceRules, ReportMode } from '../place/place';
import { useAgentRestriction } from './useAgentRestriction';
import { useCanvasNavigation } from './useCanvasNavigation';
import { usePlace } from './usePlace';
import { buildPlaceNumbers } from '../place/place-rules';
import { createViewData } from '../test/view-data-fixtures';

const ORDER_AUDIT = 'class:cs:Shop.Api.Orders.OrderAudit';
const CREATED_AT: Readonly<Record<string, string>> = { first: '2026-12-10T08:00:01Z', second: '2026-12-10T08:00:02Z', nothing: '2026-12-10T08:00:03Z', 'order-audit': '2026-12-10T08:00:04Z' };
const focusNamed = (name: string) => ({ name, created_at: CREATED_AT[name] ?? name }) as AgentFocus;
const plan: AgentFocusPlan = { starts: new Map([[ORDER_AUDIT, 'both']]), expandedCards: new Set([ORDER_AUDIT]), shown: new Set([ORDER_AUDIT, 'table:shop.orders']), primaryCardId: ORDER_AUDIT };

function createRules(mode: ReportMode): PlaceRules {
  return {
    modes: mode === 'review' ? ['review', 'architecture'] : ['architecture'],
    kinds: ['page', 'api'],
    units: { page: new Set(), api: new Set() },
    firstUnits: { page: undefined, api: undefined },
    scopes: new Set(),
    denseScopes: new Set<string>(),
    numbers: buildPlaceNumbers(createViewData({}), { page: [], api: [] }),
  };
}

function setUp(mode: ReportMode = 'architecture') {
  const set = effectScope().run(() => {
    const place = usePlace(createRules(mode));
    const navigation = useCanvasNavigation(place);
    const canvasTab = ref<CanvasTab>('map');
    const appliedCardIds: (string | undefined)[] = [];

    return {
      place,
      navigation,
      canvasTab,
      appliedCardIds,
      agent: useAgentRestriction({ ...navigation, place, canvasTab, onApplied: (cardId) => appliedCardIds.push(cardId) }),
    };
  });

  if (set === undefined) {
    throw new Error('the effect scope did not run');
  }

  return set;
}

describe('agent 寫的聚焦怎麼放進局部圖', () => {
  it('聚焦一到就換起點、只畫列出的卡、關掉資料庫頁並自動對焦主卡片', () => {
    const { navigation, canvasTab, appliedCardIds, agent } = setUp();

    navigation.openSchema('shop.orders');
    agent.applyAgentFocus(focusNamed('order-audit'), plan);

    expect([...navigation.traceStarts.value]).toEqual([[ORDER_AUDIT, 'both']]);
    expect(agent.agentShown.value).toBe(plan.shown);
    expect(agent.focusExpandedCards.value).toBe(plan.expandedCards);
    expect(navigation.schemaOpen.value).toBe(false);
    expect(canvasTab.value).toBe('focus');
    expect(appliedCardIds).toEqual([ORDER_AUDIT]);
  });

  it('在 MR 審核模式也會切到系統架構，起點寫在系統架構那一邊', () => {
    const { navigation, agent } = setUp('review');

    agent.applyAgentFocus(focusNamed('order-audit'), plan);

    expect(navigation.mode.value).toBe('architecture');
    expect([...navigation.traceStarts.value.keys()]).toEqual([ORDER_AUDIT]);
  });

  it('聚焦記在位置上：顯示全部只拿掉 agent，起點留著；位置換回有 agent 的那一個，限制跟著回來', async () => {
    const { place, navigation, agent } = setUp();

    agent.applyAgentFocus(focusNamed('order-audit'), plan);
    const focused = place.place.value;

    agent.showAllFocus();
    await nextTick();
    expect(agent.agentRestriction.value).toBeUndefined();
    expect(navigation.traceStarts.value.size).toBe(1);

    place.place.value = focused;
    expect(agent.agentRestriction.value?.focus.name).toBe('order-audit');
  });

  it('連續兩個聚焦，位置退回前一個時用的是前一個聚焦的限制', () => {
    const { place, agent } = setUp();

    agent.applyAgentFocus(focusNamed('first'), plan);
    const first = place.place.value;

    agent.applyAgentFocus(focusNamed('second'), plan);
    place.place.value = first;

    expect(agent.agentRestriction.value?.focus.name).toBe('first');
  });

  it('重新整理時網址已經停在這個聚焦：只收下聚焦、不換位置，限制補回來', () => {
    const { place, agent } = setUp();

    place.moveArchitecture({ starts: new Map(plan.starts), agent: Date.parse(CREATED_AT['order-audit'] ?? '') });
    const before = place.place.value;

    agent.receiveAgentFocus(focusNamed('order-audit'), plan);

    expect(place.place.value).toBe(before);
    expect(agent.agentRestriction.value?.focus.name).toBe('order-audit');
  });

  it('聚焦中收合卡片只改聚焦自己的展開，地圖的展開不動', () => {
    const { navigation, agent } = setUp();

    agent.applyAgentFocus(focusNamed('order-audit'), plan);
    agent.toggleFocusExpansion(ORDER_AUDIT);

    expect(agent.focusExpandedCards.value.has(ORDER_AUDIT)).toBe(false);
    expect(navigation.expandedCards.value.size).toBe(0);
  });

  it('關掉局部圖就離開聚焦', async () => {
    const { navigation, agent } = setUp();

    agent.applyAgentFocus(focusNamed('order-audit'), plan);
    await nextTick();
    navigation.removeTraceStarts();
    await nextTick();

    expect(agent.agentRestriction.value).toBeUndefined();
  });

  it('agent 清掉聚焦時，正在看的聚焦跟著關掉，回到完整的架構圖', () => {
    const { navigation, agent } = setUp();

    agent.applyAgentFocus(focusNamed('order-audit'), plan);
    agent.removeAgentFocus();

    expect([agent.agentRestriction.value, agent.latestAgentFocus.value, navigation.traceStarts.value.size]).toEqual([undefined, undefined, 0]);
  });

  it('一張卡都對不到的聚焦不動畫面，只標出來', () => {
    const { navigation, agent } = setUp();

    agent.applyAgentFocus(focusNamed('nothing'), { starts: new Map(), expandedCards: new Set(), shown: new Set() });

    expect([agent.agentFocusMissesAll.value, agent.agentRestriction.value, navigation.traceStarts.value.size]).toEqual([true, undefined, 0]);
  });
});
