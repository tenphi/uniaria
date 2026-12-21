/**
 * Disclosure, from the approved spec (`./spec.md`): a trigger button and the
 * panel it shows and hides. The trigger is Button, composed with
 * `ctx.use()`, its frame and extras as `triggerFrame` and `triggerExtras`;
 * the panel is `createPanel`'s (`dom/panel.ts`): find in page, the closing
 * phase and the size variables (Resolved questions 5).
 *
 * A disclosure with a `value` finds its DisclosureGroup
 * (`../disclosure-group/disclosure-group.ts`) through `ctx.owner()` and
 * binds `isExpanded` to it, so its state, its public state and the changes
 * the agent bridge observes are the group's. Every change it asks for goes
 * through the group, which reports to each disclosure it changes. One
 * without a `value` is on its own, even inside a group (Resolved questions
 * 3). A group that links only after the disclosure started gives it its
 * initial state, which the panel shows without animating.
 *
 * A panel that collapses with focus inside gives focus to its trigger, so it
 * isn't lost to the page (spec, Focus).
 *
 * A disclosure its group keeps expanded (`isCollapsible: false`, spec,
 * Keeping one expanded) passes Button a focusable disabled state, so the
 * trigger is `aria-disabled` and takes no press or hover, while its own
 * state attributes, `data-disabled` included, stay the disclosure's.
 *
 * A disabled `<fieldset>` around it, or around its group, disables it as
 * `isDisabled` does (Field spec, A disabled fieldset; owner, 2026-12-08,
 * #362). The trigger's native `disabled` stays its own `isDisabled` and its
 * group's: the set disables the trigger natively, and enables it again at
 * once.
 */

import {
  changeOf,
  createFieldsetDisabled,
  createPanel,
  isDevelopmentMode,
  partElement,
  restoreFocus,
  warn,
} from '../../dom';
import type { DomPartProps, PressEvent } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { button } from '../button/button';
import { disclosureGroup } from '../disclosure-group/disclosure-group';
import type { DisclosureMember } from '../disclosure-group/disclosure-group';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

type PanelRole = 'group' | 'region';

