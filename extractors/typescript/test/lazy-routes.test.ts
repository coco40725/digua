import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

const PAGES = {
  'src/pages/RecordPage.tsx': `export function RecordPage() { return <main />; }\n`,
  'src/pages/ConventionPage.tsx': `export function Component() { return <main />; }\n`,
  'src/pages/WrappedPage.tsx': `export function WrappedPage() { return <main />; }\n`,
  'src/pages/StoredPage.tsx': `export function StoredPage() { return <main />; }\n`,
  'src/pages/ShellLayout.tsx': `export function ShellLayout() { return <main />; }\n`,
  'src/pages/StatusPage.tsx': `export function StatusPage() { return <main />; }\n`,
  'src/lazyPage.ts': `
export function lazyPage(load: () => Promise<unknown>) {
  return async () => ({ Component: await load() });
}
`,
};

const SNAPSHOT = extractInlineProject({
  ...PAGES,
  'src/router.tsx': `
import { createBrowserRouter } from 'react-router';
import { lazyPage } from './lazyPage.ts';

const loadStoredPage = lazyPage(() => import('./pages/StoredPage.tsx').then((pageModule) => pageModule.StoredPage));

export const router = createBrowserRouter([
  { path: '/records', lazy: () => import('./pages/RecordPage.tsx').then((pageModule) => pageModule.RecordPage) },
  { path: '/convention', lazy: () => import('./pages/ConventionPage.tsx') },
  { path: '/wrapped', lazy: lazyPage(() => import('./pages/WrappedPage.tsx').then((pageModule) => pageModule.WrappedPage)) },
  { path: '/stored', lazy: loadStoredPage },
]);
`,
  'src/jsxRoutes.tsx': `
import { createRoutesFromElements, Route } from 'react-router';
import { lazyPage } from './lazyPage.ts';

const loadShell = lazyPage(() => import('./pages/ShellLayout.tsx').then((pageModule) => pageModule.ShellLayout));
const loadStatus = lazyPage(() => import('./pages/StatusPage.tsx').then((pageModule) => pageModule.StatusPage));

export const electricRoutes = createRoutesFromElements(
  <Route path="/electric" lazy={loadShell}>
    <Route path="status" lazy={loadStatus} />
  </Route>,
);
`,
});

function findRoute(route: string) {
  return SNAPSHOT.symbols.find((symbol) => symbol.entrypoint?.route === route);
}

function listRendered(route: string): string[] {
  const routeId = findRoute(route)?.id;

  return SNAPSHOT.edges.filter((edge) => edge.from === routeId && edge.kind === 'renders').map((edge) => edge.to);
}

test('a lazy route renders the export picked in then', () => {
  assert.deepEqual(listRendered('/records'), ['ts:src/pages/RecordPage.tsx:RecordPage']);
});

test('a lazy route without then renders the Component export', () => {
  assert.deepEqual(listRendered('/convention'), ['ts:src/pages/ConventionPage.tsx:Component']);
});

test('a lazy loader wrapped in a helper call still renders the page', () => {
  assert.deepEqual(listRendered('/wrapped'), ['ts:src/pages/WrappedPage.tsx:WrappedPage']);
});

test('a lazy loader stored in a const renders the page it imports', () => {
  assert.deepEqual(listRendered('/stored'), ['ts:src/pages/StoredPage.tsx:StoredPage']);
});

test('a JSX route tree with only lazy loaders becomes routes that render each layer', () => {
  assert.deepEqual(listRendered('/electric/status').sort(), ['ts:src/pages/ShellLayout.tsx:ShellLayout', 'ts:src/pages/StatusPage.tsx:StatusPage']);
});

test('a loader that picks a named export in then renders that export from its own declaration', () => {
  const rendered = SNAPSHOT.edges.filter((edge) => edge.from === 'ts:src/router.tsx:loadStoredPage' && edge.kind === 'renders').map((edge) => edge.to);

  assert.deepEqual(rendered, ['ts:src/pages/StoredPage.tsx:StoredPage']);
});
