interface FolderEntry {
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
const WINDOWS_SEPARATOR = '\\';
const WINDOWS_DRIVE_PATTERN = /^[A-Za-z]:(?:[\\/]|$)/;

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
  if (path === place.path) {
    return true;
  }

  if (place.path.endsWith(SEPARATOR) || place.path.endsWith(WINDOWS_SEPARATOR)) {
    return path.startsWith(place.path);
  }

  return path.startsWith(place.path + SEPARATOR) || path.startsWith(place.path + WINDOWS_SEPARATOR);
}

function listUncCrumbs(path: string): FolderCrumb[] {
  const segments = path.slice(2).split(WINDOWS_SEPARATOR).filter((segment) => segment !== '');

  if (segments.length < 2) {
    return [{ name: path, path }];
  }

  const root = `${WINDOWS_SEPARATOR}${WINDOWS_SEPARATOR}${segments[0]}${WINDOWS_SEPARATOR}${segments[1]}`;
  const crumbs: FolderCrumb[] = [{ name: root, path: `${root}${WINDOWS_SEPARATOR}` }];
  const rest = segments.slice(2);

  rest.forEach((name, index) => crumbs.push({ name, path: `${root}${WINDOWS_SEPARATOR}${rest.slice(0, index + 1).join(WINDOWS_SEPARATOR)}` }));

  return crumbs;
}

function listDriveCrumbs(path: string): FolderCrumb[] {
  const drive = path.slice(0, 2);
  const rootPath = `${drive}${WINDOWS_SEPARATOR}`;
  const names = path.slice(2).split(/[\\/]/).filter((name) => name !== '');
  const crumbs: FolderCrumb[] = [{ name: rootPath, path: rootPath }];

  names.forEach((name, index) => crumbs.push({ name, path: `${rootPath}${names.slice(0, index + 1).join(WINDOWS_SEPARATOR)}` }));

  return crumbs;
}

export function listFolderCrumbs(path: string): FolderCrumb[] {
  if (path.startsWith(`${WINDOWS_SEPARATOR}${WINDOWS_SEPARATOR}`)) {
    return listUncCrumbs(path);
  }

  if (WINDOWS_DRIVE_PATTERN.test(path)) {
    return listDriveCrumbs(path);
  }

  const names = path.split(SEPARATOR).filter((name) => name !== '');
  const crumbs: FolderCrumb[] = [{ name: SEPARATOR, path: SEPARATOR }];

  names.forEach((name, index) => crumbs.push({ name, path: SEPARATOR + names.slice(0, index + 1).join(SEPARATOR) }));

  return crumbs;
}
