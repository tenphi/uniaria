/**
 * The markup of a color area, for its own scenarios and a picker's: 200 × 200
 * px, so 2 px are a percent, with marks to press.
 */

import { h } from '@uniaria/testing';
import type { TemplateElement } from '@uniaria/testing';

/** Saturation and brightness, from the left and from the bottom. */
const SPOTS = ['0-100', '100-100', '50-50', '25-75', '0-50'];

export const AREA_LAYOUT = h(
  'style',
  null,
  `.ca { position: relative; width: 200px; height: 200px; margin: 20px }
   .ca-thumb { position: absolute; left: var(--area-x); top: var(--area-y); width: 10px; height: 10px; translate: -50% -50% }
   [dir='rtl'] .ca-thumb { left: auto; right: var(--area-x); translate: 50% -50% }
   .ca-spot { position: absolute; width: 2px; height: 2px; translate: -50% -50%; pointer-events: none }
   ${SPOTS.map((spot) => {
     const [x, y] = spot.split('-');
     // Inside the right edge: a press on the edge itself is beside the area.
     return `.ca-at-${spot} { left: min(${x}%, 199.6px); top: ${100 - Number(y)}% }`;
   }).join('\n')}`,
);

export function areaRoot(): TemplateElement {
  return h(
    'div',
    { part: 'root', class: 'ca' },
    ...SPOTS.map((spot) =>
      h('span', { class: `ca-spot ca-at-${spot}`, 'data-spot': spot }),
    ),
    h(
      'div',
      { part: 'thumb', class: 'ca-thumb' },
      h('input', { part: 'xInput', type: 'range' }),
      h('input', { part: 'yInput', type: 'range' }),
    ),
  );
}

/** A spot by its place on the screen: `25-75` is a quarter from the left. */
export function spotAt(container: HTMLElement, spot: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[data-spot="${spot}"]`);
  if (!element) throw new Error(`No spot at ${spot}.`);
  return element;
}
