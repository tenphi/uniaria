---
'@uniaria/core': patch
---

A disclosure that its DisclosureGroup expands renders its panel shown on the first render and in server HTML, in React (inside `OwnerProvider`) and Vue: the panel was `hidden`, at `--panel-height: 0px`, until hydration. `createPresence` and `createPanel` follow `isOpen()` until they first start, so an owner linked after setup counts.
