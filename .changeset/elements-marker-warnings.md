---
'@uniaria/elements': patch
---

In development, an element warns once per page about part markers that look like mistakes, since it ignores a marker it doesn't know: a `data-element` close to one of its parts (`Optoin`, `option`), another component's part (`Tab` in `<uni-select>`), a part outside the root marked with `data-element`, a misspelled `data-uni` or `data-uni-part`, and an item part without a `data-key`. Your own sub-elements, nested elements and other components' roots aren't reported.
