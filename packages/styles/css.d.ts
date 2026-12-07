/**
 * The types of the prebuilt CSS entries (`@uniaria/styles/css`,
 * `/css/layered` and `/css/<file>.css`): a stylesheet imported from a
 * script for its side effect exports nothing. TypeScript's
 * `noUncheckedSideEffectImports`, on by default since TypeScript 6, needs a
 * declaration to resolve such an import, and the `*.css` declarations
 * bundlers ship (`vite/client`) don't match `@uniaria/styles/css`, which
 * doesn't end in `.css`. Bundlers skip the `types` condition and load the
 * CSS itself.
 */
export {};
