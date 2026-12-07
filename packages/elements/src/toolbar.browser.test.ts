import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './toolbar';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = async () => {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
};

function render() {
  document.body.innerHTML = `
    <p id="outside">Outside text</p>
    <uni-toolbar>
      <div data-uni="toolbar" aria-label="Tools">
        <button id="cut">Cut</button>
        <button id="copy">Copy</button>
        <button id="paste">Paste</button>
      </div>
    </uni-toolbar>`;
  return (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
}

describe('a control that leaves after focus left the toolbar', () => {
  it('takes no focus back from the page after a click outside', async () => {
    const byId = render();
    await settle();
    await userEvent.click(byId('copy'));
    expect(document.activeElement).toBe(byId('copy'));
    await userEvent.click(byId('outside'));
    expect(document.activeElement).toBe(document.body);
    byId('copy').remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('takes no focus back after blur()', async () => {
    const byId = render();
    await settle();
    byId('copy').focus();
    byId('copy').blur();
    await settle();
    byId('copy').setAttribute('disabled', '');
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('still moves focus on when the focused control leaves', async () => {
    const byId = render();
    await settle();
    await userEvent.click(byId('copy'));
    byId('copy').remove();
    await expect.poll(() => document.activeElement).toBe(byId('paste'));
  });
});
