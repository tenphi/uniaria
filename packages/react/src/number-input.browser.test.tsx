/**
 * NumberInput in a design system's own field layout (composition spec,
 * NumberInput; Resolved questions 14): the layout renders its label, and the
 * input and its buttons take their names from it through `labelledBy`.
 * NumberField's suite covers the number behavior NumberInput holds; these
 * cover NumberInput on its own.
 */

import {
  keyboard,
  pointer,
  releaseInput,
  spokenPhrases,
} from '@uniaria/testing/browser';
import { StrictMode, useId } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useNumberInput, useNumberInputState } from './number-input';

let renders = 0;

/** The layout: a label beside the box, as a design system's Field draws it. */
function Volume(props: {
  defaultValue?: number;
  onValueChange?: (value: number | null) => void;
}) {
  const labelId = useId();
  const ui = useNumberInput({
    minValue: 0,
    maxValue: 10,
    locale: 'en-US',
    labelledBy: labelId,
    ...props,
  });
  renders++;
  return (
    <div>
      <span id={labelId}>Volume</span>
      <div {...ui.parts.root}>
        <button {...ui.parts.decrement}>−</button>
        <input {...ui.parts.input} />
        <button {...ui.parts.increment}>+</button>
      </div>
    </div>
  );
}

let root: Root | undefined;

