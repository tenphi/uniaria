import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindResizeHandle } from './resize-handle';
import type { ResizeHandle } from './resize-handle';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
  expect(document.adoptedStyleSheets).toEqual([]);
});

/**
 * A 400 by 100 box at the page's corner with a handle 2 pixels wide in its
 * middle, 199 to 201: its hit area for a mouse goes from 195 to 205.
 */
function mount(
  options: Partial<ResizeHandle> = {},
  root: Document | ShadowRoot = document,
) {
  const box = document.createElement('div');
  box.style.cssText =
    'position: absolute; left: 0; top: 0; width: 400px; height: 100px';
  box.innerHTML =
    '<div id="content" style="position: absolute; inset: 0"></div>' +
    '<div id="handle" style="position: absolute; left: 199px; top: 0; width: 2px; height: 100px"></div>';
  (root === document ? document.body : root).append(box);
  const element = box.querySelector<HTMLElement>('#handle')!;
  const log: string[] = [];
  const handle: ResizeHandle = {
    element,
    container: () => box,
    axis: () => 'x',
    cursor: () => 'col-resize',
    onPress: (event, isNearest) =>
      log.push(`press ${event.clientX} ${isNearest}`),
    onDoubleClick: () => log.push('double'),
    onHoverChange: (isHovered) => log.push(isHovered ? 'over' : 'out'),
    ...options,
  };
  const registration = bindResizeHandle(handle);
  cleanups.push(() => registration.remove());
  return {
    box,
    element,
    content: box.querySelector<HTMLElement>('#content')!,
    log,
    registration,
  };
}

/** Sends a pointer event to what is at a point, shadow roots included. */
function send(
  type: string,
  x: number,
  y = 50,
  init: PointerEventInit = {},
): boolean {
  let target = document.elementFromPoint(x, y)!;
  while (target.shadowRoot) {
    target = target.shadowRoot.elementFromPoint(x, y)!;
  }
  const isMouseEvent = type === 'click' || type === 'dblclick';
  const Type = isMouseEvent ? MouseEvent : PointerEvent;
  return target.dispatchEvent(
    new Type(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      detail: isMouseEvent ? 1 : 0,
      ...init,
    }),
  );
}
const cursor = () => getComputedStyle(document.body).cursor;
const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

