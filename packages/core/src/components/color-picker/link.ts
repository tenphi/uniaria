/**
 * The `picker` link (ColorPicker spec, How a piece finds its picker): how an
 * area, a slider, a field or a group of swatches finds the color it shares. It
 * is inherited, as Form's `form` is, so a piece finds its picker through a
 * popover too, and React's server HTML has the color. The pieces import this
 * and never the picker, so a slider on its own bundles no popover.
 */

import type { ChangeOptions, LinkKey } from '../../runtime';
import type { ColorHolder } from './holder';

/** What a picker tells the pieces inside, beside its color. */
export interface ColorPickerApi extends ColorHolder {
  /**
   * Whether it is invalid and required, and its shown error's id: its text
   * fields have them, since neither a group nor a button does.
   */
  isInvalid(): boolean;
  isRequired(): boolean;
  errorId(): string | undefined;
  /** Whether the page's code holds the value, and not a UniAria form. */
  hasOwner(): boolean;
  /**
   * What is still being typed: `take` runs before the form reads the value,
   * `drop` as the form is reset. Returns how to stop.
   */
  onSettle(take: () => void, drop: () => void): () => void;
  /** Enter in a text field: submits the picker's form, not in its popover. */
  submitFrom(input: Element): void;
  /** A swatch was picked, not only reached: the picker may close on it. */
  picked(change: ChangeOptions): void;
}

/** The link to the picker around a piece: `picker` in React, Vue and elements. */
export const colorPickerLink: LinkKey<'picker', ColorPickerApi> = {
  name: 'picker',
  isInherited: true,
};
