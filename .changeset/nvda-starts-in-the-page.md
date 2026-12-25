---
'@uniaria/testing': patch
---

Scenarios with a real screen reader: NVDA always starts in the page and in browse mode, as a person has it, or the start fails and says why. Before, it could stay in focus mode for a whole run, where `screenReader.next()` reads only "blank", or stay in the browser's tab strip, where no key reaches the page.
