import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const viewerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(viewerRoot, '..');
const fixtureRoot = path.join(repositoryRoot, 'fixtures/demo');
const outputPath = path.join(viewerRoot, 'demo/report.json');
const focusOutputPath = path.join(viewerRoot, 'demo/focus.json');
const demoFocus = ['--name', 'order-audit', '--seed', 'card:cs:Shop.Api.Orders.OrderAudit', '--seed', 'table:shop.orders', '--show', 'card:external:Sentry'];
const csharpExtractor = process.env.DIGUA_CSHARP_EXTRACTOR;
const typescriptExtractor = path.join(repositoryRoot, 'extractors/typescript/dist/digua-extractor-typescript.cjs');
const schemaDump = 'fixtures/demo/base/schema.sql';
const sourceUrlTemplate = 'https://gitlab.example.com/shop/shop/-/blob/{revision}/{path}#L{line}';

if (!csharpExtractor) {
  throw new Error('set DIGUA_CSHARP_EXTRACTOR to the built digua-extractor-csharp.dll');
}

const workspace = mkdtempSync(path.join(tmpdir(), 'digua-demo-'));
const demoRepository = path.join(workspace, 'shop');
const git = (...args) => execFileSync('git', ['-C', demoRepository, '-c', 'user.name=digua', '-c', 'user.email=digua@example.com', ...args], { stdio: 'inherit' });

try {
  cpSync(path.join(fixtureRoot, 'base'), demoRepository, { recursive: true });
  git('init', '--quiet');
  git('add', '.');
  git('commit', '--quiet', '-m', 'base');
  cpSync(path.join(fixtureRoot, 'head'), demoRepository, { recursive: true });
  git('add', '.');
  git('commit', '--quiet', '-m', 'head');

  const reportDirectory = path.join(workspace, 'report');

  execFileSync('cargo', [
    'run', '--quiet', '--package', 'digua-cli', '--',
    'analyze', '--base', 'HEAD~1', '--head', 'HEAD', '--repo', demoRepository,
    '--csharp-extractor', csharpExtractor, '--typescript-extractor', typescriptExtractor, '--out', reportDirectory,
    '--schema-dump', schemaDump, '--source-url', sourceUrlTemplate,
  ], { cwd: repositoryRoot, stdio: 'inherit' });

  const viewDataJson = readFileSync(path.join(reportDirectory, 'view-data.json'), 'utf8');

  writeFileSync(outputPath, JSON.stringify(JSON.parse(viewDataJson), null, 2) + '\n');
  console.log(`wrote ${path.relative(process.cwd(), outputPath)}`);

  execFileSync('cargo', ['run', '--quiet', '--package', 'digua-cli', '--', 'focus', '--report', reportDirectory, ...demoFocus], { cwd: repositoryRoot, stdio: 'inherit' });

  const focusJson = readFileSync(path.join(reportDirectory, 'focus.json'), 'utf8');

  writeFileSync(focusOutputPath, JSON.stringify(JSON.parse(focusJson), null, 2) + '\n');
  console.log(`wrote ${path.relative(process.cwd(), focusOutputPath)}`);
} finally {
  rmSync(workspace, { recursive: true, force: true });
}
