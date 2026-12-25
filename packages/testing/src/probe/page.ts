/**
 * PROBE, never to be merged: what VoiceOver and NVDA say of a color picker in
 * plain HTML, before UniAria's texts and roles are settled (ColorPicker spec,
 * Build steps 1). Each step goes to the log; nothing is checked but that
 * something was said.
 */

import { expect } from 'vitest';

import { defineConformance, h } from '../index';
import { runConformance } from '../browser';
import type { ScreenReaderInput } from '../conformance/scenario';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface Probe {
  readonly name: string;
  readonly html: string;
  /** Makes the keys work. */
  readonly wire?: (page: HTMLElement) => void;
  /** Keys to press, from the field before it. */
  readonly keys: readonly string[];
  /** Moves the screen reader's own cursor this often after the keys. */
  readonly next?: number;
}

async function walk(
  screenReader: ScreenReaderInput,
  { name, keys, next = 0 }: Probe,
) {
  const said: string[] = [];
  const hear = async (step: string) => {
    // NVDA is heard after the key too.
    await wait(1200);
    const text = await screenReader.spoken();
    said.push(text);
    // eslint-disable-next-line no-console
    console.info(`PROBE [${screenReader.name}] ${name} | ${step} | ${text}`);
  };
  for (const key of keys) {
    await screenReader.press(key);
    await hear(key);
  }
  for (let step = 1; step <= next; step++) {
    await screenReader.next();
    await hear(`next ${step}`);
  }
  expect(said.join('')).not.toBe('');
}

export function probe(probes: readonly Probe[]): void {
  const suite = defineConformance<{ html: string }, object>(
    'color-probe',
    ({ scenario }) => {
      for (const each of probes) {
        scenario(
          each.name,
          async ({ mount, screenReader }) => {
            const { container } = await mount({
              template: h('div'),
              props: { html: each.html },
            });
            each.wire?.(container);
            await screenReader.startFrom(container.querySelector('#before')!);
            await walk(screenReader, each);
          },
          { needs: ['screenReader'] },
        );
      }
    },
  );
  runConformance(
    {
      name: 'plain',
      mount({ container, props }) {
        container.innerHTML = `<input id="before" aria-label="Before">${String(props.html)}`;
        return Promise.resolve({
          setProps: () => Promise.resolve(),
          call: () => Promise.resolve(),
          state: () => ({}),
          renderCount: () => 0,
          unmount() {
            container.replaceChildren();
            return Promise.resolve();
          },
        });
      },
    },
    [suite],
    { phase: 1, screenReader: true },
  );
}

const COLORS = 'dark vibrant purple';

export interface AreaVariant {
  /** The group's name, or none. */
  readonly group?: string;
  readonly role?: string;
  /** Both inputs stay in the page, as on a phone. */
  readonly isOpen?: boolean;
}

export const area = ({
  group = 'aria-label="Color"',
  role = 'aria-roledescription="2D slider"',
  isOpen = false,
}: AreaVariant = {}) => `
  <div class="area" role="group" ${group} style="width: 200px; height: 200px; background: #ccc">
    <input class="x" type="range" min="0" max="100" value="60" aria-label="Color" ${role}
      aria-orientation="horizontal" aria-valuetext="Saturation 60%, Brightness 75%, ${COLORS}">
    <input class="y" type="range" min="0" max="100" value="75" aria-label="Color" ${role}
      aria-orientation="vertical" aria-valuetext="Brightness 75%, Saturation 60%, ${COLORS}"
      ${isOpen ? '' : 'tabindex="-1" aria-hidden="true"'}>
  </div>`;

/** As `createArea`: a key sets its axis and moves focus to that input. */
export function wireArea(page: HTMLElement): void {
  const x = page.querySelector<HTMLInputElement>('.area .x')!;
  const y = page.querySelector<HTMLInputElement>('.area .y')!;
  const at = { x: 60, y: 75 };
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[
      event.key
    ];
    if (!by) return;
    event.preventDefault();
    const axis =
      event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 'y' : 'x';
    at[axis] += by;
    const input = axis === 'x' ? x : y;
    const other = axis === 'x' ? y : x;
    x.value = String(at.x);
    y.value = String(at.y);
    x.setAttribute('aria-valuetext', `Saturation ${at.x}%, ${COLORS}`);
    y.setAttribute('aria-valuetext', `Brightness ${at.y}%, ${COLORS}`);
    for (const each of [x, y]) each.removeAttribute('aria-hidden');
    input.removeAttribute('tabindex');
    other.tabIndex = -1;
    input.focus();
  };
  x.addEventListener('keydown', onKey);
  y.addEventListener('keydown', onKey);
}

/** A slider whose keys change its text. */
export function wireSlider(
  page: HTMLElement,
  selector: string,
  text: (value: number) => string,
): void {
  const input = page.querySelector<HTMLInputElement>(selector)!;
  const write = () =>
    input.setAttribute('aria-valuetext', text(Number(input.value)));
  write();
  input.addEventListener('input', write);
}
