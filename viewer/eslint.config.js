import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import noComments from 'eslint-plugin-no-comments';
import vueParser from 'vue-eslint-parser';
import testSpecs from './eslint-rules/test-specs.js';

const abbreviations = [
  'rec', 'el', 'op', 'col', 'btn', 'err', 'tr', 'ed', 'cs', 'ctx', 'dlg', 'sel', 'st', 'cur', 'opts', 'opt', 'doc', 'ev',
  'cb', 'fn', 'msg', 'val', 'sec', 'req', 'res', 'len', 'def', 'num', 'grp', 'str', 'fld', 'idx', 'cnt', 'tmp', 'rows', 'data',
  'result', 'items', 'ids', 'info',
];

const allowedComments = ['eslint-', '@ts-expect-error', '/ <reference', '\\*'];

const conditionalClassItem = {
  selector: "ArrayExpression > LogicalExpression[operator='&&'][right.type='Literal']",
  message: 'Use object syntax for conditional classes: { name: condition }.',
};

const templateSyntax = [
  {
    selector: 'VOnExpression AssignmentExpression, VOnExpression UpdateExpression',
    message: 'Bind a named function instead of assigning inside an event handler.',
  },
  {
    selector: 'VExpressionContainer ConditionalExpression',
    message: 'Move the ternary into a computed value or a named helper in script.',
  },
  conditionalClassItem,
  {
    selector: "VAttribute[directive=true][key.name.name='bind'][key.argument.name='class'] LogicalExpression",
    message: 'Name the class condition in script instead of combining it with && or || inside :class.',
  },
];

export default [
  { ignores: ['dist/**', 'node_modules/**', 'scripts/**'] },
  ...vue.configs['flat/base'],
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser, sourceType: 'module' },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parser: vueParser, parserOptions: { parser: tseslint.parser, sourceType: 'module' } },
  },
  {
    files: ['**/*.ts', '**/*.vue'],
    plugins: { sonarjs, 'no-comments': noComments },
    rules: {
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
      'max-statements': ['error', 15],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'no-nested-ternary': 'error',
      'sonarjs/cognitive-complexity': ['error', 15],
      'id-length': ['error', { min: 2, properties: 'never', exceptions: ['_'] }],
      'id-denylist': ['error', ...abbreviations],
      'no-comments/disallowComments': ['error', { allow: allowedComments }],
      'vue/max-lines-per-block': ['error', { script: 250, template: 150, style: 200, skipBlankLines: true }],
      'vue/max-template-depth': ['error', { maxDepth: 6 }],
      'no-restricted-syntax': ['error', conditionalClassItem],
      'vue/no-restricted-syntax': ['error', ...templateSyntax],
      'vue/v-on-handler-style': ['error', ['method', 'inline']],
    },
  },
  {
    files: ['**/*.vue'],
    rules: { 'max-lines': 'off' },
  },
  {
    files: ['**/*.test.ts', 'e2e/**', 'src/test/**', '*.config.ts', '*.config.js'],
    rules: {
      'max-lines-per-function': 'off',
      'max-statements': 'off',
      'max-lines': 'off',
      'max-depth': 'off',
      'max-params': 'off',
      'sonarjs/cognitive-complexity': 'off',
    },
  },
  {
    files: ['**/*.test.ts', 'e2e/**/*.e2e.ts'],
    plugins: { digua: testSpecs },
    rules: { 'digua/test-specs': 'error' },
  },
];
