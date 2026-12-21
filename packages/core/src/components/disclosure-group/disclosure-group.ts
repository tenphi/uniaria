/**
 * DisclosureGroup, from the approved Disclosure spec (`../disclosure/spec.md`):
 * an accordion. It holds which of its disclosures are expanded, as a list of
 * their `value`s, and the disclosures (`../disclosure/disclosure.ts`) read
 * and change it through `ctx.owner()`, as RadioGroup's radios do. Without
 * `allowsMultipleExpanded`, a disclosure that expands collapses the others;
 * that only limits what a request does, so a value the consumer sets with
 * two keys shows both.
 *
 * A change is one `valueChange` on the group, then an `expandedChange` on
 * each disclosure it collapsed, then on each it expanded (spec, Events): the
 * disclosures register while linked, so the group reports to them.
 *
 * With `isCollapsible: false`, a single-mode group keeps its expanded
 * disclosure (spec, Keeping one expanded): every request goes through
 * `request()`, which refuses to collapse it, and the disclosure reads
 * `isKept()` for its trigger's `aria-disabled`.
 *
 * A disabled `<fieldset>` around its root disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362), and with it
 * every disclosure in it, which follows the set around itself too.
 */

import {
  createFieldsetDisabled,
  isDevelopmentMode,
  partElement,
  warn,
} from '../../dom';
import type { ChangeOptions } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { keysOf } from '../listbox/keys';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** A disclosure in the group, as it registers. */
export interface DisclosureMember {
  /** Its key in the group's value. */
  value(): string | undefined;
  /** Reports a change the group made to it: its `expandedChange`. */
  report(isExpanded: boolean, change: ChangeOptions): void;
}

export const disclosureGroup = defineBehavior({
  name: 'disclosure-group',
  parts: ['root'],
  props: {
    // JSON in markup: `default-value='["shipping"]'`.
    value: bindable<readonly string[]>([], { type: 'json' }),
    allowsMultipleExpanded: prop(false, { attribute: 'multiple' }),
    isDisabled: prop(false),
    // `collapsible="false"` keeps the expanded one.
    isCollapsible: prop(true),
  },
  setup(ctx) {
    const { props } = ctx;
    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    // A controlled `null` reads as none expanded.
    const value = () => keysOf(props.value.get());
    const isExpanded = (item: string) => value().includes(item);
    /** Whether the group keeps `item` expanded: a press can't collapse it. */
    const isKept = (item: string) =>
      !props.isCollapsible() &&
      !props.allowsMultipleExpanded() &&
      isExpanded(item);

    // In registration order, which is the order disclosures start in.
    const members = new Set<DisclosureMember>();
    const register = (member: DisclosureMember) => {
      members.add(member);
      return () => {
        members.delete(member);
      };
    };

    /**
     * A disclosure asks to expand or collapse `item`: a press, find in
     * page, an action or an agent's step. The group reports its new value,
     * then each disclosure whose state it changes, unless the change was
     * cancelled. Returns whether `item` is as asked now; a controlled value
     * comes back through props later.
     */
    const request = (
      item: string,
      isOn: boolean,
      change: ChangeOptions,
    ): boolean => {
      if (isDisabled()) return isExpanded(item) === isOn;
      if (!isOn && isKept(item)) return false;
      const current = value();
      if (current.includes(item) === isOn) return true;
      const next = !isOn
        ? current.filter((key) => key !== item)
        : props.allowsMultipleExpanded()
          ? [...current, item]
          : [item];
      return ctx.batch(() => {
        let isCanceled = false;
        props.value.set(next, {
          ...change,
          cancel() {
            isCanceled = true;
            change.cancel?.();
          },
        });
        if (!isCanceled) {
          // Those that collapsed first, then those that expanded, wherever
          // each sits, so a consumer that follows the open one by these
          // reports ends on it.
          const changed = [...members].filter((member) => {
            const key = member.value();
            return (
              key !== undefined && current.includes(key) !== next.includes(key)
            );
          });
          for (const isNow of [false, true]) {
            for (const member of changed) {
              if (next.includes(member.value()!) === isNow) {
                member.report(isNow, change);
              }
            }
          }
        }
        return isExpanded(item) === isOn;
      });
    };

    if (isDevelopmentMode) {
      // Once each time it starts holding several, from start on.
      const isMany = () =>
        !props.allowsMultipleExpanded() &&
        props.value.isControlled() &&
        value().length > 1;
      let hasWarned = false;
      const check = () => {
        if (!isMany()) {
          hasWarned = false;
          return;
        }
        if (hasWarned) return;
        hasWarned = true;
        warn(
          'disclosure-group: a value with more than one key expands ' +
            'them all, but a press keeps only one. Pass ' +
            'allowsMultipleExpanded to expand several.',
        );
      };
      ctx.watch(isMany, check);
      ctx.effect(check);
    }

    return {
      value,
      isExpanded,
      isKept,
      register,
      request,
      isDisabled,
      /**
       * Its own `isDisabled`, which its disclosures' triggers take as
       * `disabled`: a disabled fieldset disables them natively (Field
       * spec, A disabled fieldset).
       */
      isNativelyDisabled: props.isDisabled,
    };
  },
  expose({ props, api }) {
    return {
      value: api.value(),
      allowsMultipleExpanded: props.allowsMultipleExpanded(),
      isDisabled: api.isDisabled(),
    };
  },
  connect({ props, api }) {
    return {
      root: {
        attrs: {
          'data-disabled': flag(api.isDisabled()),
          'data-multiple': flag(props.allowsMultipleExpanded()),
        },
      },
    };
  },
  // Not listed: its disclosures are, and each one's `setOpen` goes through
  // the group (spec, Agent bridge).
  agent: { isShown: () => false },
});
