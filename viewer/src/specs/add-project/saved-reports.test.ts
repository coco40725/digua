import { describe, expect, it } from 'vitest';
import { filterProjects } from '../../start/saved-reports';

const projects = [
  { name: 'controlpanelapi', path: '/mnt/d/bw_workspace/controlpanelapi' },
  { name: 'digua', path: '/home/me/coco_woarkspace/digua' },
];

describe('功能：加入專案', () => {
  describe('規則：專案多的時候可以打字找，名字或路徑符合就留下', () => {
    it('打 `PANEL` 找到 controlpanelapi，打路徑裡的 `coco_` 找到 digua', () => {
      expect(filterProjects(projects, 'PANEL').map((project) => project.name)).toEqual(['controlpanelapi']);
      expect(filterProjects(projects, 'coco_').map((project) => project.name)).toEqual(['digua']);
    });

    it('搜尋框只有空白，兩個專案都在', () => {
      expect(filterProjects(projects, '  ')).toHaveLength(2);
    });
  });
});
