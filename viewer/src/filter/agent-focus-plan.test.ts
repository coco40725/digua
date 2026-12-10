import { describe, expect, it } from 'vitest';
import demoFocusText from '../../demo/focus.json?raw';
import demoText from '../../demo/report.json?raw';
import { buildFocusStructure } from '../layout/focus-canvas';
import { parseAgentFocus, type AgentFocus } from '../view-data/agent-focus';
import { parseViewData } from '../view-data/parse-view-data';
import { buildAgentFocusPlan } from './agent-focus-plan';

const report = parseViewData(demoText);
const demoFocus = parseAgentFocus(demoFocusText) as AgentFocus;
const createFocus = (fields: Partial<AgentFocus>): AgentFocus => ({ ...demoFocus, cards: [], members: [], selected: [], ...fields });

describe('agent 的焦點換成局部圖的輸入：選取、展開、要放的卡和成員', () => {
  it('選取的卡和表變成局部圖的起點，方向是上下都追', () => {
    const plan = buildAgentFocusPlan(report, demoFocus);

    expect([...plan.starts]).toEqual([['class:cs:Shop.Api.Orders.OrderAudit', 'both'], ['table:shop.orders', 'both']]);
  });

  it('類別的成員換成卡上那一列，表和外部服務只放卡', () => {
    const plan = buildAgentFocusPlan(report, createFocus({
      cards: ['cs:Shop.Api.Orders.OrderAudit', 'table:shop.orders', 'external:Sentry'],
      members: ['cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.RecordAsync(System.Int32,System.Decimal)', 'table:shop.orders'],
    }));

    expect([...plan.shown].sort()).toEqual(['class:cs:Shop.Api.Orders.OrderAudit', 'cs:Shop.Api.Orders.OrderAudit#RecordAsync', 'external:Sentry', 'table:shop.orders']);
  });

  it('頁面放成它 render 的元件那一列', () => {
    const plan = buildAgentFocusPlan(report, createFocus({ cards: ['ts:frontend/src/App.tsx:route:/orders'], members: ['ts:frontend/src/App.tsx:route:/orders'] }));

    expect([...plan.shown].sort()).toEqual(['class:ts:frontend/src/orders/OrdersPage.tsx', 'ts:frontend/src/orders/OrdersPage.tsx#OrdersPage']);
  });

  it('只列卡、沒列成員的類別整張展開；有列成員的只放那幾列', () => {
    const plan = buildAgentFocusPlan(report, createFocus({
      cards: ['cs:Shop.Api.Orders.OrderService', 'cs:Shop.Api.Orders.OrderAudit'],
      members: ['cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.RecordAsync(System.Int32,System.Decimal)'],
    }));

    expect([...plan.expandedCards]).toEqual(['class:cs:Shop.Api.Orders.OrderService']);
  });

  it('agent 沒選任何東西時，第一張卡當起點，局部圖才打得開', () => {
    const plan = buildAgentFocusPlan(report, createFocus({ cards: ['table:shop.orders', 'cs:Shop.Api.Orders.OrderAudit'] }));

    expect([...plan.starts]).toEqual([['table:shop.orders', 'both']]);
  });

  it('ViewData 裡找不到的 id 不放上去', () => {
    const plan = buildAgentFocusPlan(report, createFocus({ cards: ['cs:Shop.Gone'], members: ['cs:Shop.Api:M:Shop.Gone.Run'], selected: [{ card: 'cs:Shop.Gone' }] }));

    expect([plan.shown.size, plan.starts.size, plan.expandedCards.size]).toEqual([0, 0, 0]);
  });

  it('示範焦點要放的每張卡和每一列，局部圖都畫得出來', () => {
    const plan = buildAgentFocusPlan(report, demoFocus);
    const structure = buildFocusStructure({ report, starts: plan.starts, expandedCards: plan.expandedCards, shown: plan.shown });
    const placedIds = new Set(structure.cards.flatMap((card) => [card.id, ...card.members.map((row) => row.id)]));

    expect([...plan.shown].filter((shownId) => !placedIds.has(shownId))).toEqual([]);
  });
});
