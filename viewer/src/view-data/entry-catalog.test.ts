import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { parseViewData } from './parse-view-data';
import type { RawImpactPath } from './raw/impact-path';
import { buildEntryCatalog } from './entry-catalog';

const report = parseViewData(demoText);

const catalog = buildEntryCatalog(report);

describe('不是規則：格式契約', () => {
  it('路徑每一站換成類別＃方法的 key，標題寫最後兩站', () => {
    const [path] = catalog.find((entry) => entry.label === 'Query.customer')?.paths ?? [];

    expect(path?.symbolIds).toEqual(['class:cs:Shop.Api.Orders.ShopQuery#customer', 'class:cs:Shop.Api.Customers.CustomerService#FindAsync', 'table:shop.customers']);
    expect(path?.label).toBe(`${path?.names.at(-2) ?? ''} → shop.customers`);
    expect((path as RawImpactPath | undefined)?.hops?.map((hop) => hop.kind)).toEqual(['entry', 'calls', 'reads']);
  });
});
