---
'@uniaria/react': patch
'@uniaria/vue': patch
---

`useListbox`, `useSelect`, `useCombobox` and `useAutocomplete` take the item's type from `items`, so `getKey: (item) => item.id` and the other accessors typecheck without annotating the item.
