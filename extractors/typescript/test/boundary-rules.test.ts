import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoundaryRuleEntry } from '../src/snapshot/snapshot-model.ts';
import { extractInlineProject } from './inline-snapshot.ts';

const CONFIG = `
const UI = '^src/ui/';
const forbid = (name, from, to) => ({ name, severity: 'error', from, to });

module.exports = {
  forbidden: [
    forbid('ui-not-data', { path: UI }, { path: '^src/data/' }),
    forbid('model-only-lib', { path: '^src/model/' }, { path: '^src/', pathNot: ['^src/model/', '^src/lib/'] }),
    forbid('features-separate', { path: '^src/features/([^/]+)/' }, { path: '^src/features/', pathNot: '^src/features/$1/' }),
    forbid('no-circular', {}, { circular: true }),
    { name: 'switched-off', severity: 'off', from: {}, to: { path: '^src/' } },
  ],
};
`;

const SOURCES = {
  'src/ui/Button.ts': `import { store } from '../data/store.ts';\nimport { format } from '../lib/format.ts';\nexport const Button = () => format(store);\n`,
  'src/data/store.ts': `export const store = 1;\n`,
  'src/lib/format.ts': `export const format = (value: number) => String(value);\n`,
  'src/model/order.ts': `import { format } from '../lib/format.ts';\nimport { Button } from '../ui/Button.ts';\nexport const order = () => [format(1), Button()];\n`,
  'src/features/a/x.ts': `import { y } from '../b/y.ts';\nimport { z } from './z.ts';\nexport const x = () => y + z;\n`,
  'src/features/a/z.ts': `export const z = 1;\n`,
  'src/features/b/y.ts': `export const y = 1;\n`,
};

const SNAPSHOT = extractInlineProject({ '.dependency-cruiser.cjs': CONFIG, ...SOURCES });
const CONFIG_ENTRY = SNAPSHOT.boundary_configs?.[0];

function findRule(name: string): BoundaryRuleEntry | undefined {
  return CONFIG_ENTRY?.rules.find((rule) => rule.name === name);
}

function describeChecks(name: string): string[] {
  return (findRule(name)?.checks ?? []).map((check) => `${check.from} -> ${check.to}${check.violation ? ' violation' : ''}`).sort();
}

test('a config built from constants and helper calls is read by running it', () => {
  assert.equal(CONFIG_ENTRY?.status, 'read');
  assert.deepEqual(CONFIG_ENTRY?.skipped_rules, ['no-circular', 'switched-off']);
});

test('a rule covers only imports whose target falls in its to.path', () => {
  assert.deepEqual(describeChecks('ui-not-data'), ['src/ui/Button.ts -> src/data/store.ts violation']);
});

test('a target excluded by pathNot is covered but allowed', () => {
  assert.deepEqual(describeChecks('model-only-lib'), ['src/model/order.ts -> src/lib/format.ts', 'src/model/order.ts -> src/ui/Button.ts violation']);
});

test('a group captured in from fills $1 in pathNot', () => {
  assert.deepEqual(describeChecks('features-separate'), ['src/features/a/x.ts -> src/features/a/z.ts', 'src/features/a/x.ts -> src/features/b/y.ts violation']);
});

test('a config that needs require is marked unreadable instead of being run with file access', () => {
  const snapshot = extractInlineProject({ '.dependency-cruiser.cjs': `const fs = require('fs');\nmodule.exports = { forbidden: [] };\n`, ...SOURCES });

  assert.equal(snapshot.boundary_configs?.[0]?.status, 'unreadable');
  assert.deepEqual(snapshot.boundary_configs?.[0]?.rules, []);
});

test('a project without a dependency-cruiser config has no boundary configs', () => {
  assert.equal(extractInlineProject(SOURCES).boundary_configs, undefined);
});
