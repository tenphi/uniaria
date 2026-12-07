---
'@uniaria/testing': patch
---

Fixes in `checkPattern` and the real input:

- `checkPattern` checks a widget inside a shadow root. It used to read focus from the document, which sees only the host, so every composite failed on its first key, and tabs looked for their panels in the document.
- `checkPattern` reports a control that can't take focus. It used to press the next keys on the control focused before it, and blame that.
- `checkPattern` finds a menubar item's menu right after the item or inside it, as the APG's menubar has it, when the item names none with `aria-controls`.
- `checkPattern` lets Tab move focus out of the page from a non-modal dialog that nothing follows. It used to read that as focus falling to the body. A modal dialog whose Tab leaves the page is now reported as such.
- `checkPattern` leaves out what `visibility: hidden` hides, like an action shown on hover, which used to count as a second tab stop of a toolbar, and the disclosure buttons and owned widgets that styles hide.
- `checkPattern` reads a button input (`type` button, submit, reset or image) as a button, named by its value, and skips an empty `aria-label` on an element that `aria-labelledby` names.
- `checkPattern` drives a combobox's listbox from the combobox when nothing in the list takes focus, and needs no name on that list, as the APG says. It used to fail it as unable to take focus, and as unnamed.
- `checkPattern` expects End and Home to give a native range input the highest and lowest values its step allows, like 9 for a max of 10 and a step of 3.
- `pointer` and `touch` reach an element inside a shadow root. Their target used to be ambiguous, or another element, when the page held elements like it.
