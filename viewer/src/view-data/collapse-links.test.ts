import { describe, expect, it } from 'vitest';
import { mergeCollapseLinks } from './collapse-links';

describe('勾好幾條路徑時，把每條路徑的上下層合起來', () => {
  it('上下層取聯集，照第一次出現的順序，不重複', () => {
    const links = mergeCollapseLinks([
      [{ card: 'Page', parents: [], children: ['List', 'Table'] }, { card: 'List', parents: ['Page'], children: [] }],
      [{ card: 'Page', parents: [], children: ['Form', 'List'] }, { card: 'Form', parents: ['Page'], children: [] }],
    ]);

    expect(links.childrenByCard.get('Page')).toEqual(['List', 'Table', 'Form']);
    expect(links.parentsByCard.get('Form')).toEqual(['Page']);
    expect(links.order).toEqual(['Page', 'List', 'Form']);
  });
});
