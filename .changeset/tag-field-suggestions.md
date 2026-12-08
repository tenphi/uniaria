---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

TagField suggests options: with `hasSuggestions`, its input is a combo box whose list, in a popover, takes Combobox's `items`, filter, `popoverTrigger`, button, loading and option count. Picking an option toggles its key and keeps the list open; typed text that names an option by its text or key adds the option, and text that leaves one enabled match adds it on Enter, a delimiter or blur. Text that names no option is refused as `unlisted`, or added as typed with `allowsCustomValue`, and dropped without a message when focus leaves the field. Enter on a picked option while text is typed refuses it as already added. A tag keeps its option's text after the option leaves `items`, a full field disables the options that aren't picked, and `open()` and `close()` join `clear()`. The agent bridge lists the options, then the other values, and takes `setOpen`. `@uniaria/styles` gives the button and the popover Combobox's look.
