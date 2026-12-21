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

/** A toolbar between two frames, whose keys the page never sees. */
async function renderWithFrames() {
  document.body.innerHTML = `
    <iframe id="before" title="Before" srcdoc="<button>Before</button>"></iframe>
    <uni-toolbar>
      <div data-uni="toolbar" aria-label="Widths">
        <button id="narrow">390 px</button>
        <button id="wide">768 px</button>
        <a id="open" href="#x">Open</a>
      </div>
    </uni-toolbar>
    <iframe id="after" title="After" srcdoc="<button>After</button>"></iframe>`;
  await Promise.all(
    [...document.querySelectorAll('iframe')].map(
      (frame) =>
        new Promise((resolve) => {
          if (frame.contentDocument?.readyState === 'complete') {
            resolve(undefined);
          } else frame.addEventListener('load', resolve, { once: true });
        }),
    ),
  );
  return (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
}

describe('focus a Tab brings back from a frame (#439)', () => {
  it('moves to the control focused last after Shift+Tab out of a frame', async () => {
    const byId = await renderWithFrames();
    await settle();
    await userEvent.click(byId('narrow'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(byId('wide'));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(byId('after'));
    // As a person would: the Tab that left has long been handled.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    await expect.poll(() => document.activeElement).toBe(byId('wide'));
  });

  it('moves to the control focused last after Tab out of a frame', async () => {
    const byId = await renderWithFrames();
    await settle();
    await userEvent.click(byId('wide'));
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(byId('before'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.keyboard('{Tab}');
    await expect.poll(() => document.activeElement).toBe(byId('wide'));
  });

  it('leaves a click from inside a frame where it lands', async () => {
    const byId = await renderWithFrames();
    await settle();
    await userEvent.click(byId('wide'));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(byId('after'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.click(byId('narrow'));
    await settle();
    expect(document.activeElement).toBe(byId('narrow'));
  });
});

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
