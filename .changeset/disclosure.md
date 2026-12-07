---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New Disclosure and DisclosureGroup components (`@uniaria/core/disclosure` and `@uniaria/core/disclosure-group`, `useDisclosure` and `useDisclosureGroup` in `@uniaria/react` and `@uniaria/vue` at the same subpaths, `<uni-disclosure>` and `<uni-disclosure-group>` in `@uniaria/elements`, and their default look in `@uniaria/styles`), after the WAI-ARIA disclosure and accordion patterns. A disclosure is a trigger button and the panel it shows and hides: a closed panel is `hidden="until-found"` where the browser has it, so find in page opens it, and the panel's `--panel-height` and `--panel-width` animate its size. A group holds which of its disclosures are expanded, one at a time or several with `allowsMultipleExpanded`; a disclosure finds its group around it, through `OwnerProvider` or its `group` attribute. `expand()` and `collapse()` are actions, and the agent bridge lists a disclosure as a `collapsible`. A child instance now reads its owner's new props as soon as the owner renders, before the owner's sync, so a group re-enabled in the same render enables its disclosures' triggers. The elements' editor metadata reads a group's docs from its members' page, and a page's tables only for its own component.
