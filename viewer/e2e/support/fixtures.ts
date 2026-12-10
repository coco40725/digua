import { test as base } from '@playwright/test';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fixtureRoot, viewerRoot } from './paths';
import { startServe, type RunningServer } from './server';

export interface Workspace {
  root: string;
  home: string;
  env: NodeJS.ProcessEnv;
  start: (extraEnv?: NodeJS.ProcessEnv) => Promise<RunningServer>;
}

export interface DemoReport {
  folder: string;
  server: RunningServer;
}

function createWorkspace(started: RunningServer[]): Workspace {
  const root = mkdtempSync(path.join(tmpdir(), 'digua-e2e-'));
  const home = path.join(root, 'home');

  mkdirSync(home, { recursive: true });

  const env: NodeJS.ProcessEnv = {
    HOME: home,
    XDG_CONFIG_HOME: path.join(root, 'config'),
    XDG_CACHE_HOME: path.join(root, 'cache'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(home, '.gitconfig'),
    DIGUA_NODE: process.execPath,
    DIGUA_DOTNET: process.execPath,
    DIGUA_TYPESCRIPT_EXTRACTOR: path.join(fixtureRoot, 'replay-extractor.cjs'),
    DIGUA_CSHARP_EXTRACTOR: path.join(fixtureRoot, 'empty-extractor.cjs'),
    DIGUA_TERMINAL_COMMAND: '/bin/sh',
  };

  const start = async (extraEnv: NodeJS.ProcessEnv = {}) => {
    const server = await startServe([], { ...env, ...extraEnv });

    started.push(server);

    return server;
  };

  return { root, home, env, start };
}

export const test = base.extend<{ workspace: Workspace; demo: DemoReport }>({
  workspace: async ({}, use) => {
    const started: RunningServer[] = [];
    const workspace = createWorkspace(started);

    await use(workspace);
    started.forEach((server) => server.stop());
    rmSync(workspace.root, { recursive: true, force: true });
  },
  demo: async ({ workspace }, use) => {
    const folder = path.join(workspace.root, 'report');

    mkdirSync(folder, { recursive: true });
    copyFileSync(path.join(viewerRoot, 'demo/report.json'), path.join(folder, 'view-data.json'));
    copyFileSync(path.join(fixtureRoot, 'base-snapshot.json'), path.join(folder, 'base-snapshot.json'));
    copyFileSync(path.join(fixtureRoot, 'head-snapshot.json'), path.join(folder, 'head-snapshot.json'));

    const server = await startServe(['--report', folder], workspace.env);

    await use({ folder, server });
    server.stop();
  },
});

export { expect } from '@playwright/test';
