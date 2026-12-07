/**
 * The phone check for `createStickToBottom` and a slow touch (#266): a log
 * that grows every frame, on `public/stick-to-bottom-touch.html`. A finger
 * dragging up slowly, within the threshold of the end, lets go of the end,
 * which the "Stick to bottom" box shows by clearing.
 */

import { createInstance, defineBehavior } from '@uniaria/core';
import { createBinder, createStickToBottom } from '@uniaria/core/dom';

const log = defineBehavior({
  name: 'log',
  parts: ['root'],
  props: {},
  setup: (ctx) => createStickToBottom(ctx, { part: 'root' }),
  expose: ({ api }) => ({
    isFollowing: api.isFollowing(),
    isAtBottom: api.isAtBottom(),
  }),
  connect: () => ({ root: { attrs: {} } }),
});

const css = `
  body { margin: 0; padding: 12px; font: 16px/1.4 system-ui, sans-serif; }
  h1 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0 0 8px; }
  label { display: inline-flex; gap: 6px; align-items: center; margin: 8px 16px 8px 0; }
  #log {
    height: 60vh;
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid #888;
    padding: 0 8px;
  }
  #log p { margin: 8px 0; }
`;
document.head.append(
  Object.assign(document.createElement('style'), { textContent: css }),
);

const scroller = document.querySelector<HTMLElement>('#log')!;
const stick = document.querySelector<HTMLInputElement>('#stick')!;
const grow = document.querySelector<HTMLInputElement>('#grow')!;
const status = document.querySelector<HTMLElement>('#status')!;

const instance = createInstance(log, {});
const binder = createBinder(instance);
binder.attach('root', scroller);
instance.start();
binder.start();

const show = () => {
  const { isFollowing, isAtBottom } = instance.getState();
  stick.checked = isFollowing;
  status.textContent = `${isFollowing ? 'Following' : 'Not following'}, ${
    isAtBottom ? 'at the end' : 'away from the end'
  }`;
};
instance.subscribe(show);
show();

stick.addEventListener('change', () => {
  if (stick.checked) instance.api.scrollToBottom();
  else instance.api.release();
});

const WORDS =
  'the list grows by a word every frame while a finger drags it up slowly so it stays within the distance that counts as the end'.split(
    ' ',
  );
let words = 0;
let paragraph: HTMLElement | null = null;

const tick = () => {
  if (grow.checked) {
    if (!paragraph || words % 24 === 0) {
      paragraph = document.createElement('p');
      paragraph.textContent = `${scroller.children.length + 1}.`;
      scroller.append(paragraph);
    }
    paragraph.append(` ${WORDS[words % WORDS.length]}`);
    words++;
  }
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
