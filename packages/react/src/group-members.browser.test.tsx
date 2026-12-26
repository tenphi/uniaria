/**
 * A checkbox that joins or leaves a running group (#612): the group tells its
 * members once for all of them, so its parent ("select all") checkbox must
 * still be right before the page paints, and nothing is reported.
 */

import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { OwnerProvider } from './owner';

let root: Root | undefined;
const page = document.createElement('main');

afterEach(() => {
  root?.unmount();
  root = undefined;
  page.remove();
});

function Box(props: { value?: string; isParent?: boolean }) {
  const { parts } = useCheckbox(props);
  return (
    <label {...parts.root}>
      <input {...parts.input} type="checkbox" />
    </label>
  );
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

it('a parent checkbox is right in the frame in which one joins or leaves, and nothing is reported', async () => {
  const onValueChange = vi.fn();
  let setValues!: (values: readonly string[]) => void;
  function App() {
    const group = useCheckboxGroup({ defaultValue: ['a'], onValueChange });
    const [values, set] = useState<readonly string[]>(['a']);
    setValues = set;
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <Box isParent />
          {values.map((value) => (
            <Box key={value} value={value} />
          ))}
        </div>
      </OwnerProvider>
    );
  }
  document.body.append(page);
  root = createRoot(page);
  root.render(<App />);
  await vi.waitFor(() => expect(page.querySelectorAll('input').length).toBe(2));
  /** The parent as the page paints with `count` checkboxes for the first time. */
  const painted = async (count: number) => {
    for (;;) {
      await frame();
      const [parent, ...others] = page.querySelectorAll('input');
      if (others.length === count) {
        return [parent!.checked, parent!.indeterminate];
      }
    }
  };
  expect(await painted(1)).toEqual([true, false]);
  setValues(['a', 'b']);
  expect(await painted(2)).toEqual([false, true]);
  setValues(['a']);
  expect(await painted(1)).toEqual([true, false]);
  expect(onValueChange).not.toHaveBeenCalled();
});
