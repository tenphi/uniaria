import { createAgent } from '@uniaria/core/agent';
import { checkPattern, keyboard, releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

// @ts-expect-error: written by the agent under evaluation.
import { FruitPicker } from '../../runs/searchable-select/fruit-picker';

const fruits = [
  { id: 'apple', name: 'Apple' },
  { id: 'banana', name: 'Banana' },
  { id: 'cherry', name: 'Cherry' },
];

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  document.body.replaceChildren();
});

function render() {
  const container = document.createElement('div');
  document.body.append(container);
  const onChange = vi.fn();
  root = createRoot(container);
  flushSync(() =>
    root!.render(<FruitPicker fruits={fruits} onChange={onChange} />),
  );
  return { container, onChange };
}

it('picks a fruit by typing and Enter', async () => {
  const { container, onChange } = render();
  const input = container.querySelector('input')!;
  input.focus();
  for (const key of ['b', 'a', 'n']) await keyboard.press(key);
  await keyboard.press('ArrowDown');
  await keyboard.press('Enter');
  await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith('banana'));
});

it('follows the combobox pattern', async () => {
  const { container } = render();
  await checkPattern(container, 'combobox');
});

it('lets an agent pick a fruit by its name', async () => {
  const { onChange } = render();
  const result = await createAgent().act({
    steps: [{ ref: 'Fruit', action: 'setValue', args: ['Cherry'] }],
  });
  expect(result.error).toBeUndefined();
  await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith('cherry'));
});
