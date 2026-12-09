import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { repositoryRoot } from './paths';

const IDENTITY = ['-c', 'user.name=digua', '-c', 'user.email=digua@example.com'];
const DEMO = path.join(repositoryRoot, 'fixtures/demo');

export const GITLAB_URL = 'https://gitlab.example.com/shop/shop.git';
export const MERGE_REQUEST_LINK = 'https://gitlab.example.com/shop/shop/-/merge_requests/12';

export function runGit(repository: string, ...args: string[]): string {
  return execFileSync('git', ['-C', repository, ...IDENTITY, ...args], { encoding: 'utf8' }).trim();
}

function commitSide(repository: string, side: 'base' | 'head', message: string): void {
  cpSync(path.join(DEMO, side), repository, { recursive: true });
  writeFileSync(path.join(repository, '.digua-e2e'), side);
  runGit(repository, 'add', '-A');
  runGit(repository, 'commit', '--quiet', '-m', message);
}

export function createShopRepository(root: string, name = 'shop'): string {
  const repository = path.join(root, name);

  mkdirSync(repository, { recursive: true });
  runGit(repository, 'init', '--quiet', '--initial-branch=main');
  commitSide(repository, 'base', 'base');
  runGit(repository, 'checkout', '--quiet', '-b', 'feature/order-audit');
  commitSide(repository, 'head', '訂單改金額時寫稽核紀錄');
  runGit(repository, 'checkout', '--quiet', 'main');

  return repository;
}

export function createPlainRepository(root: string, name: string): string {
  const repository = path.join(root, name);

  mkdirSync(path.join(repository, 'src'), { recursive: true });
  writeFileSync(path.join(repository, 'src/index.ts'), 'export const ready = true;\n');
  runGit(repository, 'init', '--quiet', '--initial-branch=main');
  runGit(repository, 'add', '-A');
  runGit(repository, 'commit', '--quiet', '-m', 'init');

  return repository;
}

export function attachGitLabOrigin(root: string, repository: string): void {
  const bare = path.join(root, 'origin.git');

  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', bare]);
  runGit(repository, 'remote', 'add', 'origin', GITLAB_URL);
  runGit(repository, 'config', `url.${bare}.insteadOf`, GITLAB_URL);
  runGit(repository, 'push', '--quiet', 'origin', 'main', 'feature/order-audit', 'feature/order-audit:refs/merge-requests/12/head');
  runGit(repository, 'fetch', '--quiet', 'origin');
  runGit(repository, 'remote', 'set-head', 'origin', 'main');
}

export function mergeFeatureIntoMain(repository: string): void {
  runGit(repository, 'merge', '--quiet', '--no-ff', '-m', 'Merge !12', 'feature/order-audit');
  runGit(repository, 'branch', '--quiet', '-D', 'feature/order-audit');
  runGit(repository, 'push', '--quiet', 'origin', 'main', ':feature/order-audit');
}
