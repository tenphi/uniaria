import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createHostBinder } from '../../dom';
import { createInstance } from '../../runtime';
import type { ChangeDetails, Instance } from '../../runtime';
import { button } from '../button/button';
import { dialog } from './dialog';
import type { DialogResult } from './dialog';

// Not conformance scenarios: a scenario can't await what an action returns.

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function mount(props: Record<string, unknown> = {}) {
  const host = document.createElement('uni-dialog-test');
  host.innerHTML = `
    <button type="button" id="trigger">Delete</button>
    <dialog id="dialog">
      <h2 id="title">Delete the file?</h2>
      <form method="dialog">
        <button value="cancel">Cancel</button>
        <button value="delete" id="delete">Delete</button>
      </form>
      <button type="button" id="close">Close</button>
    </dialog>`;
  document.body.append(host);
  const element = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
  const instance: Instance<typeof dialog> = createInstance(dialog, {
    props: props as never,
  });
  const binder = createHostBinder(instance, host);
  binder.attach('trigger', element('trigger'));
  binder.attach('root', element('dialog'));
  binder.attach('title', element('title'));
  binder.attach('close', element('close'));
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const root = element('dialog') as HTMLDialogElement;
  return { instance, root, element };
}

/** Whether a promise settled within a few frames, and with what. */
async function settled<T>(promise: Promise<T>) {
  let value: T | undefined;
  let isSettled = false;
  void promise.then((result) => {
    value = result;
    isSettled = true;
  });
  for (let frame = 0; frame < 3; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return { isSettled, value };
}

describe('Dialog openForResult() and close(returnValue)', () => {
  it('leaves open() synchronous, returning nothing', () => {
    const { instance, root } = mount();
    expect(instance.actions.open()).toBeUndefined();
    expect(root.open).toBe(true);
  });

  it('settles with the value close() gave', async () => {
    const { instance, root } = mount();
    const result = instance.actions.openForResult();
    expect(root.open).toBe(true);
    instance.actions.close('confirm');
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: 'confirm',
    });
    await expect.poll(() => root.open).toBe(false);
    expect(root.returnValue).toBe('confirm');
  });

  it('settles with how the user closed it', async () => {
    const { instance, element } = mount();
    let result = instance.actions.openForResult();
    await userEvent.keyboard('{Escape}');
    await expect(result).resolves.toEqual({
      reason: 'escape',
      returnValue: '',
    });
    await expect.poll(() => instance.getState().isExiting).toBe(false);

    result = instance.actions.openForResult();
    element('close').click();
    await expect(result).resolves.toEqual({ reason: 'close', returnValue: '' });
    await expect.poll(() => instance.getState().isExiting).toBe(false);

    result = instance.actions.openForResult();
    element('delete').click();
    await expect(result).resolves.toEqual<DialogResult>({
      reason: 'submit',
      returnValue: 'delete',
    });
  });

  it('gives one promise while it waits, also for a dialog already open', async () => {
    const { instance, element } = mount();
    element('trigger').click();
    expect(instance.getState().isOpen).toBe(true);
    const first = instance.actions.openForResult();
    expect(instance.actions.openForResult()).toBe(first);
    instance.actions.close();
    await expect(first).resolves.toEqual({ reason: 'action', returnValue: '' });
  });

  it('settles at once when the change callback refuses to open', async () => {
    const { instance, root } = mount({
      onOpenChange: (_isOpen: boolean, details: ChangeDetails) =>
        details.cancel(),
    });
    await expect(instance.actions.openForResult()).resolves.toEqual({
      reason: 'refused',
      returnValue: '',
    });
    expect(root.open).toBe(false);
  });

  it('waits for a controlled owner to open and close it', async () => {
    const requests: boolean[] = [];
    const onOpenChange = (isOpen: boolean) => requests.push(isOpen);
    const { instance, root } = mount({ isOpen: false, onOpenChange });
    const result = instance.actions.openForResult();
    expect(requests).toEqual([true]);
    expect((await settled(result)).isSettled).toBe(false);
    instance.setProps({ isOpen: true, onOpenChange } as never);
    instance.sync();
    expect(root.open).toBe(true);
    instance.actions.close('done');
    expect(requests).toEqual([true, false]);
    // Still open until the owner closes it.
    expect((await settled(result)).isSettled).toBe(false);
    instance.setProps({ isOpen: false, onOpenChange } as never);
    instance.sync();
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: 'done',
    });
  });

  it('settles with unmount when it stops while open', async () => {
    const { instance } = mount();
    const result = instance.actions.openForResult();
    instance.stop();
    await expect(result).resolves.toEqual({
      reason: 'unmount',
      returnValue: '',
    });
  });

  it('does nothing on close() while closed', async () => {
    const { instance } = mount();
    const result = instance.actions.openForResult();
    instance.actions.close('first');
    instance.actions.close('second');
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: 'first',
    });
  });

  it("makes no action pending: a button whose onPress returns it isn't pending while the dialog is open", async () => {
    const { instance, root } = mount();
    const host = document.createElement('div');
    host.innerHTML = '<button type="button" id="opener">Delete…</button>';
    document.body.append(host);
    const opener = host.querySelector<HTMLElement>('#opener')!;
    let result: Promise<DialogResult> | undefined;
    const opening = createInstance(button, {
      props: {
        onPress: () => (result = instance.actions.openForResult()),
      },
    });
    const binder = createHostBinder(opening, host);
    binder.attach('root', opener);
    opening.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      opening.stop();
    });

    opener.click();
    expect(root.open).toBe(true);
    expect(result).toBeInstanceOf(Promise);
    expect(opening.getState().isPending).toBe(false);
    expect(opener.hasAttribute('aria-busy')).toBe(false);
    instance.actions.close('done');
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: 'done',
    });
  });
});

