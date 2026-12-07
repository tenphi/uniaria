---
'@uniaria/elements': patch
---

In development, an element warns when its markup sets an attribute UniAria writes on a part to another value, as the React and Vue adapters do. A part's markup with `aria-pressed="true"`, `data-state="open"` or `type="submit"` used to be written over or removed without a word; the warning names the component, the part, the attribute and both values, and asks to set the matching attribute or property on the element instead, or to drop it from the markup. Each element is compared once, the first time it becomes a part, before UniAria writes there. A part's own `id`, the part markers, `data-key` and `class` are left out; an option's `id`, which UniAria makes from its key, is compared.
