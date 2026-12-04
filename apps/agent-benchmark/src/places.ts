/**
 * A collapsible section, as an app writes one on UniAria while it has no
 * Accordion of its own: a small definition with an `agent` field that says
 * it `reveals` what it holds, so the agent bridge opens it to reach a
 * component inside (agent bridge spec, closed places), as it opens a tab of
 * UniAria's Tabs.
 */

import { bindable, defineBehavior } from '@uniaria/core';
import { changeOf } from '@uniaria/core/dom';
import { defineElement } from '@uniaria/elements';

/** `<bench-collapsible>`: a section that shows its panel while open. */
export const collapsible = defineBehavior({
  name: 'collapsible',
  parts: ['root', 'trigger', 'panel'],
  props: { isOpen: bindable(false) },
  setup(ctx) {
    return {
      setOpen: (isOpen: boolean) =>
        ctx.props.isOpen.set(isOpen, changeOf('action')),
    };
  },
  expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
  connect: ({ props, api, ids }) => ({
    root: { attrs: {} },
    trigger: {
      attrs: {
        id: ids.trigger,
        'aria-expanded': String(props.isOpen.get()),
        'aria-controls': ids.panel,
      },
      on: { click: () => api.setOpen(!props.isOpen.get()) },
    },
    panel: {
      attrs: {
        id: ids.panel,
        role: 'region',
        'aria-labelledby': ids.trigger,
        hidden: props.isOpen.get() ? undefined : '',
      },
    },
  }),
  agent: {
    kind: 'collapsible',
    state: { open: (state) => state.isOpen },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOpen]) => api.setOpen(isOpen as boolean),
      },
    },
    reveals: true,
  },
});

defineElement(collapsible, { prefix: 'bench' });
