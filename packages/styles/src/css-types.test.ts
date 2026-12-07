import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { expect, it } from 'vitest';

/**
 * A script that imports the prebuilt CSS for its side effect type-checks
 * in a consumer's project: TypeScript 6 checks such imports
 * (`noUncheckedSideEffectImports`), so each CSS entry resolves to
 * `css.d.ts` through its `types` condition. Resolved from inside the
 * package, as the package itself, without this repository's
 * `uniaria-source` condition, as a consumer's TypeScript resolves it.
 */
const fixture = fileURLToPath(
  new URL('../css-import.fixture.ts', import.meta.url),
);
const imports = [
  '@uniaria/styles/css',
  '@uniaria/styles/css/layered',
  '@uniaria/styles/css/tokens.css',
  '@uniaria/styles/css/checkbox.css',
];

it('resolves every CSS entry to its declaration', () => {
  for (const specifier of imports) {
    const { resolvedModule } = ts.resolveModuleName(
      specifier,
      fixture,
      {
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      },
      ts.sys,
    );
    expect(resolvedModule?.resolvedFileName, specifier).toBe(
      fileURLToPath(new URL('../css.d.ts', import.meta.url)),
    );
  }
});

it('type-checks a script that imports the CSS', () => {
  const host = ts.createCompilerHost({});
  const source = imports
    .map((specifier) => `import '${specifier}';\n`)
    .join('');
  const readFile = host.readFile.bind(host);
  host.readFile = (file) => (file === fixture ? source : readFile(file));
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (file) => file === fixture || fileExists(file);
  const program = ts.createProgram(
    [fixture],
    {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
      noUncheckedSideEffectImports: true,
      noEmit: true,
      types: [],
      strict: true,
    },
    host,
  );
  const diagnostics = ts.getPreEmitDiagnostics(program);
  expect(
    ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: (name) => name,
      getCurrentDirectory: ts.sys.getCurrentDirectory,
      getNewLine: () => '\n',
    }),
  ).toBe('');
}, 30_000);
