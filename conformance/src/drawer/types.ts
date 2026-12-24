/**
 * Drawer's props, public state and `dismiss` detail in its first step, as the
 * approved spec (`packages/core/src/components/drawer/spec.md`) defines them.
 */

import type { DialogProps, DialogState } from '../dialog/types';

export type DrawerSide = 'bottom' | 'top' | 'start' | 'end' | 'none';

export interface DrawerSpring {
  /** How long one swing takes, in seconds. */
  readonly response: number;
  readonly dampingRatio: number;
}

export interface DrawerProps extends DialogProps {
  side: DrawerSide;
  spring: DrawerSpring | null;
  isDragDisabled: boolean;
}

export interface DrawerState extends DialogState {
  isDragging: boolean;
}

export interface DrawerDismissEvent {
  reason: 'escape' | 'outside' | 'close' | 'submit' | 'browser' | 'drag';
  returnValue: string;
}
