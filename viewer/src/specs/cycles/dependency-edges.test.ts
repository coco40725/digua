import { describe, expect, it } from 'vitest';
import { type DependencyCard, type DependencyLevelView } from '../../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../../view-data/architecture';
import { placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode } from '../../layout/dependency-canvas';
import { routeDependencyEdges, showDependencyEdges } from '../../layout/dependency-edges';

function createCard(id: string, rank: number, region: DependencyUnit['region']): DependencyCard {
  return { unit: { id, name: id.split(':')[1] ?? id, kind: region === 'backend' ? 'project' : 'folder', region, class_count: 3 }, rank, order: 0, isolated: false, expandable: true };
}

const link = (from: string, to: string, inCycle?: boolean): DependencyEdge => ({ from, to, count: 1, kinds: { calls: 1 }, in_cycle: inCycle });

function createRealShapedLevel(): DependencyLevelView {
  const backend = [['Ims.Api', 0], ['Ims.Service', 1], ['MesRedo', 1], ['Ims.Infrastructure', 2], ['Ims.Core', 3]] as const;
  const frontend = [['i18n', 1], ['hooks', 2], ['lib', 3]] as const;
  const cycle = ['api', 'eform', 'model'];

  return {
    trail: [],
    cards: [
      ...cycle.map((name) => ({ ...createCard(`frontend:${name}`, 0, 'frontend'), cycle: 0 })),
      ...frontend.map(([name, rank]) => createCard(`frontend:${name}`, rank, 'frontend')),
      ...backend.map(([name, rank]) => createCard(`backend:${name}`, rank, 'backend')),
    ],
    outside: [],
    externals: [{ id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 2 }, { id: 'http', kind: 'http', name: 'http', members: ['example.com'], count: 1 }],
    edges: [
      link('backend:Ims.Api', 'backend:Ims.Service'),
      link('backend:Ims.Api', 'backend:MesRedo'),
      link('backend:Ims.Service', 'backend:Ims.Infrastructure'),
      link('backend:Ims.Infrastructure', 'backend:Ims.Core'),
      link('backend:MesRedo', 'backend:Ims.Core'),
      link('backend:Ims.Api', 'backend:Ims.Core'),
      link('backend:Ims.Api', 'backend:Ims.Infrastructure'),
      link('backend:Ims.Service', 'backend:Ims.Core'),
      link('backend:Ims.Infrastructure', 'database'),
      link('backend:Ims.Infrastructure', 'http'),
      link('frontend:api', 'frontend:eform', true),
      link('frontend:eform', 'frontend:api', true),
      link('frontend:eform', 'frontend:model', true),
      link('frontend:model', 'frontend:api', true),
      link('frontend:api', 'frontend:i18n'),
      link('frontend:eform', 'frontend:i18n'),
      link('frontend:i18n', 'frontend:hooks'),
      link('frontend:hooks', 'frontend:lib'),
      link('frontend:eform', 'frontend:lib'),
      link('frontend:lib', 'backend:Ims.Api'),
      link('frontend:api', 'backend:Ims.Api'),
      link('frontend:eform', 'backend:Ims.Api'),
    ],
    cycles: [['frontend:api', 'frontend:eform', 'frontend:model']],
    cycleBreaks: [{ references: 1, exact: true, edges: [{ from: 'frontend:model', to: 'frontend:eform', count: 1 }] }],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
  };
}

function placeEdges(level: DependencyLevelView): { nodes: PlacedDependencyNode[]; edges: PlacedDependencyEdge[] } {
  const nodes = placeDependencyNodes(level);

  return { nodes, edges: showDependencyEdges(routeDependencyEdges(level, nodes), nodes) };
}

const level = createRealShapedLevel();
const { edges } = placeEdges(level);

describe('功能：循環相依', () => {
  describe('規則：互相用到的單元收在同一個框裡，框內不畫線，進出的線照畫', () => {
    it('仿照真實專案的一層，循環以外的線一條都沒少', () => {
      expect(edges.map((edge) => edge.id).sort()).toEqual(level.edges.filter((edge) => edge.in_cycle !== true).map((edge) => `${edge.from}->${edge.to}`).sort());
      expect(edges.every((edge) => edge.points.length >= 2)).toBe(true);
    });
  });
});
