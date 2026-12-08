/**
 * Splitter's props and public state, as the approved spec
 * (`packages/core/src/components/splitter/spec.md`) defines them.
 */

import type { ValueStorage } from '@uniaria/core/preferences';

/** A size: a number is percent; `px` and `rem` keep their unit. */
export type SplitterSize = number | `${number}px` | `${number}rem`;

export interface SplitterPanel {
  key: string;
  defaultSize?: SplitterSize;
  minSize?: SplitterSize;
  maxSize?: SplitterSize;
  isCollapsible?: boolean;
  collapsedSize?: SplitterSize;
  shouldKeepSizeOnResize?: boolean;
}

/** Each panel's size in percent, by key, adding up to 100. */
export type SplitterLayout = Readonly<Record<string, number>>;

export interface SplitterProps {
  panels: readonly SplitterPanel[];
  layout: SplitterLayout | undefined;
  defaultLayout: SplitterLayout | undefined;
  orientation: 'horizontal' | 'vertical';
  step: number;
  pageStep: number;
  isDisabled: boolean;
  /** The handles people can't move, by the key of the panel before each. */
  disabledHandleKeys: readonly string[];
  /** Where the layout is saved, and started from; nothing without one. */
  storageKey: string | undefined;
  /** What `storageKey` saves in; `localStorage` by default. */
  storage: ValueStorage | undefined;
}

export interface SplitterState {
  layout: SplitterLayout;
  collapsedKeys: readonly string[];
  isDragging: boolean;
  isDisabled: boolean;
}
