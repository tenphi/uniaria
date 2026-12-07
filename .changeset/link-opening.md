---
'@uniaria/core': minor
---

Pressable `<a href>` parts open their link the way React Aria does (#266): Enter keeps its default whatever the role, so `<a href role="button">` follows its link again, modifiers included, and Space, which such a role makes press, opens the link as it comes up through the anchor's own click. `openLink(link, modifiers)` in `@uniaria/core/dom` does the same for your own components.
