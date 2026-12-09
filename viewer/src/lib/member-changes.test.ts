import { describe, expect, it } from 'vitest';
import { mapMemberChanges } from './member-changes';
import type { ReviewChange } from './review-changes';

const change = (kind: ReviewChange['kind'], symbolId: string) => ({ key: symbolId, symbolIds: [symbolId], name: symbolId, kind, entrypoints: [] }) as unknown as ReviewChange;

describe('成員清單標出這次改到的成員', () => {
  it('TS 用檔案 key 加成員名對，C# 用類別名加成員名對，沒改的不標', () => {
    const scriptFile = { key: 'ts:src/summary.ts', name: 'summary.ts', members: ['load', 'answer', 'idle'] };
    const serviceClass = { key: 'cs:Shop.Api.OrderService', name: 'OrderService', members: ['SaveAsync', 'Save'] };

    expect([...mapMemberChanges(scriptFile, [change('body', 'ts:src/summary.ts:load'), change('added', 'ts:src/summary.ts:answer')])]).toEqual([['load', 'body'], ['answer', 'added']]);
    expect([...mapMemberChanges(serviceClass, [change('body', 'cs:Shop.Api:M:Shop.Api.OrderService.SaveAsync(System.Int32)')])]).toEqual([['SaveAsync', 'body']]);
  });
});
