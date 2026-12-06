---
'@uniaria/core': minor
---

Interactions that ask for a change now refuse it only when it is cancelled. `onReorder`, `onTransfer`, `onTreeReorder` (`createReorder`, `createTransfer`, `createTreeReorder`), `onMove` (`createMove`), `onResize` (`createResize`), `onSpansChange` (`createSpans`), `onViewChange` (`createViewport`), `onChange` (`createArea`, `createCellRange`) and `onConnect` (`createConnect`) get full `ChangeDetails` and return nothing.

- **Refusing:** call `change.cancel()` in the callback, or pass `change` on to a bindable's `set()`, whose owner can cancel the details it gets.
- **Controlled values:** a value that arrives with the next render is no longer taken for a refusal. A controlled reorder used to snap back and announce a cancel; it now drops and announces the drop.
- **Breaking:** returning `false` no longer refuses. Call `change.cancel()` instead.
- `createArea` commits a drag on a controlled value with the reason `drag`, and commits typed input once the controlled value arrives.
