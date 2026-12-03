Build a settings form with UniAria's custom elements.

Write `screen.ts`, exporting `mount(root: HTMLElement, onSave: (values: { name: string; plan: string; notifications: boolean; region: string }) => void): void`. It renders into `root`:

- a text field labelled "Display name", empty at first;
- a radio group labelled "Plan", with the options Free (value `free`, selected at first) and Pro (value `pro`);
- a switch labelled "Email notifications", off at first;
- a select labelled "Region", with the options Europe (value `eu`) and United States (value `us`), Europe at first;
- a "Save" button that calls `onSave` with the current values.

UniAria is installed (`@uniaria/core`, `@uniaria/elements`). No styles are needed.
