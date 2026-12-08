---
'@uniaria/core': patch
---

A `<uni-disclosure>` whose group links only after it started (a `<uni-disclosure-group>` defined later, or a `group` id of an element further down the page) no longer animates its panel on page load: the group's state is its starting state, shown at once, as a disclosure that starts expanded shows it. Later changes animate as before. `createPanel` takes `shouldSkipEnter()` for this, as it takes `shouldSkipExit()`.
