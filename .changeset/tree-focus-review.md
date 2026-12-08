---
'@uniaria/core': patch
---

Focus fixes from the Tree review, in every composite built on roving focus:

- Removing the focused row of a virtualized list (Tree, or your own with `createRovingFocus` and a `layout`) while it is scrolled away now moves focus to the next row of the old order, scrolled into view, rather than to the first row that happens to be rendered.
- An empty list that has focus moves it to the first item once items arrive, so the arrow keys work without tabbing out and back.
- A row dropped with the keyboard keeps focus when the app applies the new order later, after a server answers, and a keyed diff (Vue's) moves its node.
- Tree's spec now says what the code does: Tab enters at the first enabled row, not at a disabled first row.
