---
'@uniaria/core': patch
---

A DisclosureGroup change reports `expandedChange` on the disclosures it collapsed before the ones it expanded, as the docs say, wherever each sits: opening a section above the open one reported the expanded section first, so a consumer that followed the open section by these reports ended on none.
