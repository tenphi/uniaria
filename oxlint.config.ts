/**
 * Oxlint's configuration: ESLint's recommended rules and typescript-eslint's
 * recommended and stylistic ones, as Oxlint implements them, the
 * architecture boundaries (AGENTS.md → Architecture rules), and the Tasty
 * plugin's strict rules where Tasty styles live. Oxlint runs ESLint plugins
 * through `jsPlugins` and reads `eslint-disable` comments too.
 */

import tasty from '@tenphi/eslint-plugin-tasty';
import { defineConfig } from 'oxlint';

/** Framework and adapter imports that never belong in `@uniaria/core`. */
const FRAMEWORKS = {
  group: [
    'react',
    'react/*',
    'react-dom',
    'react-dom/*',
    'preact',
    'preact/*',
    'vue',
    'vue/*',
    'solid-js',
    'solid-js/*',
    'svelte',
    'svelte/*',
    'lit',
    'lit/*',
    '@uniaria/react',
    '@uniaria/vue',
    '@uniaria/elements',
    '@uniaria/testing',
  ],
  message:
    '@uniaria/core is framework-free. Framework code belongs in an adapter package.',
};

/** `@uniaria/styles` tests and their helpers, which mount components. */
const STYLES_TESTS = [
  'packages/styles/src/**/*.test.{ts,tsx}',
  'packages/styles/src/testing/**',
];

/** ESLint's recommended rules. */
const RECOMMENDED = {
  'constructor-super': 'error',
  'for-direction': 'error',
  'getter-return': 'error',
  'no-async-promise-executor': 'error',
  'no-case-declarations': 'error',
  'no-class-assign': 'error',
  'no-compare-neg-zero': 'error',
  'no-cond-assign': 'error',
  'no-const-assign': 'error',
  'no-constant-binary-expression': 'error',
  'no-constant-condition': 'error',
  'no-control-regex': 'error',
  'no-debugger': 'error',
  'no-delete-var': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-empty': 'error',
  'no-empty-character-class': 'error',
  'no-empty-pattern': 'error',
  'no-empty-static-block': 'error',
  'no-ex-assign': 'error',
  'no-extra-boolean-cast': 'error',
  'no-fallthrough': 'error',
  'no-func-assign': 'error',
  'no-global-assign': 'error',
  'no-import-assign': 'error',
  'no-invalid-regexp': 'error',
  'no-irregular-whitespace': 'error',
  'no-loss-of-precision': 'error',
  'no-misleading-character-class': 'error',
  'no-new-native-nonconstructor': 'error',
  'no-nonoctal-decimal-escape': 'error',
  'no-obj-calls': 'error',
  'no-prototype-builtins': 'error',
  'no-redeclare': 'error',
  'no-regex-spaces': 'error',
  'no-self-assign': 'error',
  'no-setter-return': 'error',
  'no-shadow-restricted-names': 'error',
  'no-sparse-arrays': 'error',
  'no-this-before-super': 'error',
  'no-unassigned-vars': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-unused-labels': 'error',
  'no-unused-private-class-members': 'error',
  'no-useless-backreference': 'error',
  'no-useless-catch': 'error',
  'no-useless-escape': 'error',
  'no-with': 'error',
  'preserve-caught-error': 'error',
  'require-yield': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
} as const;

/** typescript-eslint's recommended and stylistic rules. */
const TYPESCRIPT = {
  'no-array-constructor': 'error',
  'no-empty-function': 'error',
  'no-unused-expressions': 'error',
  'typescript/adjacent-overload-signatures': 'error',
  'typescript/array-type': 'error',
  'typescript/ban-ts-comment': 'error',
  'typescript/ban-tslint-comment': 'error',
  'typescript/class-literal-property-style': 'error',
  'typescript/consistent-generic-constructors': 'error',
  'typescript/consistent-indexed-object-style': 'error',
  'typescript/consistent-type-assertions': 'error',
  'typescript/consistent-type-definitions': 'error',
  'typescript/no-confusing-non-null-assertion': 'error',
  'typescript/no-duplicate-enum-values': 'error',
  'typescript/no-empty-object-type': 'error',
  'typescript/no-explicit-any': 'error',
  'typescript/no-extra-non-null-assertion': 'error',
  'typescript/no-inferrable-types': 'error',
  'typescript/no-misused-new': 'error',
  'typescript/no-namespace': 'error',
  'typescript/no-non-null-asserted-optional-chain': 'error',
  'typescript/no-require-imports': 'error',
  'typescript/no-this-alias': 'error',
  'typescript/no-unnecessary-type-constraint': 'error',
  'typescript/no-unsafe-declaration-merging': 'error',
  'typescript/no-unsafe-function-type': 'error',
  'typescript/no-wrapper-object-types': 'error',
  'typescript/prefer-as-const': 'error',
  'typescript/prefer-for-of': 'error',
  'typescript/prefer-function-type': 'error',
  'typescript/prefer-namespace-keyword': 'error',
  'typescript/triple-slash-reference': 'error',
} as const;

