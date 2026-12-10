import { describe, expect, it } from 'vitest';
import { countFocusItems, selectCanvasTab } from './canvas-tabs';

describe('selectCanvasTab', () => {
  it('opens the focus tab when the first pick is made', () => {
    expect(selectCanvasTab('map', 0, 1)).toBe('focus');
  });

  it('stays on the map when more picks are added from the map', () => {
    expect(selectCanvasTab('map', 1, 2)).toBe('map');
  });

  it('stays on the focus tab while picks change there', () => {
    expect(selectCanvasTab('focus', 2, 3)).toBe('focus');
    expect(selectCanvasTab('focus', 3, 1)).toBe('focus');
  });

  it('goes back to the map when every pick is cleared', () => {
    expect(selectCanvasTab('focus', 2, 0)).toBe('map');
  });
});

describe('countFocusItems', () => {
  it('counts the checked routes while the focus pane shows routes', () => {
    expect(countFocusItems(2, 0)).toBe(2);
    expect(countFocusItems(1, 3)).toBe(1);
  });

  it('counts the picked cards when no route is checked', () => {
    expect(countFocusItems(0, 3)).toBe(3);
  });

  it('opens the focus tab when the first route is checked from the map', () => {
    expect(selectCanvasTab('map', countFocusItems(0, 0), countFocusItems(1, 0))).toBe('focus');
  });
});
