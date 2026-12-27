/**
 * What a form does to a color, for a picker and a lone field (ColorPicker spec,
 * Forms): a reset gives back the default, and a submit takes what is still
 * being typed.
 */

import { changeOf, elementEffect, partElement } from '../../dom';
import type { InteractionContext } from '../../dom';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import type { Bindable } from '../../runtime';
import { BLOCKING, SUBMIT } from '../date-input/implicit-submit';

/** What carries the value into the form, else where the component is. */
const submitter = (ctx: InteractionContext) =>
  partElement(ctx, 'hiddenInput') ?? partElement(ctx, 'root');

const formIn = (element: Element): HTMLFormElement | null =>
  (element as Partial<HTMLInputElement>).form ?? element.closest('form');

export const formOf = (ctx: InteractionContext): HTMLFormElement | null => {
  const element = submitter(ctx);
  return element && formIn(element);
};

/**
 * Submits as a browser does on Enter in a text input: with the first submit
 * button, or without one only if there is no other text field. The input
 * that Enter was pressed in is in no form.
 */
export function submitForm(form: HTMLFormElement): void {
  const controls = Array.from(form.elements);
  const button = controls.find((control) => control.matches(SUBMIT));
  // A disabled one does nothing, as in the browser.
  if (button) (button as HTMLElement).click();
  else if (!controls.some((control) => control.matches(BLOCKING))) {
    // From the prototype: a control named `requestSubmit` shadows it.
    HTMLFormElement.prototype.requestSubmit.call(form);
  }
}

export interface ColorFormOptions {
  readonly value: Bindable<string | null>;
  writeHidden(text: string | null): void;
  /** The holder's: a reset asked for this color. */
  noteAsked(text: string | null): void;
  /** Takes what is still being typed. */
  settle(): void;
  /** Drops it, for a reset: the pieces of a picker are in no form. */
  drop?(): void;
}

export function followColorForm(
  ctx: InteractionContext,
  { value, writeHidden, noteAsked, settle, drop }: ColorFormOptions,
): void {
  let first: { readonly value: string | null } | undefined;
  elementEffect(
    ctx,
    () => submitter(ctx),
    (element) => {
      const { value: initial } = (first ??= { value: value.get() });
      // Without a hidden input it is no control: the form around it.
      return followForm(
        element,
        {
          reset(event) {
            ctx.batch(() => {
              drop?.();
              resetAsked(
                value,
                {
                  change: changeOf('reset', event),
                  fallback: initial,
                  beforeReport: writeHidden,
                },
                noteAsked,
              );
            });
            // Refused or canceled, the form sends what the owner holds. One
            // that takes it has the binder write it with its render.
            writeHidden(value.get());
          },
          // Before anything on the form reads the value.
          submit: settle,
        },
        'form' in element ? undefined : () => [],
      );
    },
  );
}
