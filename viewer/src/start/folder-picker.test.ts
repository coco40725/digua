import { describe, expect, it } from 'vitest';
import { isInsidePlace, listFolderCrumbs, parseFolderListing } from './folder-picker';

describe('挑資料夾', () => {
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

  it('路徑拆成每一層都點得回去的麵包屑，從根目錄開始', () => {
    expect(listFolderCrumbs('/home/me/shop')).toEqual([
      { name: '/', path: '/' },
      { name: 'home', path: '/home' },
      { name: 'me', path: '/home/me' },
      { name: 'shop', path: '/home/me/shop' },
    ]);
  });

  it('根目錄只有一層麵包屑', () => {
    expect(listFolderCrumbs('/')).toEqual([{ name: '/', path: '/' }]);
  });

  it('在捷徑底下才算在那個捷徑裡，名字開頭一樣的鄰居不算', () => {
    const drive = { label: 'C 槽', path: '/mnt/c' };

    expect(isInsidePlace('/mnt/c', drive)).toBe(true);
    expect(isInsidePlace('/mnt/c/Users', drive)).toBe(true);
    expect(isInsidePlace('/mnt/cache', drive)).toBe(false);
  });
});
