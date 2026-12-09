import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const viewerRoot = path.resolve(here, '../..');
export const repositoryRoot = path.resolve(viewerRoot, '..');
export const fixtureRoot = path.join(viewerRoot, 'e2e/fixtures');
export const diguaBinary = process.env.DIGUA_BIN ?? path.join(repositoryRoot, 'target/debug/digua');
