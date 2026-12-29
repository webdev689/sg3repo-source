// This offline tool runs as plain JavaScript in Node and in an inline browser script.
import tseslint from 'typescript-eslint';
import base from '../../eslint.config.js';

export default [
  ...base,
  {
    files: ['*.js', '*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    rules: { ...tseslint.configs.disableTypeChecked.rules, 'id-length': 'off' },
  },
];
