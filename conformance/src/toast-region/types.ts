/**
 * ToastRegion's props and public state, and the queue it shows, as the
 * approved spec (`packages/core/src/components/toast-region/spec.md`)
 * defines them.
 */

export type ToastDismissReason =
  'timeout' | 'close' | 'escape' | 'drag' | 'press' | 'action';

/** What an action's handler gets: an action event's details. */
export interface ToastActionDetails {
  readonly source: string;
  readonly event?: unknown;
  waitUntil(promise: PromiseLike<unknown>): void;
}

export interface ToastAction {
  readonly label: string;
  readonly onAction?: (details: ToastActionDetails) => unknown;
}

/** What a toast's own `onDismiss` gets. */
export interface ToastDismissDetails {
  readonly reason: ToastDismissReason;
  readonly source: string;
  readonly event?: unknown;
}

/** What `add()` takes. */
export interface ToastOptions {
  readonly id?: string;
  readonly title?: string;
  readonly description?: string;
  readonly type?: string;
  readonly duration?: number | null;
  readonly politeness?: 'polite' | 'assertive';
  readonly action?: ToastAction;
  readonly isDismissable?: boolean;
  readonly onDismiss?: (details: ToastDismissDetails) => void;
  readonly data?: unknown;
}

/** A toast in the queue: what `add()` got, with an id. */
export interface Toast extends ToastOptions {
  readonly id: string;
}

export interface ToastQueue {
  add(toast: ToastOptions): string;
  update(id: string, changes: Omit<ToastOptions, 'id'>): boolean;
  close(id: string): void;
  closeAll(): void;
  toasts(): readonly Toast[];
  subscribe(listener: () => void): () => void;
}

export type ToastSwipeDirection = 'start' | 'end' | 'up' | 'down';

export interface ToastRegionProps {
  queue: ToastQueue;
  maxVisible: number;
  shortcut: string | null;
  shouldPauseOnHover: boolean;
  shouldPauseOnWindowBlur: boolean;
  swipeDirections: readonly ToastSwipeDirection[];
  isStacked: boolean;
  regionLabel: string;
  closeLabel: string;
  actionAnnouncement: (label: string, shortcut: string | null) => string;
  pendingAnnouncement: string;
  /** The callback of `dismiss`, a commit event (Events). */
  onDismiss: (
    detail: { readonly id: string; readonly reason: ToastDismissReason },
    details: ToastDismissDetails,
  ) => void;
}

export interface ToastRegionState {
  toasts: readonly Toast[];
  isEmpty: boolean;
  isPaused: boolean;
  isExpanded: boolean;
}
