# UniAria components

## Using a component

- Use the `uniaria-build` skill, and read the component's page in the UniAria docs index.
- React and Vue: `use<Name>()` from `@uniaria/react/<name>` or `@uniaria/vue/<name>`; spread `parts.<part>` on each element. Elements: `<uni-<name>>` around markup with `data-uni` and `data-element` markers.
- Style state with its attributes (`data-open`, `data-selected`), never with state read in a render.
- A controlled value changes only when you pass it back.

## Writing your own

- Follow the skill: `defineBehavior()`, then `checkPattern` from `@uniaria/testing/browser`.
