import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createBinder } from '../../dom';
import { createInstance } from '../../runtime';
import type { ChangeDetails, Instance } from '../../runtime';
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
  const binder = createBinder(instance, { host });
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
});
