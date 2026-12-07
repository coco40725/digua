import { ref } from 'vue';
import { mapFileCardKeys, mapFileClasses } from '../lib/file-cards';
import { buildFileTree, type TreeFolder } from '../lib/file-tree';
import type { ImpactReport } from '../lib/report-model';
import type { ReviewChange } from '../lib/review-changes';

function listOpenFolders(folders: readonly TreeFolder[]): string[] {
  return folders.flatMap((folder) => (folder.changedCount > 0 ? [folder.key, ...listOpenFolders(folder.folders)] : []));
}

export function useFileTree(report: ImpactReport, changes: readonly ReviewChange[]) {
  const fileTree = buildFileTree(report, changes);
  const changedOnly = ref({ review: true, architecture: false });
  const openFolders = ref(new Set([...fileTree.map((project) => project.key), ...listOpenFolders(fileTree)]));
  const activeFile = ref<string>();

  function toggleFolder(key: string): void {
    const next = new Set(openFolders.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    openFolders.value = next;
  }

  return { fileTree, fileClasses: mapFileClasses(report), fileCardKeys: mapFileCardKeys(report), changedOnly, openFolders, activeFile, toggleFolder };
}
