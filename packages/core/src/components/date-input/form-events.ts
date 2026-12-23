/**
 * What a form does to segments, for each field made of them: DateField,
 * TimeField and DatePicker, whose range has two inputs.
 *
 * - **A reset** forgets what is typed and goes back to the default, or to
 *   the value there was at first, as NumberField's does.
 * - **A submit** takes what is typed, also with focus still in a segment.
 */

import { changeOf, elementEffect } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeOptions } from '../../runtime';

/** What it needs of a composed DateInput or TimeInput. */
interface Input {
  readonly api: {
    forget(): void;
    settle(event: Event): void;
    writeAgain(): void;
  };
}

type Context = Parameters<typeof elementEffect>[0] & {
  itemElement(part: 'segment', key: string): unknown;
};

interface FormEvents<Value> {
  readonly inputs: readonly Input[];
  readonly value: () => Value;
  /** Puts back the default, else `initial`: the bindable's `reset()`. */
  readonly reset: (change: ChangeOptions, initial: Value) => void;
}

export function followForm<Value>(
  ctx: Context,
  { inputs, value, reset }: FormEvents<Value>,
): void {
  const each = (action: (api: Input['api']) => void) =>
    ctx.batch(() => {
      for (const { api } of inputs) action(api);
    });
  const writeAgain = () => each((api) => api.writeAgain());
  let first: { readonly value: Value } | undefined;
  elementEffect(
    ctx,
    () => (ctx.itemElement('segment', '0') as HTMLElement | null) ?? null,
    (element) => {
      const initial = (first ??= { value: value() }).value;
      const { form } = element as HTMLInputElement;
      if (!form) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = onFormReset(form, (event) => {
        ctx.batch(() => {
          each((api) => api.forget());
          reset(changeOf('reset', event), initial);
          writeAgain();
        });
        // The native reset runs after this event and puts back the value
        // attributes, so the segments are written again after it.
        clearTimeout(timer);
        timer = setTimeout(writeAgain);
      });
      // A submit that leaves focus in a segment, such as code's: before
      // anything on the form reads the value.
      const settle = (event: Event) => each((api) => api.settle(event));
      form.addEventListener('submit', settle, true);
      return () => {
        stop();
        form.removeEventListener('submit', settle, true);
        clearTimeout(timer);
      };
    },
  );
}
