# Agent evaluation of the `uniaria-build` skill

Does the skill `@uniaria/core` ships (`packages/core/harness/skills/uniaria-build/`) let an agent build correct interfaces? This app measures it, so a change to the skill is judged by results rather than guessed (#94).

Each task in `tasks/<name>/` has a prompt (`task.md`) and a judge (`judge.browser.test.ts`). `run.mjs` gives a Claude Code agent, headless, an empty folder `runs/<name>/` holding only the skill (`.claude/skills/`) and the docs the package ships (`.harnesspm/docs/uniaria/`, where harnesspm puts them), with file tools and no shell. Then the judge runs against what it wrote, in Chromium: tests of the behavior, `checkPattern`, and the agent bridge.

| Task                | What the agent builds                                                    | The judge checks                                                             |
| ------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `settings-form`     | A form of custom elements: text field, radio group, switch, select, save | every control by its label, a save an agent makes, radio and switch patterns |
| `searchable-select` | A React combobox of fruits                                               | typing and Enter pick one, the combobox pattern, an agent's pick             |
| `disclosure`        | A component UniAria doesn't ship, as a custom element                    | closed at first, Enter and Space, the disclosure pattern, an agent opens it  |

## Run it

You need the Claude Code CLI, signed in. Each task costs a model run.

```sh
pnpm -C apps/agent-eval eval
pnpm -C apps/agent-eval eval --task disclosure --model opus
```

It prints each task's tests passed, turns, time and cost, and writes `runs/results.json`. `pnpm -C apps/agent-eval judge` runs the judges again on the last runs.

## Results

Sonnet through Claude Code, one run per task. The judge typechecks what the agent wrote too.

| Date       | Skill change                         | settings-form | searchable-select  | disclosure    | Cost   |
| ---------- | ------------------------------------ | ------------- | ------------------ | ------------- | ------ |
| 2026-12-03 | First version                        | 3/3           | 3/3, 2 type errors | 4/4           | $0.677 |
| 2026-12-04 | "Annotate the item in the accessors" | 3/3, types ok | 3/3, types ok      | 4/4, types ok | $0.728 |

The type errors on 2026-12-03 were `getKey: (item) => item.id` with `item` as `never`: the collection accessors didn't infer the item from `items` (#103). Since #104 the collection components' named hooks (`useSelect`, `useCombobox`, `useListbox`, `useAutocomplete`) take the item's type from `items`.
