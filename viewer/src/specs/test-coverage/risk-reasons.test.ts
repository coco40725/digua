import { describe, expect, it } from 'vitest';
import { buildArchitectureGuards } from '../../filter/architecture-guards';
import { createViewData } from '../../test/view-data-fixtures';

const createClass = (key: string, uses: { target: string; kind: string }[]) => ({ key, name: key, path: `Shop/${key}.cs`, kind: 'class', members: [], uses });

function listCauses(): [string, string][] {
  const classes = [
    createClass('OrderController', []),
    createClass('StockWriter', [{ target: 'table:shop.stock', kind: 'writes' }, { target: 'table:shop.orders', kind: 'writes' }, { target: 'table:shop.items', kind: 'reads' }]),
    createClass('Mailer', [{ target: 'external:SendGrid', kind: 'calls' }]),
    createClass('ExportJob', [{ target: 'table:shop.exports', kind: 'writes' }, { target: 'external:GCS', kind: 'calls' }]),
  ];
  const report = createViewData({
    architecture: {
      map: {
        projects: [{ name: 'Shop', path: 'Shop/Shop.csproj', region: 'backend', modules: [{ name: 'Shop', classes }] }],
        entrypoints: [{ class: 'OrderController' }, { class: 'ExportJob' }],
      },
      dependencies: { units: [], externals: [], levels: [] },
    },
  });

  return buildArchitectureGuards(report).checks.filter((check) => check.id === 'untested').flatMap((check) => check.findings).map((finding) => [finding.title, finding.cause]);
}

describe('功能：測試覆蓋', () => {
  describe('規則：重要的類別沒有測試時，寫出它為什麼重要', () => {
    it('入口、寫哪些資料表、呼叫外部服務各自寫出來；三樣都有就全部寫', () => {
      expect(Object.fromEntries(listCauses())).toEqual({
        OrderController: '入口',
        StockWriter: '寫資料表（shop.stock、shop.orders）',
        Mailer: '呼叫外部服務',
        ExportJob: '入口、寫資料表（shop.exports）、呼叫外部服務',
      });
    });
  });
});
