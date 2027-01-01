import { describe, expect, it } from 'vitest';
import demoFocusText from '../../../demo/focus.json?raw';
import demoText from '../../../demo/report.json?raw';
import { buildFocusStructure } from '../../layout/focus-canvas';
import { parseAgentFocus, type AgentFocus } from '../../view-data/agent-focus';
import { parseViewData } from '../../view-data/parse-view-data';
import { buildAgentFocusPlan } from '../../filter/agent-focus-plan';

const report = parseViewData(demoText);
const demoFocus = parseAgentFocus(demoFocusText) as AgentFocus;
const createFocus = (fields: Partial<AgentFocus>): AgentFocus => ({ ...demoFocus, cards: [], members: [], selected: [], ...fields });

describe('功能：agent 聚焦', () => {
  describe('規則：agent 選了什麼，局部圖就從哪裡開始，上下游都看', () => {
    it('選到的類別和表當起點，兩個方向都追', () => {
      const plan = buildAgentFocusPlan(report, demoFocus);

      expect([...plan.starts]).toEqual([['class:cs:Shop.Api.Orders.OrderAudit', 'both'], ['table:shop.orders', 'both']]);
    });

    it('agent 沒選東西時，用列出的第一張卡當起點', () => {
      const plan = buildAgentFocusPlan(report, createFocus({ cards: ['table:shop.orders', 'cs:Shop.Api.Orders.OrderAudit'] }));

      expect([...plan.starts]).toEqual([['table:shop.orders', 'both']]);
    });
  });

  describe('規則：agent 指到方法就只放那一列，只指類別就放整張', () => {
    it('指到方法放那一列，表和外部服務放整張卡', () => {
      const plan = buildAgentFocusPlan(report, createFocus({
        cards: ['cs:Shop.Api.Orders.OrderAudit', 'table:shop.orders', 'external:Sentry'],
        members: ['cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.RecordAsync(System.Int32,System.Decimal)', 'table:shop.orders'],
      }));

      expect([...plan.shown].sort()).toEqual(['class:cs:Shop.Api.Orders.OrderAudit', 'cs:Shop.Api.Orders.OrderAudit#RecordAsync', 'external:Sentry', 'table:shop.orders']);
    });

    it('沒列方法的類別整張打開，有列的只放那幾個', () => {
      const plan = buildAgentFocusPlan(report, createFocus({
        cards: ['cs:Shop.Api.Orders.OrderService', 'cs:Shop.Api.Orders.OrderAudit'],
        members: ['cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.RecordAsync(System.Int32,System.Decimal)'],
      }));

      expect([...plan.expandedCards]).toEqual(['class:cs:Shop.Api.Orders.OrderService']);
    });

    it('指到頁面，放它畫出來的那個元件', () => {
      const plan = buildAgentFocusPlan(report, createFocus({ cards: ['ts:frontend/src/App.tsx:route:/orders'], members: ['ts:frontend/src/App.tsx:route:/orders'] }));

      expect([...plan.shown].sort()).toEqual(['class:ts:frontend/src/orders/OrdersPage.tsx', 'ts:frontend/src/orders/OrdersPage.tsx#OrdersPage']);
    });
  });

  describe('規則：只畫 agent 列出的卡和方法，隔幾層都畫，中間的線照接', () => {
    it('示範聚焦列的每張卡、每一列，圖上都有', () => {
      const plan = buildAgentFocusPlan(report, demoFocus);
      const structure = buildFocusStructure({ report, starts: plan.starts, expandedCards: plan.expandedCards, shown: plan.shown });
      const placedIds = new Set(structure.cards.flatMap((card) => [card.id, ...card.members.map((row) => row.id)]));

      expect([...plan.shown].filter((shownId) => !placedIds.has(shownId))).toEqual([]);
    });
  });

  describe('規則：agent 列了報告裡沒有的東西，就跳過', () => {
    it('找不到的不放，其他照畫', () => {
      const plan = buildAgentFocusPlan(report, createFocus({ cards: ['cs:Shop.Gone'], members: ['cs:Shop.Api:M:Shop.Gone.Run'], selected: [{ card: 'cs:Shop.Gone' }] }));

      expect([plan.shown.size, plan.starts.size, plan.expandedCards.size]).toEqual([0, 0, 0]);
    });
  });
});
