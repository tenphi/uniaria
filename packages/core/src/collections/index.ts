/**
 * `@uniaria/core/collections` — items as data (design decision 5): keys,
 * lists and trees, navigation (lists, grids and places on screen),
 * selection, typeahead and text matching, plus lazy per-item part props for
 * virtualization. DOM-free; compiled without the DOM lib.
 */

export { createTypeahead, findByText } from './typeahead';
export type {
  FindByTextOptions,
  Typeahead,
  TypeaheadInput,
  TypeaheadResult,
} from './typeahead';
export { arrowDirection, navigationIntent } from './navigation';
export type {
  ArrowAxis,
  ArrowOptions,
  NavigationIntent,
  NavigationIntentOptions,
  NavigationKeyInput,
} from './navigation';
export { gridMove } from './grid';
export type { DateMatcher, UnavailableDates } from './dates';
export {
  cellRange,
  cellRangeChanges,
  cellsToText,
  textToCells,
} from './cell-range';
export type { CellRange, CellRangeEdge } from './cell-range';
export type { GridKeyInput, GridLayout, GridMoveOptions } from './grid';
export { arrowSpatialDirection, nearestInDirection } from './spatial';
export type { SpatialDirection, SpatialRect } from './spatial';
export { paginationRange } from './pagination';
export type { PaginationGap, PaginationRangeOptions } from './pagination';
export { dropIndex, gridDropIndex, moveKeys } from './reorder';
export type { ReorderRect } from './reorder';
export { fitSpan, isSpanFree, spanValueOnGrid, stackSpans } from './spans';
export type { Span, SpanLane, SpanRange } from './spans';
export {
  moveTreeRows,
  placeTreeRows,
  subtreeEnd,
  treeLevelRange,
  treeRowPlace,
} from './tree-reorder';
export type { TreeRow, TreeRowPlace } from './tree-reorder';
export { createSelection } from './selection';
export type { Selection, SelectionOptions } from './selection';
export { createListCollection, defaultAccessors } from './list';
export {
  createTreeCollection,
  toggleTreeChecked,
  treeCheckStates,
  treeKeyAction,
} from './tree';
export type {
  TreeAccessors,
  TreeCheckOptions,
  TreeCheckState,
  TreeCheckStrategy,
  TreeCollection,
  TreeKeyAction,
  TreeKeyInput,
  TreeKeyOptions,
  TreeNode,
} from './tree';
export type {
  DefaultItem,
  ListAccessors,
  ListCollection,
  ListOption,
  ListSection,
} from './list';
export {
  canonicalLocale,
  contains,
  endsWith,
  fuzzyScore,
  matchRanges,
  matchSegments,
  searchCollator,
  startsWith,
} from './text';
export type { MatchOptions, MatchRange, MatchSegment } from './text';
