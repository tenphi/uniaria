/**
 * Button, from the approved spec (`./spec.md`): a native `<button>`, a native
 * `<a href>` in link mode, or any element with `role="button"`, with one
 * `press` event for every input and state attributes for styling. It takes
 * a tooltip through its `tooltip` link (Tooltip spec, Resolved questions 2).
 *
 * From the items spec (`./items.md`): a `label` that alone names it and a
 * `description` that describes it, each while rendered; a `frame` around it
 * and its `extras` beside it, outside the root, which carry its state, with
 * hover counted over the frame.
 *
 * Pending (spec, Pending; owner, 2026-12-08, #362): `press` is an action
 * event, so a Promise `onPress` returns, or passes to `waitUntil()`, keeps
 * it pending until it settles (`createPending`), as `isPending` does. While
 * pending it is `aria-disabled` and `aria-busy`, keeps focus and refuses
 * presses as while disabled, which also prevents a submit button's and a
 * link's click. A composing definition's `onPress` returns nothing, so its
 * button never goes pending.
 *
 * A disabled `<fieldset>` around the root disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362), and so every
 * trigger composed from Button: `data-disabled`, `aria-disabled` and no
 * tab stop on a root the browser doesn't disable, no presses and no hover.
 * A native `<button>` is the browser's: the set disables it natively, so
 * Button writes neither `disabled` nor `aria-disabled` there for the set.
 *
 * A definition that composes Button can give it a long press (Menu's
 * trigger in long press mode, Menu spec, Pointer and touch): `addLongPress()`
 * on its internal `api.press()`, with a description of its own, which the
 * root names (`api.describeLongPress()`). Button's own props have none, so
 * it doesn't bundle one (#457).
 *
 * Until the first event reaches it, a button is only its attributes and what
 * must be there by then: the pressable root, the input tracker and the
 * fieldset around it. Press, hover and focus are made with that event
 * (`dom/lazy.ts`, #457).
 */

import {
  changeOf,
  createFocus,
  createHover,
  createPending,
  isDevelopmentMode,
  mergeHandlers,
  partEffect,
  warn,
} from '../../dom';
import type { DomPartProps, PressEvent } from '../../dom';
import { followFieldsets } from '../../dom/fieldset';
import { focusedElementIn } from '../../dom/focusable';
import { lazy, lazyHandlers } from '../../dom/lazy';
import { modalityTrackerFor } from '../../dom/modality';
import { createPlainPress } from '../../dom/press';
import { preparePressable } from '../../dom/press-engine';
import { defineBehavior, event, prop } from '../../runtime';
import { linkTooltip, relationAttributes, tooltipLink } from '../tooltip/link';

/** Roots with native button semantics; anything else gets `role="button"`. */
const NATIVE = new Set(['button', 'input']);

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/**
 * For a component that composes Button with none of the items parts:
 * Select's trigger maps the frame and extras only, the steppers and close
 * buttons nothing (items spec, Triggers built on Button).
 */
export const NO_ITEM_PARTS = {
  label: null,
  description: null,
  frame: null,
  extras: null,
} as const;

/** Popover's and Dialog's trigger: Button's parts under trigger names. */
export const TRIGGER_PARTS = {
  root: 'trigger',
  label: 'triggerLabel',
  description: 'triggerDescription',
  frame: 'triggerFrame',
  extras: 'triggerExtras',
} as const;

/** The parts referenced or hovered only while rendered. */
const OPTIONAL_PARTS = ['label', 'description', 'frame'] as const;

const rootHandlers = lazyHandlers([
  'pointerdown',
  'mousedown',
  'pointerenter',
  'pointerleave',
  'dragstart',
  'click',
  'keydown',
  'keyup',
  'focusin',
  'focusout',
]);
const frameHandlers = lazyHandlers(['pointerenter', 'pointerleave']);

function role(isLink: boolean, isNative: boolean, isDisabled: boolean) {
  // An `a` without `href` has no role, so a disabled link needs one.
  if (isLink) return isDisabled ? 'link' : undefined;
  return isNative ? undefined : 'button';
}

