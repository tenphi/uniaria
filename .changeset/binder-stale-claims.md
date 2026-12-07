---
'@uniaria/core': patch
---

A stopped binder no longer claims the attributes it wrote on its part elements. A custom element taken off the page keeps its parts, and its claims used to keep another component's `aria-expanded` and `aria-controls` on an element it handed on, after that component let the element go.
