import { describe, expect, it } from 'vitest';
import { formatSignature } from '../../view-data/member-text';

describe('功能：MR 審核的畫布', () => {
  describe('規則：方法旁邊只寫參數名，太多時寫總數', () => {
    it('`Update(int id, decimal total)` 寫成 `(id, total)`，沒有參數就不寫', () => {
      expect(formatSignature('[HttpPut("{id}")] public Task Update(int id, decimal total)')).toBe('(id, total)');
      expect(formatSignature('saveOrder(id: number, total: number): Promise<AxiosResponse>')).toBe('(id, total)');
      expect(formatSignature('placeOrder(order: { id: number; total: number }): Promise<AxiosResponse>')).toBe('(order)');
      expect(formatSignature('Task<Dictionary<string, int>> Load(Dictionary<string, int> map, bool all = true)')).toBe('(map, all)');
      expect(formatSignature('Task<IEnumerable<Order>> ListAsync()')).toBeUndefined();
      expect(formatSignature('mutation UpdateOrder')).toBe('mutation');
      expect(formatSignature('Field order → OrderService.FindAsync(id)')).toBe('→ OrderService.FindAsync');
      expect(formatSignature(undefined)).toBeUndefined();
    });

    it('元件的參數寫出屬性名，四個以上寫「等 4 個」', () => {
      expect(formatSignature('Form({ id, total }: Props): JSX.Element')).toBe('({ id, total })');
      expect(formatSignature('export function RecordPage({ rosterGraceMs = GRACE, autosaveMs }?: { rosterGraceMs?: number; autosaveMs?: number; }): JSX.Element')).toBe('({ rosterGraceMs, autosaveMs })');
      expect(formatSignature('function reportApiFailure({ path: rawPath, method, body, status }: ApiFailure): void')).toBe('({ path, method, body 等 4 個 })');
      expect(formatSignature('createPhotoWrite({ formKind, cellChange }: CellWriting, base: CellWriteBase)')).toBe('({ formKind, cellChange }, base)');
      expect(formatSignature('export const STAFF_LIST = ([code, name]: [any, any]): Staff')).toBe('([code, name])');
      expect(formatSignature('function Shell({ ...rest }: Props): JSX.Element')).toBe('({ ...rest })');
      expect(formatSignature('function Shell({}: Props): JSX.Element')).toBeUndefined();
    });

    it('11 個參數列前 4 個，寫「等 11 個參數」，不用「…」', () => {
      const signature = 'Task RunAsync(long instanceId, long groupId, string state, string reason, int expectedRowVersion, IRestore restoreGroupHandler, IVoid voidGroupHandler, IDelete deleteGroupHandler, string actor, HttpContext http, CancellationToken cancellationToken)';

      expect(formatSignature(signature)).toBe('(instanceId, groupId, state, reason 等 11 個參數)');
      expect(formatSignature(signature)).not.toContain('…');
    });
  });
});