export const button = defineBehavior({
  name: 'button',
  parts: ['root', 'label', 'description', 'frame', 'extras'],
  // Beside the root, not inside it (items spec, Runtime and harness
  // changes 1).
  outsideParts: ['frame', 'extras'],
  links: [tooltipLink],
  props: {
    isDisabled: prop(false),
    isFocusableWhenDisabled: prop(false),
    // Link mode. The element adopts the root's href on upgrade, so the link
    // works before JavaScript runs.
    href: prop<string | undefined>(undefined, {
      adopt: { part: 'root', attribute: 'href' },
    }),
    type: prop<'button' | 'submit' | 'reset'>('button'),
    // The element reads the root's tag instead of taking an attribute.
    elementType: prop('button', {
      attribute: false,
      adopt: { part: 'root', tag: true },
    }),
    shouldExcludeFromTabOrder: prop(false),
    shouldPreventFocusOnPress: prop(false),
    isPending: prop(false),
    pendingAnnouncement: prop('Loading'),
  },
  events: {
    pressStart: event<PressEvent>(),
    pressEnd: event<PressEvent>(),
    press: event<PressEvent>({ isAction: true }),
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    // Only parts with an element are referenced or hovered, as Field's. A
    // part added or removed later is a change by itself; React attaches the
    // first ones before `start()`, which is none, so the start makes one.
    const isRendered = (part: (typeof OPTIONAL_PARTS)[number]) =>
      ctx.element(part) !== null;
    const hasParts = ctx.state(false);
    ctx.effect(() => hasParts.set(OPTIONAL_PARTS.some(isRendered)));

    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = ctx.state(false);
    const isDisabled = () =>
      ctx.props.isDisabled() || isInDisabledFieldset.get();

    const pending = createPending(ctx, {
      part: 'root',
      isPending: ctx.props.isPending,
      announcement: ctx.props.pendingAnnouncement,
    });

    const interactions = lazy(() => {
      const press = createPlainPress(ctx, {
        part: 'root',
        // Pending refuses presses as disabled does, and prevents the click
        // that would submit a form or follow a link again (Pending).
        isDisabled: () => isDisabled() || pending.isPending(),
        shouldPreventFocusOnPress: ctx.props.shouldPreventFocusOnPress,
        onPressStart: (detail) => ctx.emit('pressStart', detail),
        onPressEnd: (detail) => ctx.emit('pressEnd', detail),
        onPress: (detail) =>
          void pending.track(
            ctx.emit('press', detail, changeOf('press', detail)),
          ),
      });
      // Over the frame while one is rendered: the button, an extra or a gap
      // between them.
      const hover = createHover(ctx, {
        part: () => (isRendered('frame') ? 'frame' : 'root'),
        isDisabled,
      });
      const focus = createFocus(ctx, 'root');
      ctx.watch(focus.isFocused, (isFocused) => {
        ctx.emit('focusChange', isFocused);
      });
      return {
        press,
        hover,
        focus,
        handlers: mergeHandlers(
          press.handlers,
          hover.handlersFor('root'),
          focus.handlers,
        ),
        frameHandlers: hover.handlersFor('frame'),
      };
    });

    partEffect(ctx, 'root', (root) => {
      // Started early, so it has seen the input that comes before the first
      // focus or hover.
      modalityTrackerFor(root);
      const release = preparePressable(root);
      const update = (value: boolean) =>
        ctx.batch(() => isInDisabledFieldset.set(value));
      const stop = followFieldsets(root, update);
      // Focused before it was a button: autofocus, or the press that loaded
      // UniAria.
      if (focusedElementIn(root) === root) interactions.get();
      return () => {
        release();
        stop?.();
        update(false);
      };
    });

    let longPressDescriptionId: (() => string | undefined) | undefined;
    // Hover over the root alone, so an extra's own tooltip doesn't open
    // this one as well.
    const tooltip = linkTooltip(ctx, {
      hover: 'root',
      focus: 'root',
      text: ['label', 'description'],
    });
    // The element adapter reads the tag; React can only check it.
    if (isDevelopmentMode) {
      partEffect(ctx, 'root', (root) => {
        const expected = ctx.props.elementType();
        if (ctx.props.href() !== undefined) return;
        if (root.localName !== expected) {
          warn(
            `button: the root is <${root.localName}> but elementType is "${expected}". ` +
              `Pass elementType="${root.localName}" so it gets the right role and keyboard handling.`,
          );
        }
      });
    }
    return {
      tooltip,
      isRendered,
      isDisabled,
      isPressed: () => interactions.made()?.press.isPressed() ?? false,
      isHovered: () => interactions.made()?.hover.isHovered() ?? false,
      isFocused: () => interactions.made()?.focus.isFocused() ?? false,
      isFocusVisible: () =>
        interactions.made()?.focus.isFocusVisible() ?? false,
      isPending: pending.isPending,
      handlers: rootHandlers(ctx, () => interactions.get().handlers),
      frameHandlers: frameHandlers(ctx, () => interactions.get().frameHandlers),
      // For a composing definition only: see the module notes.
      press: () => interactions.get().press.engine,
      longPressDescriptionId: () => longPressDescriptionId?.(),
      /**
       * The id of the hidden description that tells how to long press, or
       * the way around it (`createDescription`); `undefined` for none now.
       */
      describeLongPress(id: () => string | undefined) {
        longPressDescriptionId = id;
      },
    };
  },
  expose({ api }) {
    return {
      isPressed: api.isPressed(),
      isHovered: api.isHovered(),
      isFocused: api.isFocused(),
      isFocusVisible: api.isFocusVisible(),
      isDisabled: api.isDisabled(),
      isPending: api.isPending(),
    };
  },
  connect({ props, ids, api }) {
    const isDisabled = api.isDisabled();
    const href = props.href();
    const isLink = href !== undefined;
    const isNative = !isLink && NATIVE.has(props.elementType());
    // Native disabled drops focus; aria-disabled keeps it. Only its own
    // `isDisabled` writes it: a disabled fieldset disables a native root
    // itself, and enables it again at once, where a `disabled` written for
    // the set would stay until the watcher runs (Field spec, A disabled
    // fieldset).
    const isNativelyDisabled =
      props.isDisabled() && isNative && !props.isFocusableWhenDisabled();
    // Disabled by the set alone, which the browser shows on a native root.
    const isDisabledByBrowser = isNative && isDisabled && !props.isDisabled();
    const isPending = api.isPending();
    // Pending keeps focus, so it says so with aria-disabled (Pending).
    const isAriaDisabled =
      !isNativelyDisabled &&
      ((isDisabled && !isDisabledByBrowser) || isPending);
    const isFocusable =
      !isDisabled || props.isFocusableWhenDisabled() || isNative;
    const tabindex = props.shouldExcludeFromTabOrder() ? '-1' : '0';
    const state = {
      'data-pressed': flag(api.isPressed()),
      'data-hovered': flag(api.isHovered()),
      'data-focused': flag(api.isFocused()),
      'data-focus-visible': flag(api.isFocusVisible()),
      'data-disabled': flag(isDisabled),
      'data-pending': flag(isPending),
    };
    const root: DomPartProps = {
      attrs: {
        type: isNative ? props.type() : undefined,
        href: isLink && !isDisabled ? href : undefined,
        role: role(isLink, isNative, isDisabled),
        disabled: flag(isNativelyDisabled),
        'aria-disabled': isAriaDisabled ? 'true' : undefined,
        'aria-busy': isPending ? 'true' : undefined,
        tabindex: isFocusable ? tabindex : undefined,
        ...state,
        // The whole attributes while a part or a tooltip is there; else the
        // consumer's own stay (items spec, Label and description).
        ...relationAttributes(api.tooltip, {
          labelledBy: api.isRendered('label') ? ids.label : undefined,
          describedBy:
            [
              api.isRendered('description') ? ids.description : undefined,
              api.longPressDescriptionId(),
            ]
              .filter(Boolean)
              .join(' ') || undefined,
        }),
      },
      on: api.handlers,
    };
    return {
      root,
      label: { attrs: { id: ids.label } },
      description: { attrs: { id: ids.description } },
      frame: { attrs: state, on: api.frameHandlers },
      extras: { attrs: state },
    };
  },
});
