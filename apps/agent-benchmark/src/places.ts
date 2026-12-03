/**
 * Tabs and a collapsible section, as an app writes them on UniAria while it
 * has no Tabs or Accordion of its own: small definitions with an `agent`
 * field that says they `reveal` what they hold, so the agent bridge opens
 * them to reach a component inside (agent bridge spec, closed places).
 */

import { bindable, defineBehavior, prop } from '@uniaria/core';
import { changeOf } from '@uniaria/core/dom';
import { defineElement } from '@uniaria/elements';

interface Tab {
  readonly value: string;
  readonly label: string;
}

/** `<bench-tabs>`: a tab list whose `tab` and `panel` items share a key. */
export const tabs = defineBehavior({
  name: 'tabs',
  parts: ['root', 'list'],
  itemParts: ['tab', 'panel'],
  props: {
    value: bindable(''),
    items: prop<readonly Tab[]>([], { attribute: false }),
  },
  setup(ctx) {
    ctx.watch(
      () => ctx.props.value.get(),
      () => ctx.invalidateItems(),
    );
    return {
      choose: (value: string) => ctx.props.value.set(value, changeOf('action')),
      items: () => ctx.props.items(),
    };
  },
  expose: ({ props }) => ({ value: props.value.get() }),
  connect: () => ({
    root: { attrs: {} },
    list: { attrs: { role: 'tablist', 'aria-label': 'Settings' } },
  }),
  connectItem({ props, api, ids }, part, key) {
    const isSelected = props.value.get() === key;
    const tab = `${ids.root}-tab-${key}`;
    const panel = `${ids.root}-panel-${key}`;
    if (part === 'tab') {
      return {
        attrs: {
          role: 'tab',
          id: tab,
          'aria-selected': String(isSelected),
          'aria-controls': panel,
          tabindex: isSelected ? '0' : '-1',
        },
        on: { click: () => api.choose(key) },
      };
    }
    return {
      attrs: {
        role: 'tabpanel',
        id: panel,
        'aria-labelledby': tab,
        hidden: isSelected ? undefined : '',
      },
    };
  },
  agent: {
    kind: 'tabs',
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [value]) => api.choose(String(value)),
      },
    },
    items: (api) => api.items().map(({ value, label }) => ({ value, label })),
    isClosed: true,
    reveals: true,
  },
});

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

defineElement(tabs, { prefix: 'bench' });
defineElement(collapsible, { prefix: 'bench' });
