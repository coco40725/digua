import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { AgentFocusPlan } from '../../filter/agent-focus-plan';
import type { CanvasTab } from '../../filter/canvas-tabs';
import type { AgentFocus } from '../../view-data/agent-focus';
import type { PlaceRules, ReportMode } from '../../place/place';
import { useAgentRestriction } from '../../composables/useAgentRestriction';
import { useCanvasNavigation } from '../../composables/useCanvasNavigation';
import { usePlace } from '../../composables/usePlace';
import { buildPlaceNumbers } from '../../place/place-rules';
import { createViewData } from '../../test/view-data-fixtures';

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

describe('功能：agent 聚焦', () => {
  describe('規則：agent 一聚焦，畫面就切到系統架構的局部圖，只畫它列出的卡', () => {
    it('正在看資料庫，agent 聚焦到 OrderAudit，畫面換到局部圖並移到那張卡', () => {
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

    it('正在看 MR 審核，也會切到系統架構', () => {
      const { navigation, agent } = setUp('review');

      agent.applyAgentFocus(focusNamed('order-audit'), plan);

      expect(navigation.mode.value).toBe('architecture');
      expect([...navigation.traceStarts.value.keys()]).toEqual([ORDER_AUDIT]);
    });
  });

  describe('規則：agent 聚焦算一步，上一頁回到原本看的地方，下一頁再回到聚焦', () => {
    it('agent 聚焦兩次，退回去看到的是第一次的範圍', () => {
      const { place, agent } = setUp();

      agent.applyAgentFocus(focusNamed('first'), plan);
      const first = place.place.value;

      agent.applyAgentFocus(focusNamed('second'), plan);
      place.place.value = first;

      expect(agent.agentRestriction.value?.focus.name).toBe('first');
    });

    it('在聚焦裡重新整理，位置不變，還是只畫聚焦的卡', () => {
      const { place, agent } = setUp();

      place.moveArchitecture({ starts: new Map(plan.starts), agent: Date.parse(CREATED_AT['order-audit'] ?? '') });
      const before = place.place.value;

      agent.receiveAgentFocus(focusNamed('order-audit'), plan);

      expect(place.place.value).toBe(before);
      expect(agent.agentRestriction.value?.focus.name).toBe('order-audit');
    });
  });

  describe('規則：按「顯示全部」拿掉 agent 的限制，選好的起點留著', () => {
    it('顯示全部後起點還在，回到聚焦的位置，限制又回來', async () => {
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
  });

  describe('規則：關掉局部圖，或 agent 清掉聚焦，就離開聚焦', () => {
    it('起點全拿掉，不再限制要畫哪些卡', async () => {
      const { navigation, agent } = setUp();

      agent.applyAgentFocus(focusNamed('order-audit'), plan);
      await nextTick();
      navigation.removeTraceStarts();
      await nextTick();

      expect(agent.agentRestriction.value).toBeUndefined();
    });

    it('agent 清掉聚焦，起點也清空', () => {
      const { navigation, agent } = setUp();

      agent.applyAgentFocus(focusNamed('order-audit'), plan);
      agent.removeAgentFocus();

      expect([agent.agentRestriction.value, agent.latestAgentFocus.value, navigation.traceStarts.value.size]).toEqual([undefined, undefined, 0]);
    });
  });

  describe('規則：在聚焦裡收合卡片，不影響平常的畫面', () => {
    it('聚焦時收起 OrderAudit，平常畫面展開的卡沒有變', () => {
      const { navigation, agent } = setUp();

      agent.applyAgentFocus(focusNamed('order-audit'), plan);
      agent.toggleFocusExpansion(ORDER_AUDIT);

      expect(agent.focusExpandedCards.value.has(ORDER_AUDIT)).toBe(false);
      expect(navigation.expandedCards.value.size).toBe(0);
    });
  });

  describe('規則：聚焦的東西在報告裡都找不到時，畫面不動，只標出來', () => {
    it('agent 聚焦的東西一張卡都對不到，畫面留在原地', () => {
      const { navigation, agent } = setUp();

      agent.applyAgentFocus(focusNamed('nothing'), { starts: new Map(), expandedCards: new Set(), shown: new Set() });

      expect([agent.agentFocusMissesAll.value, agent.agentRestriction.value, navigation.traceStarts.value.size]).toEqual([true, undefined, 0]);
    });
  });
});
