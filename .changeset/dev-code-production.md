---
'@uniaria/core': minor
'@uniaria/elements': patch
'@uniaria/react': patch
'@uniaria/vue': patch
---

Production builds drop UniAria's development checks and warnings. A bundler that resolves the `production` condition, as Vite and webpack do in a production build, gets a version of `@uniaria/core`'s development module (`#dev` in its package.json `imports`) whose `isDevelopmentMode` is the literal `false`, so it removes every check behind it and every `warn()` call with its message: 3 to 7% of each entry point, brotlied. Other bundlers keep the checks and skip them at run time, as before. `@uniaria/core/dom` exports `isDevelopmentMode`, the constant to put a costly check of your own behind; `isDevelopment()` stays. A page that loads UniAria's files through an import map maps `#dev` too.
