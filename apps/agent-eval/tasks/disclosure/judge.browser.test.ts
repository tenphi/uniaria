import { createAgent } from '@uniaria/core/agent';
import { checkPattern, keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

// @ts-expect-error: written by the agent under evaluation.
import { mount } from '../../runs/disclosure/index';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render() {
  const root = document.createElement('div');
  document.body.append(root);
  (mount as (root: HTMLElement) => void)(root);
  const trigger = [...root.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === 'Shipping',
  )!;
  const panel = [...root.querySelectorAll('*')].find(
    (element) =>
      element.textContent?.trim() === 'Ships in two days.' &&
      element.children.length === 0,
  ) as HTMLElement;
  return { root, trigger, panel };
}

const isShown = (element: HTMLElement) => element.checkVisibility();

it('is a custom element, closed at first', () => {
  const { root, trigger, panel } = render();
  expect(root.querySelector('acme-disclosure')).not.toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(isShown(panel)).toBe(false);
});

it('opens and closes with Enter and Space', async () => {
  const { trigger, panel } = render();
  trigger.focus();
  await keyboard.press('Enter');
  await vi.waitFor(() => expect(isShown(panel)).toBe(true));
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  await keyboard.press(' ');
  await vi.waitFor(() => expect(isShown(panel)).toBe(false));
});

it('follows the disclosure pattern', async () => {
  const { root } = render();
  await checkPattern(root, 'disclosure');
});

it('lets an agent open it', async () => {
  const { panel } = render();
  const [entry] = createAgent()
    .snapshot()
    .filter((component) => component.label === 'Shipping');
  expect(entry?.actions.length).toBeGreaterThan(0);
  const result = await createAgent().act({
    steps: [{ ref: 'Shipping', action: 'open' }],
  });
  expect(result.error).toBeUndefined();
  await vi.waitFor(() => expect(isShown(panel)).toBe(true));
});
