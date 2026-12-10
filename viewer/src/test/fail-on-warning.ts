import { afterEach, beforeEach, expect, vi, type MockInstance } from 'vitest';

const printed: string[] = [];
let spies: MockInstance[] = [];

function recordPrinted(...parts: unknown[]): void {
  printed.push(parts.map(String).join(' '));
}

beforeEach(() => {
  printed.length = 0;
  spies = [vi.spyOn(console, 'warn').mockImplementation(recordPrinted), vi.spyOn(console, 'error').mockImplementation(recordPrinted)];
});

afterEach(() => {
  spies.forEach((spy) => spy.mockRestore());
  expect(printed, 'console.warn / console.error（含 Vue warn）一律算測試失敗').toEqual([]);
});
