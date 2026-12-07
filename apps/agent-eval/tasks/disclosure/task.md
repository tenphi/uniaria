Build a disclosure with UniAria: a button that shows and hides a panel. Write its behavior yourself, as a definition of your own: don't use or compose UniAria's own Disclosure, since this task checks writing a definition.

- Write `disclosure.ts`, exporting a behavior definition named `disclosure` that follows the WAI-ARIA disclosure pattern and that an AI agent can open and close through UniAria's agent bridge.
- Write `index.ts`, exporting `mount(root: HTMLElement): void`, which registers it as the custom element `<acme-disclosure>` and renders into `root` one disclosure whose button says "Shipping" and whose panel says "Ships in two days.", closed at first.

UniAria is installed (`@uniaria/core`, `@uniaria/elements`). No styles are needed.
