import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const viewerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtPath = path.join(viewerRoot, 'dist/index.html');
const outputPath = path.resolve(viewerRoot, '../crates/cli/assets/report-template.html');
const html = await readFile(builtPath, 'utf8');

const dataElement = '<script id="digua-data" type="application/json">__DIGUA_DATA__</script>';

if (html.split('__DIGUA_DATA__').length !== 2 || !html.includes(dataElement)) {
  throw new Error(`the built page must contain exactly one ${dataElement}, which digua fills with gzip+base64 data`);
}

if (/<script[^>]+src=|<link[^>]+href=/.test(html)) {
  throw new Error('the built page must inline every script and stylesheet');
}

await writeFile(outputPath, html);
console.log(`wrote ${path.relative(process.cwd(), outputPath)} (${Math.round(html.length / 1024)} KB)`);