describe('Dialog refused closes', () => {
  it('forgets a close its change callback cancelled', async () => {
    const onOpenChange = (_isOpen: boolean, details: ChangeDetails) =>
      details.cancel();
    const { instance, root, element } = mount({ isOpen: true, onOpenChange });
    const result = instance.actions.openForResult();
    await userEvent.click(element('delete'));
    expect(root.open).toBe(true);
    // Closed later, for another reason.
    instance.setProps({ isOpen: false, onOpenChange } as never);
    instance.sync();
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: '',
    });
    await expect.poll(() => root.open).toBe(false);
    expect(root.returnValue).toBe('');
  });

  it('forgets a close its owner left open once the user goes on', async () => {
    const onOpenChange = (_isOpen: boolean) => undefined;
    const { instance, root, element } = mount({ isOpen: true, onOpenChange });
    const result = instance.actions.openForResult();
    await userEvent.click(element('delete'));
    expect(root.open).toBe(true);
    await userEvent.click(element('title'));
    instance.setProps({ isOpen: false, onOpenChange } as never);
    instance.sync();
    await expect(result).resolves.toEqual({
      reason: 'action',
      returnValue: '',
    });
  });

  it('keeps a close its owner takes later', async () => {
    const onOpenChange = (_isOpen: boolean) => undefined;
    const { instance, element } = mount({ isOpen: true, onOpenChange });
    const result = instance.actions.openForResult();
    await userEvent.click(element('delete'));
    // An owner that checks with a server first.
    await new Promise((resolve) => setTimeout(resolve, 50));
    instance.setProps({ isOpen: false, onOpenChange } as never);
    instance.sync();
    await expect(result).resolves.toEqual({
      reason: 'submit',
      returnValue: 'delete',
    });
  });
});

describe('Dialog inside another', () => {
  function bind(
    host: HTMLElement,
    parts: Record<string, HTMLElement>,
    props: Record<string, unknown>,
  ) {
    const instance: Instance<typeof dialog> = createInstance(dialog, {
      props: props as never,
    });
    const binder = createHostBinder(instance, host);
    for (const [part, element] of Object.entries(parts)) {
      binder.attach(part as never, element);
    }
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });
    return instance;
  }

  it('closes with the dialog it sits in, and focus goes back to the outer trigger', async () => {
    const outerHost = document.createElement('div');
    outerHost.innerHTML = `
      <button type="button" id="page">Page</button>
      <button type="button" id="outer-trigger">Open</button>
      <dialog id="outer">
        <h2 id="outer-title">Outer</h2>
        <div id="inner-host">
          <button type="button" id="inner-trigger">More</button>
          <dialog id="inner">
            <h2 id="inner-title">Inner</h2>
            <button type="button">OK</button>
          </dialog>
        </div>
      </dialog>`;
    document.body.append(outerHost);
    const byId = (id: string) => document.getElementById(id)!;
    const outer = bind(
      outerHost,
      {
        trigger: byId('outer-trigger'),
        root: byId('outer'),
        title: byId('outer-title'),
      },
      {},
    );
    const reasons: string[] = [];
    // Not dismissable, as an alert dialog: nothing the user does would
    // close it once its parent hid it.
    const inner = bind(
      byId('inner-host'),
      {
        trigger: byId('inner-trigger'),
        root: byId('inner'),
        title: byId('inner-title'),
      },
      {
        isDismissable: false,
        onDismiss: (event: { reason: string }) => reasons.push(event.reason),
      },
    );
    byId('outer-trigger').focus();
    outer.actions.open();
    await expect.poll(() => byId('outer').matches(':modal')).toBe(true);
    byId('inner-trigger').focus();
    const result = inner.actions.openForResult();
    await expect.poll(() => byId('inner').matches(':modal')).toBe(true);

    outer.actions.close();
    await expect(result).resolves.toEqual({
      reason: 'parent',
      returnValue: '',
    });
    expect(reasons).toEqual(['parent']);
    await expect.poll(() => byId('inner').matches(':modal')).toBe(false);
    await expect
      .poll(() => (byId('outer') as HTMLDialogElement).open)
      .toBe(false);
    await expect.poll(() => document.activeElement).toBe(byId('outer-trigger'));
    // The page is no longer inert.
    byId('page').focus();
    expect(document.activeElement).toBe(byId('page'));
  });

  it('leaves open a dialog only opened from inside the closing one', async () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <dialog id="outer"><h2 id="outer-title">Menu</h2>
        <button type="button" id="item">Rename…</button>
      </dialog>
      <div id="inner-host">
        <dialog id="inner"><h2 id="inner-title">Rename</h2>
          <button type="button">OK</button>
        </dialog>
      </div>`;
    document.body.append(host);
    const byId = (id: string) => document.getElementById(id)!;
    const outer = bind(
      host,
      { root: byId('outer'), title: byId('outer-title') },
      { defaultOpen: true },
    );
    const inner = bind(
      byId('inner-host'),
      { root: byId('inner'), title: byId('inner-title') },
      {},
    );
    await expect.poll(() => byId('outer').matches(':modal')).toBe(true);
    byId('item').focus();
    inner.actions.open();
    outer.actions.close();
    await expect
      .poll(() => (byId('outer') as HTMLDialogElement).open)
      .toBe(false);
    expect(inner.getState().isOpen).toBe(true);
    expect(byId('inner').matches(':modal')).toBe(true);
  });
});
