import type { ImpactReport, SystemModule, SystemProject } from './report-model';

const SOURCE_ROOT = 'src';
const ROOT_MODULES = new Set(['', '.']);
const FEATURE_DEPTH = 2;

function findFeatureName(project: SystemProject, module: SystemModule): string {
  if (ROOT_MODULES.has(module.name)) {
    return project.name;
  }

  const segments = module.name.split('/');
  const inside = segments[0] === SOURCE_ROOT ? segments.slice(1) : segments;

  return inside.length === 0 ? SOURCE_ROOT : inside.slice(0, FEATURE_DEPTH).join('/');
}

export function splitFrontendProject(project: SystemProject): SystemProject[] {
  const modulesByFeature = new Map<string, SystemModule[]>();

  for (const module of project.modules) {
    const feature = findFeatureName(project, module);

    modulesByFeature.set(feature, [...(modulesByFeature.get(feature) ?? []), module]);
  }

  return [...modulesByFeature].map(([name, modules]) => ({ ...project, name, modules }));
}

const mapProjectCache = new WeakMap<ImpactReport, SystemProject[]>();

export function listMapProjects(report: ImpactReport): SystemProject[] {
  const cached = mapProjectCache.get(report) ?? (report.system_map?.projects ?? []).flatMap((project) => (project.region === 'frontend' ? splitFrontendProject(project) : [project]));

  mapProjectCache.set(report, cached);

  return cached;
}