function render(node: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const q = (container: HTMLElement, selector: string) =>
  container.querySelector<HTMLElement>(selector)!;

describe('NumberInput in a layout of its own', () => {
  it('takes its names from the layout’s label', () => {
    const container = render(<Volume defaultValue={5} />);
    const label = q(container, 'span');
    const input = q(container, 'input') as HTMLInputElement;
    const increment = q(container, '[data-element="Increment"]');
    expect(q(container, '[data-uni="number-input"]')).toBeTruthy();
    expect(input.getAttribute('aria-labelledby')).toBe(label.id);
    expect(input.value).toBe('5');
    // The default name ends with the label, as NumberField's does.
    expect(increment.getAttribute('aria-label')).toBe('Increase');
    expect(increment.getAttribute('aria-labelledby')).toBe(
      `${increment.id} ${label.id}`,
    );
    expect(increment.getAttribute('aria-controls')).toBe(input.id);
  });

  it('steps with keys and buttons and re-renders nothing', async () => {
    const changes: (number | null)[] = [];
    const container = render(
      <Volume
        defaultValue={5}
        onValueChange={(value) => changes.push(value)}
      />,
    );
    const input = q(container, 'input') as HTMLInputElement;
    renders = 0;
    input.focus();
    await keyboard.press('ArrowUp');
    await expect.poll(() => input.value).toBe('6');
    await pointer.click(q(container, '[data-element="Decrement"]'));
    await pointer.click(q(container, '[data-element="Decrement"]'));
    await expect.poll(() => input.value).toBe('4');
    await keyboard.press('End');
    await expect.poll(() => input.value).toBe('10');
    expect(changes).toEqual([6, 5, 4, 10]);
    expect(renders).toBe(0);
  });

  it('a press on the box outside the buttons focuses the input', async () => {
    function Gain() {
      const ui = useNumberInput({ defaultValue: 0 });
      return (
        <div {...ui.parts.root}>
          <input aria-label="Gain" {...ui.parts.input} />
          <span className="unit">dB</span>
        </div>
      );
    }
    const container = render(<Gain />);
    await pointer.click(q(container, '.unit'));
    expect(document.activeElement).toBe(q(container, 'input'));
  });

  it('a form reset goes back to defaultValue', async () => {
    const changes: (number | null)[] = [];
    const container = render(
      <form>
        <Volume
          defaultValue={3}
          onValueChange={(value) => changes.push(value)}
        />
      </form>,
    );
    const input = q(container, 'input') as HTMLInputElement;
    input.focus();
    await keyboard.press('ArrowUp');
    await expect.poll(() => input.value).toBe('4');
    (q(container, 'form') as HTMLFormElement).reset();
    await expect.poll(() => input.value).toBe('3');
    expect(changes).toEqual([4, 3]);
  });

  it('keeps its value when onReset above the form prevents the reset', async () => {
    const changes: (number | null)[] = [];
    const container = render(
      <div onReset={(event) => event.preventDefault()}>
        <form>
          <Volume
            defaultValue={3}
            onValueChange={(value) => changes.push(value)}
          />
        </form>
      </div>,
    );
    const input = q(container, 'input') as HTMLInputElement;
    input.focus();
    await keyboard.press('ArrowUp');
    await expect.poll(() => input.value).toBe('4');
    (q(container, 'form') as HTMLFormElement).reset();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(input.value).toBe('4');
    expect(changes).toEqual([4]);
  });

  it('reads its state on demand', async () => {
    let seen: boolean | undefined;
    function Bounded() {
      const ui = useNumberInput({ defaultValue: 10, maxValue: 10 });
      seen = useNumberInputState(ui, (state) => state.canIncrement);
      return (
        <div {...ui.parts.root}>
          <input aria-label="Seats" {...ui.parts.input} />
          <button {...ui.parts.increment}>+</button>
        </div>
      );
    }
    render(<Bounded />);
    expect(seen).toBe(false);
  });

  it('scrubs from a scrub area in the layout, rendering only what reads isScrubbing', async () => {
    // The pointer stays unlocked, so the page's pointer moves are the drag's.
    const fallbacks = Symbol.for('@uniaria/fallbacks/v1');
    Reflect.set(window, fallbacks, { pointerLock: false });
    const changes: (number | null)[] = [];
    let badgeRenders = 0;
    function Badge(props: { ui: ReturnType<typeof useNumberInput> }) {
      const isScrubbing = useNumberInputState(
        props.ui,
        (state) => state.isScrubbing,
      );
      badgeRenders++;
      return <output>{isScrubbing ? 'scrubbing' : 'idle'}</output>;
    }
    function Size() {
      const ui = useNumberInput({
        defaultValue: 50,
        locale: 'en-US',
        labelledBy: 'size-label',
        onValueChange: (value) => changes.push(value),
      });
      renders++;
      return (
        <div>
          <span
            {...ui.parts.scrubArea}
            id="size-label"
            className="area"
            style={{
              position: 'fixed',
              left: 100,
              top: 200,
              width: 40,
              height: 20,
            }}
          >
            Size
          </span>
          <div {...ui.parts.root}>
            <input {...ui.parts.input} />
          </div>
          <Badge ui={ui} />
          <span
            className="mark"
            style={{
              position: 'fixed',
              left: 129,
              top: 209,
              width: 2,
              height: 2,
              pointerEvents: 'none',
            }}
          />
        </div>
      );
    }
    try {
      const container = render(<Size />);
      const input = q(container, 'input') as HTMLInputElement;
      const area = q(container, '.area');
      expect(area.getAttribute('data-orientation')).toBe('horizontal');
      renders = 0;
      badgeRenders = 0;
      await pointer.down(area);
      await pointer.move(q(container, '.mark'));
      await expect.poll(() => input.value).toBe('55');
      expect(area.hasAttribute('data-scrubbing')).toBe(true);
      expect(q(container, 'output').textContent).toBe('scrubbing');
      await pointer.up();
      await expect.poll(() => q(container, 'output').textContent).toBe('idle');
      // The page's move may come in steps, each one change.
      expect(changes.at(-1)).toBe(55);
      expect(renders).toBe(0);
      expect(badgeRenders).toBeGreaterThan(0);
    } finally {
      Reflect.deleteProperty(window, fallbacks);
    }
  });

  it('is read with the layout’s label', async () => {
    render(<Volume defaultValue={5} />);
    const phrases = await spokenPhrases();
    expect(phrases).toContain('Number field, Volume, 5');
    expect(phrases).toContain('button, Increase Volume, 1 control');
    expect(phrases).toContain('button, Decrease Volume, 1 control');
  });
});
