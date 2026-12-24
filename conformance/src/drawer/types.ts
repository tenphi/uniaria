/**
 * Drawer's props, public state and `dismiss` detail in its first two steps, as
 * the approved spec (`packages/core/src/components/drawer/spec.md`) defines them.
 */

import type { DialogProps, DialogState } from '../dialog/types';

export type DrawerSide = 'bottom' | 'top' | 'start' | 'end' | 'none';

export interface DrawerSpring {
  /** How long one swing takes, in seconds. */
  readonly response: number;
  readonly dampingRatio: number;
}

export type SnapPoint = 'full' | `${number}%` | `${number}px` | `${number}rem`;

export interface DrawerProps extends DialogProps {
  side: DrawerSide;
  snapPoints: readonly SnapPoint[];
  snapPoint: SnapPoint | null;
  defaultSnapPoint: SnapPoint | null;
  getSnapPointText: (snapPoint: SnapPoint, percent: number) => string;
  spring: DrawerSpring | null;
  isDragDisabled: boolean;
}

export interface DrawerState extends DialogState {
  snapPoint: SnapPoint;
  isDragging: boolean;
}

export interface DrawerDismissEvent {
  reason: 'escape' | 'outside' | 'close' | 'submit' | 'browser' | 'drag';
  returnValue: string;
}
