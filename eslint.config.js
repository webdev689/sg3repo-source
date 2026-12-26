// TypeScript checks shapes and Prettier owns layout; ESLint holds what neither does: promises left floating or
// handed where none is awaited, switches that miss a case, readable names, no types brought in by a reference, and a
// few traps. The promise rules come with the type-checked preset.
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** Short names everyone reads at a glance: loop counters, axes, and a few universal terms. */
const SHORT_NAMES = ['i', 'j', 'k', 'x', 'y', 'z', 'w', 'h', 'a', 'b', 't', 'n', 'dt', 'id', 'ok', 'ui', 'up', 'to'];

export default defineConfig(
  // ESLint does not read .gitignore, so what git ignores, and the toolkit kept as its author ships it, are named here.
  globalIgnores([
    'node_modules/',
    'dist/',
    'generated/',
    '**/.wrangler/',
    'target/',
    'desktop/out/',
    'tools/guns/out/',
    'tools/guns/page/guns/',
    'tools/guns/page/range/',
    '.claude/worktrees/',
    'bible/',
    'tools/claude-toolkit/',
    '.claude/',
    'graphify-out/',
    '.serena/',
  ]),
  {
    files: ['**/*.{ts,mts,cts,tsx,js,mjs,cjs}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // node:test's calls return promises the runner itself awaits.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test', 'describe', 'it'] }] },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'id-length': ['error', { min: 3, exceptions: SHORT_NAMES, properties: 'never' }],
      'eqeqeq': ['error', 'always'],
      'no-self-compare': 'error',
      // A reference would bring a project types it does not hold, Node's into the client among them.
      '@typescript-eslint/triple-slash-reference': ['error', { path: 'never', types: 'never', lib: 'never' }],
    },
  },
  {
    // The desktop app's preload runs sandboxed, where Electron gives a script `require` and no imports.
    files: ['desktop/src/preload.cts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // ChatGPT's mission keeps its own short names, so each line can be held against the line it came from. The survey
    // of its regions shares them.
    files: [
      'client/src/mission/**',
      'tools/survey/**',
      'client/src/platform/portrait/{head,pen,painter,soldierRank,portraitMood}.ts',
      'shared/crew/look.ts',
    ],
    rules: { 'id-length': 'off' },
  },
  {
    // ChatGPT's website is plain, untyped scripts that share what each declares at its top, in the order the page
    // loads them: linted without types, with its own short names.
    files: ['site/*.js', 'site/launcher/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { sourceType: 'script' },
    rules: { 'id-length': 'off', '@typescript-eslint/no-unused-vars': ['error', { vars: 'local' }] },
  },
  {
    // The guns drawn in code are plain, untyped scripts. The page's share what each declares at its top, in the order
    // it loads them, and the rest are Node's own CommonJS. They keep the renderer's short names.
    files: ['tools/guns/**/*.{js,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { sourceType: 'script' },
    rules: {
      'id-length': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { vars: 'local' }],
    },
  },
);
