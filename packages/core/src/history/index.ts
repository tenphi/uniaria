/**
 * `@uniaria/core/history` (issue #112): change history, staging and undo.
 * `createHistory`, `stageChanges` and `createStagedPreview` (#362) work on
 * top of the agent bridge (`@uniaria/core/agent`), reading changes through
 * its `subscribe()` and writing values back through its `act()`, so they
 * add nothing to the bridge's own bundle. `createUndoStack` is DOM-free,
 * for the state of components the consumer writes.
 */

export { createHistory, describeEntry } from './history';
export type {
  History,
  HistoryEntry,
  HistoryOptions,
  HistoryStep,
} from './history';
export { stageChanges } from './stage';
export type { AppliedChange, Staged, StagedChange } from './stage';
export { createStagedPreview } from './staged-preview';
export type { StagedPreview, StagedPreviewOptions } from './staged-preview';
export { createUndoStack } from './undo-stack';
export type { UndoStack, UndoStackOptions } from './undo-stack';
