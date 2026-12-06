---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
---

Load options from a server (#126). Autocomplete and Combobox take `isLoading` and `loadingDelay` (`loading` and `loading-delay` on the elements): the list is `aria-busy` while loading, `data-loading` appears once a load has lasted `loadingDelay` (1 s), the option count is announced once the load ends, and a Combobox keeps its list open while the matches load. `createAsyncOptions` (`@uniaria/core/async-options`) and `useAsyncOptions` (`@uniaria/react/async-options`, `@uniaria/vue/async-options`) load options for the typed text once typing pauses, latest first, with pages.
