import { translate } from '../i18n/translate';
import type { ViewData } from '../view-data/view-data';
import type { ReviewChange } from '../view-data/review-changes';
import { listReviewNodes } from '../view-data/lookups';

export type FileTone = 'added' | 'modified' | 'removed';

export interface TreeFile {
  path: string;
  name: string;
  tone?: FileTone;
}

export interface TreeFolder {
  key: string;
  name: string;
  folders: TreeFolder[];
  files: TreeFile[];
  changedCount: number;
}

interface ProjectRoot {
  key: string;
  name: string;
  dir: string;
}

interface FolderDraft {
  key: string;
  name: string;
  folders: Map<string, FolderDraft>;
  files: TreeFile[];
}

const OTHER_ROOT: ProjectRoot = { key: 'other', name: translate('shell.fileTree.other'), dir: '' };

const readDirectory = (path: string) => path.split('/').slice(0, -1).join('/');

function listProjectRoots(report: ViewData): ProjectRoot[] {
  const declared = (report.architecture?.map.projects ?? []).map((project) => ({ key: `project:${project.name}`, name: project.name, dir: readDirectory(project.path) }));
  const reported = report.coverage.projects.map((project) => readDirectory(project.path)).map((dir) => {
    const name = dir.split('/').at(-1) ?? dir;

    return { key: `project:${name}`, name, dir };
  });
  const known = new Set(declared.map((root) => root.dir));

  return [...declared, ...reported.filter((root) => !known.has(root.dir))];
}

function listFilePaths(report: ViewData, changes: readonly ReviewChange[]): string[] {
  const classPaths = (report.architecture?.map.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes.map((cls) => cls.path)));
  const nodePaths = listReviewNodes(report).flatMap((node) => (node.location ? [node.location.path] : []));
  const changePaths = changes.flatMap((change) => (change.location ? [change.location.path] : []));

  return [...new Set([...classPaths, ...nodePaths, ...changePaths])];
}

function mapFileTones(changes: readonly ReviewChange[]): Map<string, FileTone> {
  const kinds = new Map<string, Set<string>>();

  for (const change of changes) {
    if (change.location) {
      kinds.set(change.location.path, new Set([...(kinds.get(change.location.path) ?? []), change.kind]));
    }
  }

  return new Map([...kinds].map(([path, found]) => {
    const only = found.size === 1 ? [...found][0] : undefined;

    return [path, only === 'added' || only === 'removed' ? only : 'modified'];
  }));
}

function findRoot(path: string, roots: readonly ProjectRoot[]): ProjectRoot {
  const matches = roots.filter((root) => root.dir !== '' && path.startsWith(`${root.dir}/`));

  return matches.sort((left, right) => right.dir.length - left.dir.length)[0] ?? OTHER_ROOT;
}

function insertFile(root: FolderDraft, segments: readonly string[], file: TreeFile): void {
  let folder = root;

  for (const segment of segments) {
    const child = folder.folders.get(segment) ?? { key: `${folder.key}/${segment}`, name: segment, folders: new Map(), files: [] };

    folder.folders.set(segment, child);
    folder = child;
  }

  folder.files.push(file);
}

function buildFolder(draft: FolderDraft, compact: boolean): TreeFolder {
  const folders = [...draft.folders.values()].map((child) => buildFolder(child, true)).sort((left, right) => left.name.localeCompare(right.name));
  const files = [...draft.files].sort((left, right) => left.name.localeCompare(right.name));
  const [only] = folders;

  if (compact && files.length === 0 && folders.length === 1 && only !== undefined) {
    return { ...only, name: `${draft.name}/${only.name}` };
  }

  const changedCount = files.filter((file) => file.tone !== undefined).length + folders.reduce((sum, folder) => sum + folder.changedCount, 0);

  return { key: draft.key, name: draft.name, folders, files, changedCount };
}

export function buildFileTree(report: ViewData, changes: readonly ReviewChange[]): TreeFolder[] {
  const roots = listProjectRoots(report);
  const tones = mapFileTones(changes);
  const drafts = new Map<ProjectRoot, FolderDraft>();

  for (const path of listFilePaths(report, changes)) {
    const root = findRoot(path, roots);
    const draft = drafts.get(root) ?? { key: root.key, name: root.name, folders: new Map(), files: [] };
    const segments = (root.dir === '' ? path : path.slice(root.dir.length + 1)).split('/');

    insertFile(draft, segments.slice(0, -1), { path, name: segments.at(-1) ?? path, tone: tones.get(path) });
    drafts.set(root, draft);
  }

  return [...roots, OTHER_ROOT].flatMap((root) => {
    const draft = drafts.get(root);

    return draft ? [buildFolder(draft, false)] : [];
  });
}

export function filterFileTree(folders: readonly TreeFolder[], changedOnly: boolean): TreeFolder[] {
  if (!changedOnly) {
    return [...folders];
  }

  return folders.filter((folder) => folder.changedCount > 0).map((folder) => ({
    ...folder,
    folders: filterFileTree(folder.folders, true),
    files: folder.files.filter((file) => file.tone !== undefined),
  }));
}
