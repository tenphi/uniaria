/** What a component reports as it unmounts with focus (#639). */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useButton } from './button';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';
import { useToggleButton } from './toggle-button';

let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
interface FieldProps {
  readonly shape: 'root' | 'no root' | 'popover in a portal';
  readonly log: string[];
}
function Field({ shape, log }: FieldProps) {
  const { parts, getItemProps } = useTagField({
    defaultValue: ['Ana'],
    hasSuggestions: true,
    allowsCustomValue: true,
    items: [{ key: 'bug', textValue: 'Bug' }],
    onFocusChange: (isIn) => log.push(`focus ${isIn}`),
    onValueChange: (value) => log.push(`value ${value.join()}`),
  });
  const popover = (
    <div {...parts.popover}>
      <div {...parts.list}>
        <div {...getItemProps('option', 'bug')}>Bug</div>
      </div>
      <button data-t="popup">Manage labels</button>
    </div>
  );
  const inner = (
    <>
      <label {...parts.label}>Labels</label>
      <div {...parts.wrapper}>
        <input {...parts.input} />
      </div>
      <div {...parts.tagList}>
        <div {...getItemProps('tag', 'Ana')} data-t="tag">
          <div {...getItemProps('tagCell', 'Ana')}>Ana</div>
        </div>
      </div>
      {shape === 'popover in a portal'
        ? createPortal(popover, document.body)
        : popover}
    </>
  );
  return shape === 'no root' ? inner : <div {...parts.root}>{inner}</div>;
}
// React takes a component down while its element still has focus.
describe('a TagField that unmounts with focus reports nothing', () => {
  it.each([
    ['root', 'tag'],
    ['root', 'popup'],
    ['no root', 'tag'],
    ['popover in a portal', 'popup'],
  ] as const)('%s, focus on the %s', async (shape, target) => {
    const log: string[] = [];
    root = createRoot(
      document.body.appendChild(document.createElement('main')),
    );
    flushSync(() => root!.render(<Field shape={shape} log={log} />));
    await settle();
    document.querySelector('input')!.focus();
    await keyboard.press('b');
    await keyboard.press('u');
    await settle();
    document.querySelector<HTMLElement>(`[data-t="${target}"]`)!.focus();
    await settle();
    expect(document.activeElement).toBe(
      document.querySelector(`[data-t="${target}"]`),
    );
    expect(log).toEqual(['focus true']);
    flushSync(() => root!.render(null));
    await settle();
    expect(log).toEqual(['focus true']);
  });
});

it('a field that its own handler unmounts at once says that focus left', async () => {
  const log: string[] = [];
  function Text() {
    const { parts } = useTextField({
      onFocusChange: (isIn) => log.push(`focus ${isIn}`),
      onValueChange: () => flushSync(() => root!.render(null)),
    });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Text" />
      </div>
    );
  }
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<Text />));
  await settle();
  document.querySelector('input')!.focus();
  await keyboard.press('x');
  await settle();
  // It is asked once its own event is over, when the element has left.
  expect(log).toEqual(['focus true', 'focus false']);
});

it.each([
  ['Button', useButton],
  ['ToggleButton', useToggleButton],
] as const)(
  'a %s unmounted at once by its first focus says that focus left',
  async (_name, use) => {
    const log: string[] = [];
    function App() {
      const { parts } = use({
        onFocusChange: (isIn: boolean) => {
          log.push(`focus ${isIn}`);
          if (isIn) flushSync(() => root!.render(null));
        },
      });
      return <button {...parts.root}>B</button>;
    }
    const main = document.body.appendChild(document.createElement('main'));
    main.style.padding = '300px';
    root = createRoot(main);
    flushSync(() => root!.render(<App />));
    await settle();
    document.querySelector('button')!.focus();
    await settle();
    expect(log).toEqual(['focus true', 'focus false']);
  },
);
