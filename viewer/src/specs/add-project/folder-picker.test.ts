import { describe, expect, it } from 'vitest';
import { isInsidePlace, listFolderCrumbs } from '../../start/folder-picker';

describe('功能：加入專案', () => {
  describe('規則：挑資料夾時，上方的路徑每一層都點得回去', () => {
    it('`/home/me/shop` 拆成 `/`、home、me、shop 四層', () => {
      expect(listFolderCrumbs('/home/me/shop')).toEqual([
        { name: '/', path: '/' },
        { name: 'home', path: '/home' },
        { name: 'me', path: '/home/me' },
        { name: 'shop', path: '/home/me/shop' },
      ]);
    });

    it('在 `/` 只顯示一層', () => {
      expect(listFolderCrumbs('/')).toEqual([{ name: '/', path: '/' }]);
    });

    it('`C:\\Users\\me\\shop` 拆成四層；`\\\\wsl.localhost\\Ubuntu` 合成一層，不會拆開', () => {
      expect(listFolderCrumbs('D:\\')).toEqual([{ name: 'D:\\', path: 'D:\\' }]);
      expect(listFolderCrumbs('C:\\Users\\me\\shop')).toEqual([
        { name: 'C:\\', path: 'C:\\' },
        { name: 'Users', path: 'C:\\Users' },
        { name: 'me', path: 'C:\\Users\\me' },
        { name: 'shop', path: 'C:\\Users\\me\\shop' },
      ]);
      expect(listFolderCrumbs('\\\\wsl.localhost\\Ubuntu\\')).toEqual([
        { name: '\\\\wsl.localhost\\Ubuntu', path: '\\\\wsl.localhost\\Ubuntu\\' },
      ]);
      expect(listFolderCrumbs('\\\\wsl.localhost\\Ubuntu\\home\\me\\shop')).toEqual([
        { name: '\\\\wsl.localhost\\Ubuntu', path: '\\\\wsl.localhost\\Ubuntu\\' },
        { name: 'home', path: '\\\\wsl.localhost\\Ubuntu\\home' },
        { name: 'me', path: '\\\\wsl.localhost\\Ubuntu\\home\\me' },
        { name: 'shop', path: '\\\\wsl.localhost\\Ubuntu\\home\\me\\shop' },
      ]);
    });
  });

  describe('規則：目前的資料夾在哪個捷徑底下，就標出那個捷徑，名字只有開頭相同的不算', () => {
    it('`/mnt/c/Users` 算在 C 槽裡，`/mnt/cache` 不算', () => {
      const drive = { label: 'C 槽', path: '/mnt/c' };

      expect(isInsidePlace('/mnt/c', drive)).toBe(true);
      expect(isInsidePlace('/mnt/c/Users', drive)).toBe(true);
      expect(isInsidePlace('/mnt/cache', drive)).toBe(false);
    });

    it('`C:\\Users\\me\\shop` 算在家目錄裡，`C:\\Users\\me2` 不算；`Ubuntu-22.04` 不算在 `Ubuntu` 裡', () => {
      const drive = { label: 'C 槽', path: 'C:\\' };
      const home = { label: '家目錄', path: 'C:\\Users\\me' };
      const wsl = { label: 'WSL: Ubuntu', path: '\\\\wsl.localhost\\Ubuntu\\' };

      expect(isInsidePlace('C:\\', drive)).toBe(true);
      expect(isInsidePlace('C:\\Users', drive)).toBe(true);
      expect(isInsidePlace('D:\\', drive)).toBe(false);

      expect(isInsidePlace('C:\\Users\\me', home)).toBe(true);
      expect(isInsidePlace('C:\\Users\\me\\shop', home)).toBe(true);
      expect(isInsidePlace('C:\\Users\\me2', home)).toBe(false);

      expect(isInsidePlace('\\\\wsl.localhost\\Ubuntu\\', wsl)).toBe(true);
      expect(isInsidePlace('\\\\wsl.localhost\\Ubuntu\\home', wsl)).toBe(true);
      expect(isInsidePlace('\\\\wsl.localhost\\Ubuntu-22.04\\', wsl)).toBe(false);
    });
  });
});
