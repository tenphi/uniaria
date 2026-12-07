---
'@uniaria/testing': patch
---

`checkPattern` follows the APG more closely:

- A menu's and a menubar's arrows may wrap or stop at the ends. Home and End are required only where they stop, and a menubar no longer has to wrap.
- A single-select listbox may mark its options with `aria-checked` instead of `aria-selected`.
- A listbox that is a combobox's popup is checked by the combobox's keys: Home and End aren't required, an arrow past either end may give focus back to the combobox, and typeahead is required only when the combobox isn't editable.
- In WebKit, a native range input's Left and Right aren't checked right to left, since WebKit doesn't swap them.
- New checks: focus enters a listbox on its selected option, or its first option when none is selected; Tab enters a radio group on its first radio when none is checked; and a menubar has a name.
- The documentation lists where it asks for more than the APG: Home and End, typeahead, and Space in a listbox.
