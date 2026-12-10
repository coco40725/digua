import fs from 'node:fs';
import path from 'node:path';

export interface ProjectCandidate {
  kind: 'config' | 'inferred';
  path: string;
}

const CONFIG_FILE_NAMES = ['tsconfig.json', 'jsconfig.json'];
const PACKAGE_FILE_NAME = 'package.json';
const SOURCE_FILE_PATTERN = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const SKIPPED_DIRECTORY_NAMES = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'bin', 'obj', 'target']);

export function findProjectCandidates(repositoryRoot: string): ProjectCandidate[] {
  const directories = listSourceDirectories(repositoryRoot);
  const configPaths = directories.flatMap(listConfigFiles);
  const configDirectories = configPaths.map((configPath) => path.dirname(configPath));
  const inferredRoots = directories.filter((directory) => fs.existsSync(path.join(directory, PACKAGE_FILE_NAME)) && !isCoveredByConfig(directory, configDirectories));

  return [
    ...configPaths.map((configPath): ProjectCandidate => ({ kind: 'config', path: configPath })),
    ...inferredRoots.map((directory): ProjectCandidate => ({ kind: 'inferred', path: directory })),
  ];
}

export function listSourceDirectories(root: string): string[] {
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const childDirectories = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED_DIRECTORY_NAMES.has(entry.name))
    .map((entry) => path.join(root, entry.name));

  return [root, ...childDirectories.flatMap(listSourceDirectories)];
}

function listConfigFiles(directory: string): string[] {
  return CONFIG_FILE_NAMES.map((name) => path.join(directory, name)).filter((configPath) => fs.existsSync(configPath));
}

export function listInferredSourceFiles(projectRoot: string): string[] {
  return listOwnDirectories(projectRoot, projectRoot).flatMap((directory) =>
    fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && isSourceFileName(entry.name))
      .map((entry) => path.join(directory, entry.name)),
  );
}

function listOwnDirectories(directory: string, projectRoot: string): string[] {
  const isOtherProject = directory !== projectRoot && [...CONFIG_FILE_NAMES, PACKAGE_FILE_NAME].some((name) => fs.existsSync(path.join(directory, name)));

  if (isOtherProject) {
    return [];
  }

  const childDirectories = fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED_DIRECTORY_NAMES.has(entry.name))
    .map((entry) => path.join(directory, entry.name));

  return [directory, ...childDirectories.flatMap((child) => listOwnDirectories(child, projectRoot))];
}

function isSourceFileName(fileName: string): boolean {
  return SOURCE_FILE_PATTERN.test(fileName) && !fileName.endsWith('.d.ts') && !fileName.endsWith('.min.js');
}

function isCoveredByConfig(directory: string, configDirectories: string[]): boolean {
  return configDirectories.some((configDirectory) => {
    const relativePath = path.relative(configDirectory, directory);

    return !relativePath.startsWith('..') && !path.isAbsolute(relativePath);
  });
}
