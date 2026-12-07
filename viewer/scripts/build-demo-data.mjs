import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const viewerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(viewerRoot, '..');
const fixtureRoot = path.join(repositoryRoot, 'fixtures/demo');
const outputPath = path.join(viewerRoot, 'demo/report.json');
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

  const html = readFileSync(path.join(reportDirectory, 'report.html'), 'utf8');
  const embedded = html.split('<script id="digua-data" type="application/json">')[1]?.split('</script>')[0];

  if (!embedded) {
    throw new Error('report.html has no embedded data');
  }

  writeFileSync(outputPath, JSON.stringify(JSON.parse(embedded), null, 2) + '\n');
  console.log(`wrote ${path.relative(process.cwd(), outputPath)}`);
} finally {
  rmSync(workspace, { recursive: true, force: true });
}
