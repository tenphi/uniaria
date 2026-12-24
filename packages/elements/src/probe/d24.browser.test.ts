import { expect, it } from 'vitest';
import { pointer } from '@uniaria/testing/browser';

import { recordCollapse } from '../../../../conformance/src/probe-538';
import '../disclosure';

it('probe: a panel collapses', async () => {
  document.body.innerHTML = `
    <style>.p { height: var(--panel-height); overflow: clip; margin: 0; padding: 0; transition: height 400ms linear } .p p { height: 60px; margin: 0 }</style>
    <uni-disclosure default-expanded>
      <button data-uni-part="disclosure-trigger" data-element="Trigger">Toggle</button>
      <div class="p" data-element="Panel"><p>Text</p></div>
    </uni-disclosure>`;
  const trigger = document.querySelector('button')!;
  const panel = document.querySelector<HTMLElement>('.p')!;
  const button = trigger;
  await expect.poll(() => button.getAttribute('aria-expanded')).toBe('true');
  await expect.poll(() => panel.hasAttribute('data-entering')).toBe(false);
  for (let count = 0; count < 5; count++) {
    const probe = recordCollapse(trigger, panel);
    await pointer.click(trigger);
    probe.returned();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    probe.print(`probe${count}`);
    await pointer.click(trigger);
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
}, 60000);
