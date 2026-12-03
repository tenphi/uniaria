# UniAria components

## Using a component

- Read the component's page in the UniAria docs index first.
- React and Vue: `use<Name>()` from `@uniaria/react/<name>` or `@uniaria/vue/<name>`; spread `parts.<part>` on each element. Elements: `<uni-<name>>` around markup with `data-uni` and `data-element` markers.
- Style state with its attributes (`data-open`, `data-selected`), never with state read in a render. Read state only through `use<Name>State(handle, selector)`.
- A controlled value changes only when you pass it back.

## Writing your own

- Follow "Custom components": `defineBehavior()`, then check it with `checkPattern` from `@uniaria/testing/browser`.
