/**
 * What the motion page's demos use: a card on `createSpring()`, and
 * `<demo-sortable>`, a list whose rows slide to their new places.
 */

import { defineBehavior, prop } from '@uniaria/core';
import type { DefaultItem } from '@uniaria/core/collections';
import { createVelocityTracker } from '@uniaria/core/gesture';
import { createLayoutMotion, createSpring } from '@uniaria/core/motion';
import { defineElement } from '@uniaria/elements';
import css from 'uniaria-styles:button';

const sortable = defineBehavior({
  name: 'sortable',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    items: prop<readonly DefaultItem[]>([], {
      attribute: false,
      adopt: { items: { item: 'item' } },
    }),
  },
  setup(ctx) {
    createLayoutMotion(ctx, {
      part: 'item',
      watch: ctx.props.items,
      response: 0.4,
      dampingRatio: 0.75,
      stagger: 20,
    });
    return {};
  },
  connect: () => ({ root: { attrs: {} } }),
  connectItem: () => ({ attrs: {} }),
});

defineElement(sortable, { prefix: 'demo' });

// The demo's script is a plain one, which can't import them.
Object.assign(window, { createSpring, createVelocityTracker });

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