export const disclosure = defineBehavior({
  name: 'disclosure',
  parts: ['root', 'triggerFrame', 'trigger', 'triggerExtras', 'panel'],
  owner: { definition: disclosureGroup, attribute: 'group' },
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['expand', 'collapse'],
  props: {
    isExpanded: bindable(false),
    // Its key in a group; without one it is on its own.
    value: prop<string | undefined>(undefined, { type: 'string' }),
    isDisabled: prop(false),
    // `findable="false"` turns it off.
    isFindable: prop(true),
    panelRole: prop<PanelRole>('group'),
    // The trigger's and the panel's ids where they have none of their own.
    triggerId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'trigger',
    }),
    panelId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'panel',
    }),
    shouldPreventFocusOnPress: prop(false),
  },
  setup(ctx) {
    const { props } = ctx;
    /** The group, while this disclosure has a value to be in it by. */
    const group = () =>
      props.value() === undefined ? undefined : ctx.owner(disclosureGroup);
    // Its own `isDisabled` or its group's: what its trigger takes as
    // `disabled`.
    const isNativelyDisabled = () =>
      props.isDisabled() || (group()?.api.isNativelyDisabled() ?? false);
    // A disabled fieldset around it, or around its group, disables it too,
    // but leaves its trigger to the browser (Field spec, A disabled
    // fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(
      ctx,
      () => partElement(ctx, 'root') ?? partElement(ctx, 'trigger'),
    );
    const isDisabled = () =>
      isNativelyDisabled() ||
      isInDisabledFieldset() ||
      (group()?.state().isDisabled ?? false);
    /** Whether its group keeps it expanded: its trigger can't collapse it. */
    const isKept = () => {
      const value = props.value();
      return value !== undefined && (group()?.api.isKept(value) ?? false);
    };

    // In a group, the value is the group's. While the group reports a
    // change it made, the bindable reads the state before it, so the
    // report goes through `set()` as any change does; the group has
    // written it already.
    let reportedFrom: boolean | undefined;
    // Read without the group, for the warning below.
    let isReadingOwn = false;
    props.isExpanded.bind(() => {
      const owner = group();
      const value = props.value();
      if (isReadingOwn || !owner || value === undefined) return null;
      return {
        get: () => reportedFrom ?? owner.api.isExpanded(value),
        set: () => undefined,
      };
    });
    const isExpanded = () => props.isExpanded.get() === true;

    /**
     * Expands or collapses it: the one path for a press, find in page, an
     * action and an agent's step. In a group, the group decides. Nothing
     * while disabled. Returns whether it is as asked now; a controlled value
     * comes back through props later.
     */
    const setExpanded = (isOn: boolean, change: ChangeOptions): boolean => {
      if (isDisabled()) return isExpanded() === isOn;
      const owner = group();
      const value = props.value();
      if (owner && value !== undefined) {
        return owner.api.request(value, isOn, change);
      }
      return props.isExpanded.set(isOn, change);
    };

    // Registered while linked, so the group reports the changes it makes.
    const member: DisclosureMember = {
      value: props.value,
      report(isOn, change) {
        reportedFrom = !isOn;
        try {
          props.isExpanded.set(isOn, change);
        } finally {
          reportedFrom = undefined;
        }
      },
    };
    const link = ctx.memo(
      () => [group(), props.value()] as const,
      (owner, value) => ({ owner, value }),
    );
    let unregister: (() => void) | undefined;
    const register = () => {
      unregister?.();
      unregister = undefined;
      const { owner, value } = link();
      if (owner && value !== undefined) unregister = owner.api.register(member);
    };
    ctx.watch(link, register);
    ctx.effect(() => {
      register();
      return () => {
        unregister?.();
        unregister = undefined;
      };
    });

    if (isDevelopmentMode) {
      // Once per group, whether it is there at start or links later.
      let checked: unknown;
      const check = () => {
        const owner = group()?.instance;
        if (!owner || owner === checked) return;
        checked = owner;
        isReadingOwn = true;
        try {
          if (
            props.isExpanded.isControlled() ||
            props.isExpanded.getDefault() !== undefined
          ) {
            warn(
              'disclosure: isExpanded is unused in a group, whose value ' +
                'holds the expanded disclosures. Set the value on the group.',
            );
          }
        } finally {
          isReadingOwn = false;
        }
      };
      ctx.watch(() => group()?.instance, check);
      ctx.effect(check);
    }

    const trigger = ctx.use(
      button,
      () => ({
        // Whatever the trigger is, so Button gives it the right role and
        // keys.
        elementType: partElement(ctx, 'trigger')?.localName ?? 'button',
        // Kept expanded: `aria-disabled`, focusable, taking no press. A
        // disabled fieldset around the trigger disables it through Button.
        isDisabled: isNativelyDisabled() || isKept(),
        isFocusableWhenDisabled: !isNativelyDisabled() && isKept(),
        shouldPreventFocusOnPress: props.shouldPreventFocusOnPress(),
        onPress: (pressEvent: PressEvent) =>
          setExpanded(!isExpanded(), changeOf('trigger', pressEvent)),
      }),
      {
        parts: {
          root: 'trigger',
          label: null,
          description: null,
          frame: 'triggerFrame',
          extras: 'triggerExtras',
        },
      },
    );

    // The group's value, the first time it links once started (a group
    // element defined after this one, or further down the page), is its
    // initial state, not a change: the panel shows it at once, as it shows
    // the state it starts with. Read before the panel's watchers, which run
    // after this one.
    let hasLinked = false;
    let isFirstLink = false;
    ctx.effect(() => {
      hasLinked = group() !== undefined;
    });
    ctx.watch(group, (owner) => {
      if (!owner || hasLinked) return;
      hasLinked = true;
      isFirstLink = true;
      ctx.afterFlush(() => {
        isFirstLink = false;
      });
    });

    // Nothing could open a disabled one's panel, so it is plain `hidden`.
    const panel = createPanel(ctx, {
      part: 'panel',
      isOpen: isExpanded,
      shouldSkipEnter: () => isFirstLink,
      shouldSkipExit: () => isFirstLink,
      isFindable: () => props.isFindable() && !isDisabled(),
      onReveal: (revealEvent) =>
        setExpanded(true, changeOf('browser', revealEvent)),
    });

    // Focus in a panel that collapses goes to its trigger, whatever
    // collapsed it.
    ctx.watch(isExpanded, (isOn) => {
      if (isOn) return;
      const panelElement = partElement(ctx, 'panel');
      const triggerElement = partElement(ctx, 'trigger');
      if (!panelElement || !triggerElement) return;
      const focused = focusedElementIn(panelElement);
      if (focused && panelElement.contains(focused)) {
        restoreFocus(triggerElement);
      }
    });

    return {
      trigger,
      panel,
      group,
      isExpanded,
      isDisabled,
      isKept,
      setExpanded,
      expand: () => setExpanded(true, changeOf('action')),
      collapse: () => setExpanded(false, changeOf('action')),
    };
  },
  expose({ props, api }) {
    return {
      isExpanded: api.isExpanded(),
      isEntering: api.panel.isEntering(),
      isExiting: api.panel.isExiting(),
      isDisabled: api.isDisabled(),
      value: props.value(),
    };
  },
  connect({ props, ids, api }) {
    const isExpanded = api.isExpanded();
    // Every part, so the trigger's chevron and the panel's height can be
    // styled from any of them.
    const state = {
      'data-expanded': flag(isExpanded),
      'data-entering': flag(api.panel.isEntering()),
      'data-exiting': flag(api.panel.isExiting()),
      'data-disabled': flag(api.isDisabled()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const triggerParts = api.trigger.connect();
    const triggerRoot = triggerParts.root as DomPartProps;
    const panel = api.panel.panelProps();
    return {
      root: { attrs: state },
      triggerFrame: withState(triggerParts.frame),
      trigger: {
        ...triggerRoot,
        attrs: {
          ...triggerRoot.attrs,
          id: ids.trigger,
          'aria-expanded': String(isExpanded),
          'aria-controls': ids.panel,
          ...state,
        },
      },
      triggerExtras: withState(triggerParts.extras),
      panel: {
        ...panel,
        attrs: {
          id: ids.panel,
          role: props.panelRole(),
          'aria-labelledby': ids.trigger,
          ...panel.attrs,
          ...state,
        },
      },
    };
  },
  // UI SDK's collapsible (spec, Agent bridge): a step can open it to reach
  // what it holds. In a group, `setOpen` goes through the group.
  agent: {
    kind: 'collapsible',
    state: { open: (state) => state.isExpanded },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) =>
          api.setExpanded(isOn as boolean, changeOf('action')),
      },
    },
    reveals: true,
  },
});
