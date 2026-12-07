import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const viewerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.resolve(viewerRoot, '../crates/cli/assets/report-template.html');

const bundle = await build({
  entryPoints: [path.join(viewerRoot, 'src/main.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  legalComments: 'none',
  write: false,
});
const script = bundle.outputFiles[0].text.replaceAll('</script', '<\\/script');
const style = await readFile(path.join(viewerRoot, 'src/viewer.css'), 'utf8');
const template = await readFile(path.join(viewerRoot, 'src/template.html'), 'utf8');
const html = template.replace('__DIGUA_STYLE__', () => style).replace('__DIGUA_SCRIPT__', () => script);

if (!html.includes('__DIGUA_DATA__') || html.split('__DIGUA_DATA__').length !== 2) {
  throw new Error('the template must contain exactly one __DIGUA_DATA__ placeholder');
}

await writeFile(outputPath, html);
console.log(`wrote ${path.relative(process.cwd(), outputPath)} (${Math.round(html.length / 1024)} KB)`);
