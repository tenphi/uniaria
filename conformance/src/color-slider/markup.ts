/**
 * The markup of a color slider, for its own scenarios and a picker's: a track
 * of 360 px, so a pixel is a degree of hue, and marks to press.
 */

import { h, nested } from '@uniaria/testing';
import type { TemplateComponent, TemplateElement } from '@uniaria/testing';

/** The percentages a press can go to. */
const MARKS = [0, 10, 25, 50, 75, 100];

export const SLIDER_LAYOUT = h(
  'style',
  null,
  `.cs { position: relative; width: 360px; margin: 0 20px }
   .cs-label, .cs-output { display: block; height: 20px }
   .cs-track { position: relative; width: 360px; height: 20px }
   .cs-thumb { position: absolute; top: 0; left: var(--slider-position); width: 10px; height: 10px; translate: -50% 0 }
   .cs-mark { position: absolute; top: 12px; width: 2px; height: 6px; translate: -50% 0; pointer-events: none }
   ${MARKS.map((at) => `.cs-at-${at} { left: ${at}% }`).join('\n')}`,
);

export interface SliderOptions {
  /** The label's text; `null` renders no label. */
  readonly label?: string | null;
}

/** The slider's own markup, below the thumb's row. */
export function sliderRoot({
  label = null,
}: SliderOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root', class: 'cs' },
    ...(label === null
      ? []
      : [h('span', { part: 'label', class: 'cs-label' }, label)]),
    h('output', { part: 'output', class: 'cs-output' }),
    h(
      'div',
      { part: 'track', class: 'cs-track' },
      ...MARKS.map((at) =>
        h('span', { class: `cs-mark cs-at-${at}`, 'data-at': String(at) }),
      ),
      h(
        'div',
        { part: 'thumb', class: 'cs-thumb' },
        h('input', { part: 'input', type: 'range' }),
      ),
    ),
  );
}

/** A slider inside a picker, which a scenario finds by its class. */
export const sliderIn = (
  name: string,
  props: Readonly<Record<string, unknown>>,
): TemplateElement =>
  h(
    'div',
    { class: name },
    nested('color-slider', props, sliderRoot()) as TemplateComponent,
  );

/** A mark of the slider, or of the one inside `scope`. */
export function markAt(
  container: HTMLElement,
  at: number,
  scope = '',
): HTMLElement {
  const element = container.querySelector<HTMLElement>(
    `${scope} [data-at="${at}"]`,
  );
  if (!element) throw new Error(`No mark at ${at} in "${scope}".`);
  return element;
}
