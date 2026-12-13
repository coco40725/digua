import { describe, expect, it } from 'vitest';
import type { DependencyUnit, GuardSource } from '../view-data/architecture';
import { countGuardedEdges, findEdgeGuard } from './edge-guards';

const UNITS: ReadonlyMap<string, DependencyUnit> = new Map([
  ['frontend:filter', { id: 'frontend:filter', name: 'filter', kind: 'folder', region: 'frontend', class_count: 2 }],
  ['frontend:view-data', { id: 'frontend:view-data', name: 'view-data', kind: 'folder', region: 'frontend', class_count: 2 }],
  ['frontend:misc', { id: 'frontend:misc', name: 'misc', kind: 'folder', region: 'frontend', class_count: 1 }],
  ['backend:Shop.Domain', { id: 'backend:Shop.Domain', name: 'Shop.Domain', kind: 'project', region: 'backend', class_count: 2 }],
  ['backend:Shop.Infra', { id: 'backend:Shop.Infra', name: 'Shop.Infra', kind: 'project', region: 'backend', class_count: 2 }],
]);

const SOURCES: GuardSource[] = [
  { kind: 'dependency_boundary', tool: 'dependency-cruiser', path: 'viewer/.dependency-cruiser.cjs', rules: ['filter → 僅可相依 view-data, i18n'], governed_units: ['filter', 'view-data', 'i18n'] },
  { kind: 'dependency_boundary', tool: 'NetArchTest', path: 'tests/LayerTests.cs', rules: ['InNamespace("Domain").ShouldNot().HaveDependencyOn("Infra")'], governed_units: ['Domain', 'Infra'] },
];

describe('findEdgeGuard', () => {
  it('matches edges whose layer or namespace suffix is governed by a boundary config or test', () => {
    const frontendMatch = findEdgeGuard('frontend:filter', 'frontend:view-data', UNITS, SOURCES);
    const backendMatch = findEdgeGuard('backend:Shop.Domain', 'backend:Shop.Infra', UNITS, SOURCES);
    const unguarded = findEdgeGuard('frontend:misc', 'frontend:misc', UNITS, SOURCES);

    expect(frontendMatch.guarded).toBe(true);
    expect(frontendMatch.matchedRules).toEqual(['filter → 僅可相依 view-data, i18n']);
    expect(backendMatch.guarded).toBe(true);
    expect(backendMatch.sources[0]?.tool).toBe('NetArchTest');
    expect(unguarded.guarded).toBe(false);
  });

  it('counts guarded vs total edges on a level', () => {
    const summary = countGuardedEdges([
      { from: 'frontend:filter', to: 'frontend:view-data', count: 3, kinds: {} },
      { from: 'frontend:misc', to: 'frontend:misc', count: 1, kinds: {} },
    ], UNITS, SOURCES);

    expect(summary).toEqual({ guarded: 1, total: 2 });
  });
});
