/**
 * Fieldset, from the Field spec (`../field/spec.md`; owner, 2026-12-08,
 * #362): related fields grouped under a legend in a `<fieldset>`, which
 * disables them together. The root is the `<fieldset>`, so the browser
 * names the set from its first-child `<legend>`, exposes it as a group and
 * disables every native control in it; Fieldset links the legend and the
 * description to it, and writes the native `disabled` for its own
 * `isDisabled`.
 *
 * The fields and controls in the set find it through the DOM, not through
 * Fieldset (`createFieldsetDisabled` in `dom/`), so a plain
 * `<fieldset disabled>` disables them the same way. Fieldset follows a
 * disabled set around it the same way, as HTML's nested sets do: its
 * `data-disabled` and public `isDisabled` follow it, and its own `disabled`
 * stays its own, since the outer set already disables what it holds.
 */

import { createFieldsetDisabled, partElement } from '../../dom';
import { defineBehavior, prop } from '../../runtime';

type FieldsetPart = 'legend' | 'description';

const LINKED: readonly FieldsetPart[] = ['legend', 'description'];

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const fieldset = defineBehavior({
  name: 'fieldset',
  parts: ['root', 'legend', 'description'],
  props: {
    // The element reads a `disabled` the root carries in its markup, so
    // `<fieldset disabled>` in `<uni-fieldset>` stays disabled.
    isDisabled: prop(false, { adopt: { part: 'root', property: 'disabled' } }),
  },
  setup(ctx) {
    const { props } = ctx;

    // Only parts with an element are referenced, as in Field (Field spec,
    // Linking a fieldset).
    const present = () =>
      LINKED.filter((part) => ctx.element(part) !== null).join(' ');
    const rendered = ctx.state('');
    ctx.effect(() => rendered.set(present()));
    ctx.watch(present, (value) => rendered.set(value));
    const isRendered = (part: FieldsetPart) =>
      rendered.get().split(' ').includes(part);

    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );

    return {
      isRendered,
      isDisabled: () => props.isDisabled() || isInDisabledFieldset(),
    };
  },
  expose({ api }) {
    return { isDisabled: api.isDisabled() };
  },
  connect({ props, ids, api }) {
    const state = { 'data-disabled': flag(api.isDisabled()) };
    return {
      root: {
        attrs: {
          disabled: flag(props.isDisabled()),
          'aria-labelledby': api.isRendered('legend') ? ids.legend : undefined,
          'aria-describedby': api.isRendered('description')
            ? ids.description
            : undefined,
          ...state,
        },
      },
      legend: { attrs: { id: ids.legend, ...state } },
      description: { attrs: { id: ids.description, ...state } },
    };
  },
  // The fields in it are listed on their own; the set has no actions.
  agent: { isShown: () => false },
});
