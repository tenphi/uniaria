/** PROBE, never to be merged: the area with its two ranges. */

import { area, probe, wireArea } from '../../testing/src/probe/page';

const keys = ['Tab', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'ArrowLeft'];

probe([
  { name: 'area, as the spec has it', html: area(), wire: wireArea, keys },
  {
    name: 'area, a group without a name',
    html: area({ group: '' }),
    wire: wireArea,
    keys,
  },
  {
    name: 'area, no role description',
    html: area({ role: '' }),
    wire: wireArea,
    keys,
  },
  {
    name: 'area, both ranges in the page',
    html: area({ isOpen: true }),
    wire: wireArea,
    keys: ['Tab'],
    next: 4,
  },
  {
    name: 'area, read with the cursor',
    html: area(),
    wire: wireArea,
    keys: [],
    next: 4,
  },
]);
