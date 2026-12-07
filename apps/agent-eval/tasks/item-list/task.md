Build a menubar with UniAria: an application's bar of menu items that you move through with the arrow keys. Its items run commands and open no menus. UniAria doesn't ship one.

- Write `menubar.ts`, exporting a behavior definition named `menubar` that follows the WAI-ARIA menubar pattern: one Tab stop, Left and Right move focus between the items and wrap around at the ends, Home and End go to the first and the last, and typing a letter moves focus to the next item that starts with it.
- Write `index.ts`, exporting `mount(root: HTMLElement): void`, which registers it as the custom element `<acme-menubar>` and renders into `root` one menubar labelled "Application" whose items are buttons that say File, Edit, View and Help.

UniAria is installed (`@uniaria/core`, `@uniaria/elements`). No styles are needed.
