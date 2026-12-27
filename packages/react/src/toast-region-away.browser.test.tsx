/**
 * Two regions on one queue, in the page and in a dialog: which one has the
 * toast as the browser closes the dialog, or as one of them is out of the page.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDialog } from './dialog';
import { useToastRegion, useToastRegionState } from './toast-region';

let queue: ToastQueue;
let root: Root;
let main: HTMLElement;
beforeEach(() => {
  queue = createToastQueue();
  main = document.body.appendChild(document.createElement('main'));
  root = createRoot(main);
});
afterEach(() => {
  root.unmount();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const settle = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.getElementById(id)!;

function Region({ id }: { readonly id: string }) {
  const region = useToastRegion({ queue });
  const toasts = useToastRegionState(region, (state) => state.toasts);
  return (
    <div
      {...region.parts.root}
      id={id}
      // Not under the mouse, which would stop its time.
      style={{ inset: 'auto 0 0 auto', margin: 0 }}
    >
      {toasts.map(({ id: key, title }) => (
        <div key={key} {...region.getItemProps('toast', key)}>
          <strong {...region.getItemProps('toastTitle', key)}>{title}</strong>
        </div>
      ))}
    </div>
  );
}
function Dialog({
  id,
  children,
}: {
  readonly id: string;
  readonly children: ReactNode;
}) {
  const { parts } = useDialog();
  return (
    <>
      <button {...parts.trigger} id={`open-${id}`} />
      <dialog {...parts.root} id={id} aria-label={id}>
        <button>In</button>
        {children}
      </dialog>
    </>
  );
}
const count = (id: string) =>
  $(id).querySelectorAll('[data-element="Toast"]').length;
/** The regions in which a person sees a toast. */
const shown = () =>
  ['page', 'one', 'two'].filter((id) => {
    const region = document.getElementById(id);
    return (
      region?.matches(':popover-open') && region.offsetHeight > 0 && count(id)
    );
  });
const add = (title: string) => queue.add({ title, duration: null });

async function render(node: ReactNode) {
  flushSync(() => root.render(node));
  await settle();
}
/** With the dialog open and a toast in it. */
async function renderBoth() {
  await render(
    <>
      <Region id="page" />
      <section>
        <Dialog id="dialog">
          <Region id="one" />
        </Dialog>
      </section>
    </>,
  );
  $('open-dialog').click();
  await settle();
  add('Saved');
  await settle();
  expect(shown()).toEqual(['one']);
}

it('the browser closes the dialog: the page has the toast', async () => {
  await renderBoth();
  ($('dialog') as HTMLDialogElement).close();
  await settle(300);
  expect(shown()).toEqual(['page']);
});

it('the dialog is out of the page for a while: the page has it meanwhile', async () => {
  await renderBoth();
  const dialog = $('dialog');
  const place = dialog.parentElement!;
  dialog.remove();
  await settle(200);
  const meanwhile = shown();
  place.append(dialog);
  await settle(200);
  expect([meanwhile, shown()]).toEqual([['page'], ['one']]);
});

it.each(['added', 'closed'])(
  'a toast is %s while the region is moved: the others stay',
  async (what) => {
    await render(<Region id="page" />);
    add('One');
    const two = what === 'closed' ? add('Two') : '';
    await settle();
    const region = $('page');
    region.remove();
    if (what === 'closed') queue.close(two);
    else add('Two');
    main.prepend(region);
    await settle(200);
    expect([shown(), count('page')]).toEqual([
      ['page'],
      what === 'closed' ? 1 : 2,
    ]);
  },
);

it('a region in a closed dialog inside an open one gets nothing', async () => {
  await render(
    <Dialog id="outer">
      <Region id="one" />
      <Dialog id="inner">
        <Region id="two" />
      </Dialog>
    </Dialog>,
  );
  add('Saved');
  $('open-outer').click();
  await settle();
  expect(shown()).toEqual(['one']);
  $('open-inner').click();
  await settle();
  expect(shown()).toEqual(['two']);
});

describe('in a shadow root', () => {
  let shadow: ShadowRoot;
  beforeEach(() => {
    const host = document.body.appendChild(document.createElement('div'));
    shadow = host.attachShadow({ mode: 'open' });
  });

  it('moved into it, a region knows of a dialog that opens there', async () => {
    await render(<Region id="page" />);
    queue.add({ title: 'Saved', duration: 600 });
    await settle();
    shadow.append(main);
    await settle();
    // Under it nobody reaches the toast, so its time stands still.
    const dialog = shadow.appendChild(document.createElement('dialog'));
    dialog.innerHTML = '<button>In</button>';
    dialog.showModal();
    await settle(1000);
    expect(queue.toasts()).toHaveLength(1);
    dialog.close();
    await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
      timeout: 3000,
    });
  });

  it('taken out of it, a region leaves the toast to the one in the page', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await render(<Region id="page" />);
    const inner = shadow.appendChild(document.createElement('div'));
    const other = createRoot(inner);
    flushSync(() => other.render(<Region id="one" />));
    add('Saved');
    await settle();
    expect(shown()).toEqual([]);
    expect(inner.querySelector('[data-element="Toast"]')).not.toBeNull();
    inner.remove();
    await settle();
    expect(shown()).toEqual(['page']);
    other.unmount();
  });
});
