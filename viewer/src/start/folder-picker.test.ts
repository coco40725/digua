import { describe, expect, it } from 'vitest';
import { parseFolderListing } from './folder-picker';

describe('不是規則：格式契約', () => {
  it('伺服器回的欄位換成畫面用的名字，repo 的標記留著', () => {
    const listing = parseFolderListing(
      JSON.stringify({
        path: '/home/me',
        parent: '/home',
        is_repository: false,
        folders: [{ name: 'shop', path: '/home/me/shop', is_repository: true }],
        places: [{ label: 'C 槽', path: '/mnt/c' }],
      }),
    );

    expect(listing).toEqual({
      path: '/home/me',
      parent: '/home',
      isRepository: false,
      folders: [{ name: 'shop', path: '/home/me/shop', isRepository: true }],
      places: [{ label: 'C 槽', path: '/mnt/c' }],
    });
  });
});
