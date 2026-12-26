import { afterEach, describe, expect, it, vi } from 'vitest';

import { createStack } from './stack';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

/** A stack of one toast, `a`, with a child 40 pixels high. */
function setUp(style = '') {
  const element = document.createElement('div');
  element.style.cssText = style;
  element.innerHTML = '<div style="height: 40px"></div>';
  document.body.append(element);
  let keys = ['a'];
  const onChange = vi.fn();
  const stack = createStack({ keys: () => keys, onChange });
  stack.update();
  const stop = stack.observe('a', element);
  cleanups.push(stop);
  return {
    stack,
    element,
    child: element.firstElementChild as HTMLElement,
    onChange,
    stop,
    setKeys(next: string[]) {
      keys = next;
      stack.update();
    },
  };
}

const frames = async (count: number) => {
  for (let i = 0; i < count; i += 1) {
    await new Promise(requestAnimationFrame);
  }
};

describe('a toast’s own height', () => {
  it.each(['border-box', 'content-box'])(
    'counts its padding and border: %s',
    (boxSizing) => {
      const { stack } = setUp(
        `box-sizing: ${boxSizing}; padding: 5px 0; border: 2px solid`,
      );
      expect(stack.of('a')?.height).toBe(54);
      expect(stack.size()).toEqual({ front: 54, all: 54 });
    },
  );

  it('is known while an inline height, important or not, says otherwise', () => {
    const { stack, element } = setUp('height: 10px !important');
    expect(stack.of('a')?.height).toBe(40);
    expect(element.style.getPropertyValue('height')).toBe('10px');
    expect(element.style.getPropertyPriority('height')).toBe('important');
  });

  it('isn’t known while it has no box, and is once it does', async () => {
    const { stack, element } = setUp('display: none');
    expect(stack.of('a')).toEqual({ index: 0, offset: 0 });
    expect(stack.size()).toBe(undefined);
    element.style.display = 'block';
    await vi.waitFor(() => expect(stack.of('a')?.height).toBe(40));
  });
});

describe('measuring again', () => {
  it('a height the CSS sets measures nothing', async () => {
    const { element, onChange } = setUp();
    await frames(3);
    onChange.mockClear();
    const read = vi.spyOn(element, 'getAnimations');
    element.style.height = '10px';
    await frames(3);
    expect(read).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('waits for a height transition, and doesn’t cut it short', async () => {
    const { stack, element, child } = setUp(
      // Longer than any wait here: the test ends it.
      'height: 100px; transition: height 60s linear',
    );
    await frames(3);
    element.style.height = '20px';
    await vi.waitFor(() => expect(element.getAnimations()).toHaveLength(1));
    const [transition] = element.getAnimations();
    child.style.height = '60px';
    await frames(3);
    expect(transition!.playState).toBe('running');
    expect(stack.of('a')?.height).toBe(40);
    transition!.finish();
    await vi.waitFor(() => expect(stack.of('a')?.height).toBe(60));
  });

  it('stops with the function it returned', async () => {
    const { child, onChange, stop } = setUp();
    await frames(3);
    stop();
    onChange.mockClear();
    child.style.height = '80px';
    await frames(3);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('the front toast', () => {
  it('keeps the pile’s size until the next one is measured', () => {
    const { stack, setKeys } = setUp();
    setKeys(['b', 'a']);
    expect(stack.of('b')).toEqual({ index: 0, offset: 0 });
    expect(stack.size()).toEqual({ front: 40, all: 40 });
    setKeys([]);
    expect(stack.size()).toBe(undefined);
    // Closing: where it was.
    expect(stack.of('a')).toEqual({ index: 1, offset: 0, height: 40 });
  });
});
