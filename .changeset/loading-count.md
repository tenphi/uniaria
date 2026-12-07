---
'@uniaria/core': patch
---

Autocomplete and Combobox no longer announce the old option count when typing opens the list in React or Vue while the next options load. React and Vue pass the `isLoading` that typing starts in a render after the input event, which had already opened the list and announced the count of the items still in it. A count is now announced a task after it changes, and loading that starts before then drops it.
