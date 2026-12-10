export interface FolderEntry {
  name: string;
  path: string;
  isRepository: boolean;
}

export interface FolderPlace {
  label: string;
  path: string;
}

export interface FolderListing {
  path: string;
  parent: string | null;
  isRepository: boolean;
  folders: FolderEntry[];
  places: FolderPlace[];
}

export interface FolderCrumb {
  name: string;
  path: string;
}

const SEPARATOR = '/';

interface FolderEntryFields {
  name: string;
  path: string;
  is_repository: boolean;
}

const toFolderEntry = (fields: FolderEntryFields): FolderEntry => ({ name: fields.name, path: fields.path, isRepository: fields.is_repository });

export function parseFolderListing(text: string): FolderListing {
  const fields = JSON.parse(text) as { path: string; parent: string | null; is_repository: boolean; folders: FolderEntryFields[]; places: FolderPlace[] };

  return {
    path: fields.path,
    parent: fields.parent,
    isRepository: fields.is_repository,
    folders: fields.folders.map(toFolderEntry),
    places: fields.places,
  };
}

export function isInsidePlace(path: string, place: FolderPlace): boolean {
  return path === place.path || path.startsWith(place.path + SEPARATOR);
}

export function listFolderCrumbs(path: string): FolderCrumb[] {
  const names = path.split(SEPARATOR).filter((name) => name !== '');
  const crumbs: FolderCrumb[] = [{ name: SEPARATOR, path: SEPARATOR }];

  names.forEach((name, index) => crumbs.push({ name, path: SEPARATOR + names.slice(0, index + 1).join(SEPARATOR) }));

  return crumbs;
}
