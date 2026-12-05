/**
 * `@uniaria/core/collections` — items as data (design decision 5): keys,
 * navigation, selection, typeahead and text matching, plus lazy per-item
 * part props for virtualization. DOM-free; compiled without the DOM lib.
 */

export { createTypeahead, findByText } from './typeahead';
export type {
  FindByTextOptions,
  Typeahead,
  TypeaheadInput,
  TypeaheadResult,
} from './typeahead';
export { arrowDirection } from './navigation';
export type { ArrowAxis, ArrowOptions } from './navigation';
export { createSelection } from './selection';
export type { Selection, SelectionOptions } from './selection';
export { createListCollection } from './list';
export type {
  ListAccessors,
  ListCollection,
  ListOption,
  ListSection,
} from './list';
export {
  canonicalLocale,
  contains,
  matchRanges,
  matchSegments,
  searchCollator,
} from './text';
export type { MatchOptions, MatchRange, MatchSegment } from './text';