describe('bindResizeHandle', () => {
  it('hears presses from 4 pixels either side, and prevents them', () => {
    const { log } = mount();
    for (const x of [194, 195, 200, 204, 206]) {
      const isDefault = send('pointerdown', x);
      expect(isDefault, String(x)).toBe(x === 194 || x === 206);
      send('pointerup', x);
    }
    expect(log.filter((each) => each.startsWith('press'))).toEqual([
      'press 195 true',
      'press 200 true',
      'press 204 true',
    ]);
  });

  it('takes 24 pixels for a touch, and shows no cursor or hover for it', () => {
    const { log } = mount();
    const touch = { pointerType: 'touch' };
    send('pointermove', 190, 50, touch);
    send('pointerdown', 190, 50, touch);
    expect(cursor()).toBe('auto');
    send('pointerup', 190, 50, touch);
    expect(log).toEqual(['press 190 true']);
  });

  it('leaves other buttons and a second touch alone', () => {
    const { log } = mount();
    expect(send('pointerdown', 200, 50, { button: 2 })).toBe(true);
    expect(
      send('pointerdown', 200, 50, { pointerType: 'touch', isPrimary: false }),
    ).toBe(true);
    expect(log).toEqual([]);
  });

  it('leaves a press on a scrollbar beside the handle alone', () => {
    const { content, log } = mount();
    // A classic scrollbar 15 pixels wide, or none where the engine only has
    // overlay ones, whose presses the content gets.
    content.style.cssText =
      'position: absolute; left: 0; top: 0; width: 199px; height: 100px; overflow-y: scroll';
    if (content.clientWidth === 199) return;
    expect(send('pointerdown', 197)).toBe(true);
    send('pointermove', 197);
    expect(log).toEqual([]);
  });

  it.each([
    ['a dialog', '<dialog open id="over"></dialog>'],
    ['a fixed element', '<div id="over" style="position: fixed"></div>'],
  ])('leaves a press on %s laid over it alone', (_, html) => {
    const { content, log } = mount();
    content.insertAdjacentHTML('beforeend', html);
    const over = content.querySelector<HTMLElement>('#over')!;
    over.style.cssText +=
      '; left: 180px; top: 20px; width: 40px; height: 40px; margin: 0; padding: 0; border: 0';
    content.style.zIndex = '1';
    send('pointermove', 204);
    expect(send('pointerdown', 204)).toBe(true);
    expect(log).toEqual([]);
    // Beside the overlay, the content is the handle's again.
    send('pointerdown', 204, 80);
    expect(log).toEqual(['press 204 true']);
  });

  it('works inside a shadow root', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const { log } = mount({}, host.attachShadow({ mode: 'open' }));
    send('pointermove', 204);
    expect(cursor()).toBe('col-resize');
    expect(send('pointerdown', 204)).toBe(false);
    expect(log).toEqual(['over', 'press 204 true']);
  });

  it('stops the click beside the handle, and no later one', async () => {
    const { content } = mount();
    const onClick = vi.fn();
    content.addEventListener('click', onClick);
    send('pointerdown', 204);
    send('pointerup', 204);
    expect(send('click', 204)).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve));
    send('click', 204);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('lets a script’s click through while the press is on', () => {
    const { content } = mount();
    const onClick = vi.fn();
    content.addEventListener('click', onClick);
    send('pointerdown', 204);
    content.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('stops the click of a press whose drag ended before the release', () => {
    const { content, registration } = mount();
    const onClick = vi.fn();
    content.addEventListener('click', onClick);
    send('pointerdown', 204);
    // As Escape does.
    registration.release();
    send('pointerup', 204);
    send('click', 204);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('hears a double-click beside the handle, and leaves one on it', () => {
    const { log, element } = mount();
    const onDouble = vi.fn();
    element.addEventListener('dblclick', onDouble);
    for (const x of [204, 200]) {
      send('pointerdown', x);
      send('pointerup', x);
      send('click', x);
      send('dblclick', x);
    }
    expect(log.filter((each) => each === 'double')).toHaveLength(1);
    expect(onDouble).toHaveBeenCalledOnce();
  });

  it('ends the hover over a frame, where the page hears no moves', () => {
    const { content, log } = mount();
    content.innerHTML =
      '<iframe style="position: absolute; left: 203px; width: 100px; height: 100px; border: 0"></iframe>';
    send('pointermove', 202);
    send('pointerover', 204);
    expect(log).toEqual(['over', 'out']);
    expect(cursor()).toBe('auto');
  });

  it('shows the cursor while hovered and pressed, and what it is on after', async () => {
    const { log } = mount();
    send('pointermove', 204);
    expect(cursor()).toBe('col-resize');
    send('pointerdown', 204);
    send('pointermove', 300, 50, { buttons: 1 });
    expect(cursor()).toBe('col-resize');
    send('pointerup', 300);
    await frame();
    expect(cursor()).toBe('auto');
    expect(log).toEqual(['over', 'press 204 true', 'out']);
  });

  it('yields to any cursor of the consumer’s', () => {
    const { content } = mount();
    const style = document.createElement('style');
    style.textContent = '#content { cursor: help }';
    document.body.append(style);
    send('pointermove', 204);
    expect(getComputedStyle(content).cursor).toBe('help');
    expect(cursor()).toBe('col-resize');
  });

  it('ends a press whose release the page missed', async () => {
    mount();
    send('pointerdown', 200);
    expect(cursor()).toBe('col-resize');
    send('pointermove', 300);
    await frame();
    expect(cursor()).toBe('auto');
  });

  it('leaves a press to its own pointer while another kind presses', () => {
    const { log } = mount();
    send('pointerdown', 200);
    send('pointerdown', 200, 50, { pointerType: 'touch', pointerId: 2 });
    expect(log).toEqual(['press 200 true']);
    expect(cursor()).toBe('col-resize');
  });

  it('ends no press at a pointerover, which WebKit sends with no button', async () => {
    mount();
    send('pointerdown', 200);
    send('pointerover', 300);
    await frame();
    await frame();
    expect(cursor()).toBe('col-resize');
  });

  it('drops a handle that can’t move any more, or that goes', () => {
    let axis: 'x' | null = 'x';
    const { log, registration } = mount({ axis: () => axis });
    send('pointermove', 200);
    axis = null;
    registration.refresh();
    expect(cursor()).toBe('auto');
    axis = 'x';
    send('pointermove', 201);
    expect(cursor()).toBe('col-resize');
    registration.remove();
    expect(cursor()).toBe('auto');
    expect(log).toEqual(['over', 'out', 'over', 'out']);
  });

  it('listens on the document only while it has handles', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const first = mount();
    const added = add.mock.calls.length;
    expect(added).toBeGreaterThan(0);
    const second = mount();
    expect(add.mock.calls.length).toBe(added);
    first.registration.remove();
    expect(remove).not.toHaveBeenCalled();
    second.registration.remove();
    expect(remove.mock.calls.length).toBe(added);
    add.mockRestore();
    remove.mockRestore();
  });
});
