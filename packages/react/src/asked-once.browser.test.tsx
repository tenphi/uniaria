/**
 * A press outside nested overlays asks each of them to close once, also one
 * whose owner holds its `isOpen` and answers a moment later (#723).
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { usePopover } from './popover';

let root: Root | undefined;
let told: string[] = [];
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});
const pause = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;

type Owner = 'none' | 'state' | 'refuses a press outside';
interface NestedProps {
  readonly owner: Owner;
}

function useOwner(name: string, owner: Owner) {
  const [isOpen, setOpen] = useState(false);
  return {
    ...(owner !== 'none' && { isOpen }),
    onOpenChange: (next: boolean, { reason }: { reason: string }) => {
      told.push(`${name} ${next} ${reason}`);
      if (owner === 'refuses a press outside' && reason === 'outside') return;
      setOpen(next);
    },
  };
}

function Outer({ children }: { readonly children: ReactNode }) {
  const { parts } = usePopover(useOwner('A', 'none'));
  return (
    <>
      <button {...parts.trigger} id="open-A">
        A
      </button>
      <div {...parts.root} aria-label="A">
        {children}
      </div>
    </>
  );
}

function Pop({ owner }: NestedProps) {
  const { parts } = usePopover(useOwner('B', owner));
  return (
    <>
      <button {...parts.trigger} id="open-B">
        B
      </button>
      <div {...parts.root} id="B" aria-label="B">
        <input aria-label="In B" />
      </div>
    </>
  );
}

function Combo({ owner }: NestedProps) {
  const { parts, getItemProps } = useCombobox({
    items: [{ key: 'a', textValue: 'a' }],
    ...useOwner('B', owner),
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Letter</label>
      <div {...parts.wrapper}>
        <input {...parts.input} />
        <button {...parts.button} id="open-B">
          B
        </button>
      </div>
      <div {...parts.popover} id="B">
        <div {...parts.list}>
          <div {...getItemProps('option', 'a')}>a</div>
        </div>
      </div>
    </div>
  );
}

it.each([
  ['Popover', 'none', Pop],
  ['Popover', 'state', Pop],
  ['Popover', 'refuses a press outside', Pop],
  ['Combobox', 'none', Combo],
  ['Combobox', 'state', Combo],
] as const)('a %s in a popover (owner: %s)', async (_name, owner, Nested) => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  root.render(
    <>
      <Outer>
        <Nested owner={owner} />
      </Outer>
      <p id="far" style={{ position: 'fixed', right: 0, bottom: 0 }}>
        Far
      </p>
    </>,
  );
  await pause();
  await pointer.click($('open-A'));
  await pause();
  await pointer.click($('open-B'));
  await pause();
  told = [];
  await pointer.click($('far'));
  await pause(200);
  expect(told).toEqual([
    'B false outside',
    'A false outside',
    // Refused, and then the overlay around it is gone.
    ...(owner === 'refuses a press outside' ? ['B false parent'] : []),
  ]);
  expect($('B').matches(':popover-open')).toBe(false);
});
