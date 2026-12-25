/**
 * ColorPicker in React where its conformance scenarios can't go: pieces that are
 * rendered only while the popover shows, as the docs recommend for a table.
 */

import { keyboard } from '@uniaria/testing/browser';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useColorPicker, useColorPickerState } from './color-picker';
import { useColorSlider } from './color-slider';
import { OwnerProvider } from './owner';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function Hue() {
  const slider = useColorSlider();
  return (
    <div {...slider.parts.root}>
      <div {...slider.parts.track}>
        <div {...slider.parts.thumb}>
          <input {...slider.parts.input} />
        </div>
      </div>
    </div>
  );
}

function Accent() {
  const picker = useColorPicker({ defaultValue: '#7a4dbf' });
  const isShown = useColorPickerState(
    picker,
    ({ isOpen, isExiting }) => isOpen || isExiting,
  );
  return (
    <OwnerProvider owner={picker}>
      <div {...picker.parts.root}>
        <span {...picker.parts.label}>Accent color</span>
        <button {...picker.parts.trigger} />
        <div {...picker.parts.popover} className="fades">
          {isShown ? <Hue /> : null}
        </div>
      </div>
    </OwnerProvider>
  );
}

it('its pieces can come and go with the popover, and stay as it closes', async () => {
  const style = document.createElement('style');
  style.textContent = `.fades { transition: opacity 300ms }
    .fades[data-exiting] { opacity: 0 }`;
  container.before(style);
  await act(async () => root.render(<Accent />));
  const input = () => container.querySelector('input[type="range"]');
  expect(input()).toBeNull();
  const trigger = container.querySelector('button')!;
  trigger.focus();
  await keyboard.press('Enter');
  await expect.poll(input).not.toBeNull();
  await keyboard.tab();
  expect(document.activeElement).toBe(input());
  await keyboard.press('Home');
  expect(trigger.getAttribute('aria-label')).toContain('red');
  await keyboard.press('Escape');
  expect(container.querySelector('.fades')!.hasAttribute('data-exiting')).toBe(
    true,
  );
  expect(input()).not.toBeNull();
  await expect.poll(input).toBeNull();
  expect(document.activeElement).toBe(trigger);
  // The color stays while no piece is there.
  expect(trigger.getAttribute('aria-label')).toContain('red');
  style.remove();
});
