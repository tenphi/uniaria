/**
 * A press outside nested overlays asks each of them to close once, also one
 * whose owner holds its `isOpen` and answers a moment later (#723).
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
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
  isHeard = true;
  document.body.replaceChildren();
});
const pause = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;

type Owner =
  | 'none'
  | 'state'
  | 'refuses a press outside'
  | 'refuses it, 50 ms late'
  | 'refuses Escape'
  | 'closes it and opens it again';
interface NestedProps {
  readonly owner: Owner;
}

function useOwner(name: string, owner: Owner) {
  const [isOpen, setOpen] = useState(false);
  return {
    ...(owner !== 'none' && { isOpen }),
    onOpenChange: (next: boolean, { reason }: { reason: string }) => {
      told.push(`${name} ${next} ${reason}`);
      if (owner === 'refuses Escape' && reason === 'escape') return;
      if (owner === 'closes it and opens it again' && !next) {
        queueMicrotask(() => {
          flushSync(() => setOpen(false));
          flushSync(() => setOpen(true));
        });
        return;
      }
      const isLate = owner === 'refuses it, 50 ms late';
      if (isLate || owner === 'refuses a press outside') {
        if (reason === 'outside') return;
      }
      if (isLate) setTimeout(() => setOpen(next), 50);
      else setOpen(next);
    },
  };
}

/** Whether anything renders as the outer one closes. */
let isHeard = true;
function Outer({ children }: { readonly children: ReactNode }) {
  const owner = useOwner('A', 'none');
  const { parts } = usePopover(isHeard ? owner : undefined);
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

/** Opens A, and B in it. */
const openBoth = async (nested: ReactNode) => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  root.render(
    <>
      <Outer>{nested}</Outer>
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
};
const pressOutside = async (nested: ReactNode) => {
  await openBoth(nested);
  await pointer.click($('far'));
  await pause(200);
};

it.each([
  ['Popover', 'none', Pop],
  ['Popover', 'state', Pop],
  ['Popover', 'refuses a press outside', Pop],
  ['Combobox', 'none', Combo],
  ['Combobox', 'state', Combo],
] as const)('a %s in a popover (owner: %s)', async (_name, owner, Nested) => {
  await pressOutside(<Nested owner={owner} />);
  expect(told).toEqual([
    'B false outside',
    'A false outside',
    // Refused, and then the overlay around it is gone.
    ...(owner === 'refuses a press outside' ? ['B false parent'] : []),
  ]);
  expect($('B').matches(':popover-open')).toBe(false);
});

// Its trigger goes with the overlay around it: that is no scrolling, which
// would leave focus where it is.
it.each(['refuses a press outside', 'refuses it, 50 ms late'] as const)(
  'in a popover nobody listens to, focus goes back (owner: %s)',
  async (owner) => {
    isHeard = false;
    await pressOutside(<Pop owner={owner} />);
    expect(told.slice(0, 2)).toEqual(['B false outside', 'B false parent']);
    if (!owner.endsWith('late')) expect(told).toHaveLength(2);
    expect($('B').matches(':popover-open')).toBe(false);
    expect(document.activeElement).toBe($('open-A'));
  },
);

it('one that refused is asked again a while later', async () => {
  await openBoth(<Pop owner="refuses Escape" />);
  await keyboard.press('Escape');
  await pause();
  expect(told).toEqual(['B false escape']);
  $('open-A').click();
  await pause(200);
  expect(told).toEqual(['B false escape', 'A false trigger', 'B false parent']);
  expect($('B').matches(':popover-open')).toBe(false);
});

it('one that closed and is open again meanwhile owes nothing', async () => {
  await pressOutside(<Pop owner="closes it and opens it again" />);
  expect(told.slice(0, 2)).toEqual(['B false outside', 'A false outside']);
  expect(told).not.toContain('B false parent');
});