/** The checks TypeScript's compiler makes, so typescript-eslint turns them off. */
const CHECKED_BY_TYPESCRIPT = Object.fromEntries(
  [
    'constructor-super',
    'getter-return',
    'no-class-assign',
    'no-const-assign',
    'no-dupe-class-members',
    'no-dupe-keys',
    'no-func-assign',
    'no-import-assign',
    'no-new-native-nonconstructor',
    'no-obj-calls',
    'no-redeclare',
    'no-setter-return',
    'no-this-before-super',
    'no-unreachable',
    'no-unsafe-negation',
    'no-with',
  ].map((rule) => [rule, 'off']),
);

/** The Tasty plugin's strict preset; its rules are named `tasty/…`. */
const TASTY_STRICT = tasty.configs.strict.rules;

export default defineConfig({
  plugins: ['typescript'],
  jsPlugins: [{ name: 'tasty', specifier: '@tenphi/eslint-plugin-tasty' }],
  categories: { correctness: 'off' },
  env: { builtin: true, es2024: true },
  ignorePatterns: [
    '**/dist/**',
    '**/node_modules/**',
    'coverage/**',
    'specs/**',
    'references/**',
    'apps/docs/.astro/**',
    'apps/docs/public/demo/**',
    '.claude/worktrees/**',
    // What an evaluated agent wrote (apps/agent-eval).
    'apps/agent-eval/runs/**',
  ],
  rules: {
    ...RECOMMENDED,
    ...TYPESCRIPT,
    'no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      },
    ],
    'typescript/consistent-type-imports': 'error',
    'no-console': ['warn', { allow: ['warn', 'error'] }],
  },
  overrides: [
    {
      files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
      rules: {
        ...CHECKED_BY_TYPESCRIPT,
        'no-var': 'error',
        'prefer-const': 'error',
        'prefer-rest-params': 'error',
        'prefer-spread': 'error',
      },
    },
    {
      files: ['**/*.test.ts', '**/*.test.tsx'],
      rules: {
        'typescript/no-explicit-any': 'off',
        'typescript/no-non-null-assertion': 'off',
      },
    },
    {
      files: [
        'scripts/**/*.mjs',
        'packages/*/scripts/**/*.mjs',
        '*.config.{js,ts}',
        'packages/*/bench/**/*.ts',
        'apps/*/scripts/**/*.mjs',
        'apps/*/*.mjs',
        'apps/*/*.config.ts',
      ],
      env: { node: true },
      rules: { 'no-console': 'off' },
    },
    // The documentation site's live demos run in the browser.
    { files: ['docs/**/*.js'], env: { browser: true } },
    // Tasty styles, checked against the tokens, states and presets the
    // nearest `tasty.config.ts` lists (the documentation site's comes from
    // its theme). `@uniaria/styles`' tests mount components instead.
    {
      files: ['apps/docs/**/*.{ts,tsx}', 'packages/styles/src/**/*.ts'],
      rules: TASTY_STRICT,
    },
    {
      files: STYLES_TESTS,
      rules: Object.fromEntries(
        Object.keys(TASTY_STRICT).map((rule) => [rule, 'off']),
      ),
    },
    // Architecture boundaries (AGENTS.md → Architecture rules). Each block
    // encodes a design decision; change them only with the owner's
    // approval. Later blocks override earlier ones for the files they
    // match, so each repeats FRAMEWORKS.
    {
      files: ['packages/core/src/**/*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [FRAMEWORKS] }],
      },
    },
    {
      files: [
        'packages/core/src/runtime/**/*.ts',
        'packages/core/src/collections/**/*.ts',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              FRAMEWORKS,
              {
                group: [
                  '**/dom',
                  '**/dom/**',
                  '**/components',
                  '**/components/**',
                ],
                message:
                  'runtime/ and collections/ sit below dom/ and components/ and stay DOM-free.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['packages/core/src/dom/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              FRAMEWORKS,
              {
                group: ['**/components', '**/components/**'],
                message:
                  'dom/ sits below components/ and must not import them.',
              },
            ],
          },
        ],
      },
    },
    // @uniaria/styles targets the part markers and state attributes alone,
    // and takes only types from Tasty's entries that load React (styles
    // spec: Changes outside the package).
    {
      files: ['packages/styles/src/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              '@tenphi/tasty',
              '@tenphi/tasty/core',
              '@tenphi/tasty/static',
              '@tenphi/tasty/ssr',
            ].map((name) => ({
              name,
              allowTypeImports: true,
              message:
                'Only types from Tasty entries that load React; the build uses @tenphi/tasty/zero.',
            })),
            patterns: [
              {
                group: [
                  ...FRAMEWORKS.group,
                  '@uniaria/core',
                  '@uniaria/core/*',
                ],
                message:
                  '@uniaria/styles reads no framework or component code; its tests may.',
              },
            ],
          },
        ],
      },
    },
    { files: STYLES_TESTS, rules: { 'no-restricted-imports': 'off' } },
    // Overlays coordinate through the layer stack, not event propagation
    // (design decision 4).
    {
      files: ['packages/core/src/components/**/*.ts'],
      rules: {
        'no-restricted-properties': [
          'error',
          ...['stopPropagation', 'stopImmediatePropagation'].map(
            (property) => ({
              property,
              message:
                'Coordinate overlays through the layer stack, not event propagation (design decision 4).',
            }),
          ),
        ],
      },
    },
    {
      files: ['packages/core/src/components/**/*.test.ts'],
      rules: { 'no-restricted-properties': 'off' },
    },
  ],
});
