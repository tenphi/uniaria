---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📆 **Calendar** picks a range, shows several months side by side, and has month and year selects.

- **Range:** `selectionMode: 'range'`, with a pair as the value. Two presses, two Enters or a mouse drag pick it, and a drag moves one of its ends. `minDays`, `maxDays` and `allowsUnavailableInRange` limit it.
- **Preview:** `data-in-range`, `data-range-start` and `data-range-end` show the range as it would be, and `preview` in the state has it.
- **Several months:** `visibleMonths`, with a `gridHeading` part for each. Previous and Next move by all of them, or by one with `shouldPageByMonth`.
- **Selects:** render empty `monthSelect` and `yearSelect` parts, and UniAria writes their options.
- **VoiceOver and NVDA** say that a day is selected: where they leave `aria-selected` out, its name ends in `selectedLabel` ("selected").
- **`isWindows(view)`** in `@uniaria/core/dom`, beside `isApple()`.
- **Agents:** `setValue` takes a list, for several dates and for a range. Before, it refused one.
