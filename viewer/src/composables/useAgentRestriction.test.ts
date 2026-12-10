import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref, watch } from 'vue';
import type { AgentFocusPlan } from '../filter/agent-focus-plan';
import type { CanvasTab } from '../filter/canvas-tabs';
import type { AgentFocus } from '../view-data/agent-focus';
import { useAgentRestriction } from './useAgentRestriction';
import { useCanvasNavigation, type ReportMode } from './useCanvasNavigation';

const ORDER_AUDIT = 'class:cs:Shop.Api.Orders.OrderAudit';
const focusNamed = (name: string) => ({ name, created_at: name }) as AgentFocus;
const plan: AgentFocusPlan = { starts: new Map([[ORDER_AUDIT, 'both']]), expandedCards: new Set([ORDER_AUDIT]), shown: new Set([ORDER_AUDIT, 'table:shop.orders']) };

function setUp(mode: ReportMode = 'architecture') {
  const navigation = useCanvasNavigation(mode);
  const canvasTab = ref<CanvasTab>('map');
  const agent = effectScope().run(() => useAgentRestriction({ ...navigation, canvasTab }));

  if (agent === undefined) {
    throw new Error('the effect scope did not run');
  }

  return { navigation, canvasTab, agent };
}

describe('agent 寫的聚焦怎麼放進局部圖', () => {
  it('聚焦一到就換起點、只畫列出的卡、切到局部圖分頁', async () => {
    const { navigation, canvasTab, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('order-audit'), plan);

    expect([...navigation.traceStarts.value]).toEqual([[ORDER_AUDIT, 'both']]);
    expect(agent.agentShown.value).toBe(plan.shown);
    expect(agent.focusExpandedCards.value).toBe(plan.expandedCards);
    expect(canvasTab.value).toBe('focus');
  });

  it('在 MR 審核模式也會切到系統架構，起點不會被切模式時還原的起點蓋掉', async () => {
    const { navigation, agent } = setUp('review');

    effectScope().run(() => watch(navigation.mode, () => navigation.applyTraceStarts(new Map())));
    await agent.applyAgentFocus(focusNamed('order-audit'), plan);

    expect(navigation.mode.value).toBe('architecture');
    expect([...navigation.traceStarts.value.keys()]).toEqual([ORDER_AUDIT]);
  });

  it('顯示全部只拿掉限制，起點留著；上一步回到聚焦，下一步再離開', async () => {
    const { navigation, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('order-audit'), plan);
    await nextTick();
    agent.showAllFocus();
    await nextTick();

    expect(agent.agentRestriction.value).toBeUndefined();
    expect(navigation.traceStarts.value.size).toBe(1);

    agent.moveFocusHistory(-1);
    await nextTick();
    expect(agent.agentRestriction.value?.focus.name).toBe('order-audit');

    agent.moveFocusHistory(1);
    await nextTick();
    expect(agent.agentRestriction.value).toBeUndefined();
    expect(agent.canStepForward.value).toBe(false);
  });

  it('連續兩個聚焦可以退回前一個', async () => {
    const { agent } = setUp();

    await agent.applyAgentFocus(focusNamed('first'), plan);
    await nextTick();
    await agent.applyAgentFocus(focusNamed('second'), plan);
    await nextTick();
    agent.moveFocusHistory(-1);
    await nextTick();

    expect(agent.agentRestriction.value?.focus.name).toBe('first');
  });

  it('聚焦中收合卡片只改聚焦自己的展開，系統地圖的展開不動', async () => {
    const { navigation, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('order-audit'), plan);
    agent.toggleFocusExpansion(ORDER_AUDIT);

    expect(agent.focusExpandedCards.value.has(ORDER_AUDIT)).toBe(false);
    expect(navigation.expandedCards.value.size).toBe(0);
  });

  it('關掉局部圖就離開聚焦', async () => {
    const { navigation, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('order-audit'), plan);
    await nextTick();
    navigation.removeTraceStarts();
    await nextTick();

    expect(agent.agentRestriction.value).toBeUndefined();
  });

  it('agent 清掉聚焦時，正在看的聚焦跟著關掉，回到完整的架構圖', async () => {
    const { navigation, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('order-audit'), plan);
    agent.removeAgentFocus();

    expect([agent.agentRestriction.value, agent.latestAgentFocus.value, navigation.traceStarts.value.size]).toEqual([undefined, undefined, 0]);
  });

  it('一張卡都對不到的聚焦不動畫面，只標出來', async () => {
    const { navigation, agent } = setUp();

    await agent.applyAgentFocus(focusNamed('nothing'), { starts: new Map(), expandedCards: new Set(), shown: new Set() });

    expect([agent.agentFocusMissesAll.value, agent.agentRestriction.value, navigation.traceStarts.value.size]).toEqual([true, undefined, 0]);
  });
});
