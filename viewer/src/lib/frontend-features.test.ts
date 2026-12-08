import { describe, expect, it } from 'vitest';
import { splitFrontendProject } from './frontend-features';
import type { SystemClass, SystemProject } from './report-model';

const makeClass = (path: string): SystemClass => ({ key: `ts:${path}`, name: path.split('/').at(-1) ?? path, path, members: [] });

const project: SystemProject = {
  name: 'frontend', path: 'frontend/tsconfig.json', region: 'frontend',
  modules: [
    { name: '.', classes: [makeClass('frontend/vite.config.ts')] },
    { name: 'src', classes: [makeClass('frontend/src/main.tsx')] },
    { name: 'src/eform/engine', classes: [makeClass('frontend/src/eform/engine/runtime.ts')] },
    { name: 'src/eform/engine/model', classes: [makeClass('frontend/src/eform/engine/model/field.ts')] },
    { name: 'src/eform/productionRecord/pages', classes: [makeClass('frontend/src/eform/productionRecord/pages/RecordPage.tsx')] },
    { name: 'src/lib', classes: [makeClass('frontend/src/lib/dates.ts')] },
    { name: 'e2e/support', classes: [makeClass('frontend/e2e/support/drivers.ts')] },
  ],
};

describe('splitFrontendProject', () => {
  it('前端照 src 底下前兩段資料夾切成一框一框，地位等同後端的專案', () => {
    const features = splitFrontendProject(project);

    expect(features.map((feature) => `${feature.name}: ${feature.modules.map((module) => module.name).join(', ')}`)).toEqual([
      'frontend: .',
      'src: src',
      'eform/engine: src/eform/engine, src/eform/engine/model',
      'eform/productionRecord: src/eform/productionRecord/pages',
      'lib: src/lib',
      'e2e/support: e2e/support',
    ]);
  });

  it('切出來的框都還是前端，指著同一個專案檔', () => {
    expect(splitFrontendProject(project).every((feature) => feature.region === 'frontend' && feature.path === project.path)).toBe(true);
  });
});
