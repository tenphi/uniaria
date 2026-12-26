/** The markup of a swatch group, for its own scenarios and a picker's. */

import { h } from '@uniaria/testing';
import type { TemplateElement } from '@uniaria/testing';

import type { Swatch } from './types';

export const SWATCHES: readonly Swatch[] = [
  { key: '#7a4dbf', textValue: 'Brand' },
  { key: '#ff0000' },
  { key: 'rgb(0 255 0)' },
];

export const SWATCH_LAYOUT = h(
  'style',
  null,
  `.cg { display: flex; gap: 8px }
   .cg-swatch { width: 40px; height: 40px }`,
);

export const swatchesRoot = (
  keys: readonly string[] = SWATCHES.map(({ key }) => key),
  attrs: Readonly<Record<string, string>> = {},
): TemplateElement =>
  h(
    'div',
    { part: 'root', ...attrs },
    h('span', { part: 'label' }, 'Swatches'),
    h(
      'div',
      { class: 'cg' },
      ...keys.map((key) =>
        h(
          'span',
          {
            part: 'swatch',
            'data-key': key,
            class: 'cg-swatch',
          },
          h('input', { part: 'input', 'data-key': key, type: 'radio' }),
        ),
      ),
    ),
  );

export function radioOf(container: HTMLElement, key: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(
    `input[data-key="${key}"]`,
  );
  if (!input) throw new Error(`No swatch ${key}.`);
  return input;
}
