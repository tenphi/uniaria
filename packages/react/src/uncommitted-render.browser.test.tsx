/**
 * Renders React doesn't commit, or not yet (#255): a transition that
 * suspends, yields or is superseded by an urgent update, a sibling that
 * suspends, and StrictMode's extra render. The page shows the last committed
 * render, so handlers, flushes and state reads see its props, never those of
 * a render it doesn't show.
 */

import { toggleButton } from '@uniaria/core/toggle-button';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import {
  StrictMode,
  Suspense,
  memo,
  useLayoutEffect,
  useState,
  useTransition,
} from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

let root: Root | undefined;
let container: HTMLElement | undefined;

function render(node: ReactNode): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(node));
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
});

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Data a component suspends on until `resolve()`. */
function createResource() {
  let isDone = false;
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = () => {
      isDone = true;
      done();
    };
  });
  return {
    read() {
      if (!isDone) throw promise;
    },
    resolve,
  };
}

/** A component that takes long enough to render that React yields after it. */
function Slow({ isOn }: { readonly isOn: boolean }) {
  if (isOn) {
    const end = performance.now() + 8;
    while (performance.now() < end);
  }
  return null;
}

interface ToggleProps {
  readonly isSelected: boolean;
  readonly onSelectedChange: (isSelected: boolean) => void;
  readonly onRender: (isSelected: boolean) => void;
  readonly handle?: { current?: BehaviorHandle<typeof toggleButton> };
}

function Toggle({ onRender, handle, ...props }: ToggleProps) {
  onRender(props.isSelected);
  const ui = useBehavior(toggleButton, props);
  if (handle) handle.current = ui;
  return <button {...ui.parts.root}>Bold</button>;
}

const MemoToggle = memo(Toggle);

/** Shows the toggle's selected state, read through `useBehaviorState`. */
function Status({
  handle,
}: {
  readonly handle: { current?: BehaviorHandle<typeof toggleButton> };
}) {
  const isSelected = useBehaviorState(
    handle.current!.instance,
    (state) => state.isSelected,
  );
  return <output>{isSelected ? 'On' : 'Off'}</output>;
}

describe('a render that never commits', () => {
  it('leaves a transition that suspends out of handlers and flushes', async () => {
    const data = createResource();
    const renders: boolean[] = [];
    const changes: boolean[] = [];
    let select: () => void = () => undefined;
    function Data() {
      data.read();
      return <p>Data</p>;
    }
    function App() {
      const [isSelected, setSelected] = useState(false);
      const [, startPending] = useTransition();
      select = () => startPending(() => setSelected(true));
      return (
        <Suspense fallback={<p>Loading</p>}>
          <Toggle
            isSelected={isSelected}
            onSelectedChange={(value) => changes.push(value)}
            onRender={(value) => renders.push(value)}
          />
          {isSelected && <Data />}
        </Suspense>
      );
    }
    const element = render(<App />).querySelector('button')!;
    await pointer.moveOutside(element);

    select();
    await expect.poll(() => renders.at(-1)).toBe(true);
    await nextTask();
    // React keeps showing the committed render while the transition waits.
    expect(container!.textContent).not.toContain('Loading');
    expect(element.getAttribute('aria-pressed')).toBe('false');

    // A flush the page causes writes the committed props...
    await pointer.move(element);
    expect(element.hasAttribute('data-hovered')).toBe(true);
    expect(element.getAttribute('aria-pressed')).toBe('false');
    // ...and a press asks for the value after the one it shows.
    await pointer.click(element);
    expect(changes).toEqual([true]);

    data.resolve();
    await expect.poll(() => container!.textContent).toContain('Data');
    expect(element.getAttribute('aria-pressed')).toBe('true');
  });

  it('leaves a sibling that suspends during an update out of the instance', async () => {
    const data = createResource();
    const renders: boolean[] = [];
    const changes: boolean[] = [];
    const handle: { current?: BehaviorHandle<typeof toggleButton> } = {};
    let select: () => void = () => undefined;
    function Data() {
      data.read();
      return <p>Data</p>;
    }
    function App() {
      const [isSelected, setSelected] = useState(false);
      select = () => flushSync(() => setSelected(true));
      return (
        <Suspense fallback={<p>Loading</p>}>
          <Toggle
            isSelected={isSelected}
            onSelectedChange={(value) => changes.push(value)}
            onRender={(value) => renders.push(value)}
            handle={handle}
          />
          {isSelected && <Data />}
        </Suspense>
      );
    }
    const element = render(<App />).querySelector('button')!;
    await pointer.moveOutside(element);
    const instance = handle.current!.instance;

    select();
    await nextTask();
    expect(renders.at(-1)).toBe(true);
    // The fallback shows, and the toggle is hidden and stopped.
    expect(container!.textContent).toContain('Loading');
    expect(instance.isStarted()).toBe(false);
    // Its state is still the committed render's.
    expect(instance.getState().isSelected).toBe(false);

    data.resolve();
    await expect.poll(() => element.getAttribute('aria-pressed')).toBe('true');
    expect(instance.isStarted()).toBe(true);
    expect(instance.getState().isSelected).toBe(true);
    expect(changes).toEqual([]);
  });

  it('shows nothing of a transition before it commits', async () => {
    const renders: boolean[] = [];
    const changes: boolean[] = [];
    let select: () => void = () => undefined;
    let isPending = false;
    function App() {
      const [isSelected, set] = useState(false);
      const [pending, startPending] = useTransition();
      select = () => startPending(() => set(true));
      useLayoutEffect(() => {
        isPending = pending;
      });
      return (
        <>
          <MemoToggle
            isSelected={isSelected}
            onSelectedChange={(value) => changes.push(value)}
            onRender={(value) => renders.push(value)}
          />
          {Array.from({ length: 30 }, (_, index) => (
            <Slow key={index} isOn={isSelected} />
          ))}
        </>
      );
    }
    const element = render(<App />).querySelector('button')!;
    await pointer.moveOutside(element);

    select();
    // The transition renders the toggle, then yields in the slow siblings.
    while (renders.at(-1) !== true) await nextTask();
    expect(isPending).toBe(true);
    expect(element.getAttribute('aria-pressed')).toBe('false');
    // Focus flushes the store, and a click presses, before the commit.
    element.focus();
    const seen = element.getAttribute('aria-pressed');
    element.click();
    expect({ seen, changes }).toEqual({ seen: 'false', changes: [true] });

    await expect.poll(() => isPending).toBe(false);
  });

  it('keeps the committed props when an urgent update supersedes a transition', async () => {
    const renders: boolean[] = [];
    const changes: boolean[] = [];
    const handle: { current?: BehaviorHandle<typeof toggleButton> } = {};
    const onSelectedChange = (value: boolean) => changes.push(value);
    const onRender = (value: boolean) => renders.push(value);
    let setPending: (isSelected: boolean) => void = () => undefined;
    let setUrgent: (isSelected: boolean) => void = () => undefined;
    let isPending = false;
    function App() {
      const [isSelected, set] = useState(false);
      const [pending, startPending] = useTransition();
      setPending = (value) => startPending(() => set(value));
      setUrgent = (value) => flushSync(() => set(value));
      useLayoutEffect(() => {
        isPending = pending;
      });
      return (
        <>
          <MemoToggle
            isSelected={isSelected}
            onSelectedChange={onSelectedChange}
            onRender={onRender}
            handle={handle}
          />
          {Array.from({ length: 30 }, (_, index) => (
            <Slow key={index} isOn={isSelected} />
          ))}
        </>
      );
    }
    const element = render(<App />).querySelector('button')!;
    await pointer.moveOutside(element);
    const instance = handle.current!.instance;

    setPending(true);
    while (renders.at(-1) !== true) await nextTask();
    // An urgent update puts the state back before the transition commits,
    // so the memoized toggle never renders again.
    setUrgent(false);
    await expect.poll(() => isPending).toBe(false);
    expect(renders).toEqual([false, true]);
    expect(element.getAttribute('aria-pressed')).toBe('false');
    expect(instance.getState().isSelected).toBe(false);

    // A flush writes what the page shows, and a press asks for the next.
    await pointer.move(element);
    expect(element.getAttribute('aria-pressed')).toBe('false');
    await pointer.click(element);
    expect(changes).toEqual([true]);
  });

  it('keeps a superseded transition out of state another component reads', async () => {
    const renders: boolean[] = [];
    const handle: { current?: BehaviorHandle<typeof toggleButton> } = {};
    const onRender = (value: boolean) => renders.push(value);
    const onSelectedChange = () => undefined;
    let setPending: (isSelected: boolean) => void = () => undefined;
    let setUrgent: (isSelected: boolean) => void = () => undefined;
    let isPending = false;
    function App() {
      const [isSelected, set] = useState(false);
      const [pending, startPending] = useTransition();
      setPending = (value) => startPending(() => set(value));
      setUrgent = (value) => flushSync(() => set(value));
      useLayoutEffect(() => {
        isPending = pending;
      });
      return (
        <>
          <MemoToggle
            isSelected={isSelected}
            onSelectedChange={onSelectedChange}
            onRender={onRender}
            handle={handle}
          />
          {Array.from({ length: 30 }, (_, index) => (
            <Slow key={index} isOn={isSelected} />
          ))}
          <Status handle={handle} />
        </>
      );
    }
    const page = render(<App />);
    const element = page.querySelector('button')!;
    await pointer.moveOutside(element);

    setPending(true);
    while (renders.at(-1) !== true) await nextTask();
    setUrgent(false);
    await expect.poll(() => isPending).toBe(false);
    expect(page.querySelector('output')!.textContent).toBe('Off');

    // Hover notifies the store; the status reads the toggle's state again.
    await pointer.move(element);
    await nextTask();
    expect(page.querySelector('output')!.textContent).toBe('Off');
  });

  it('renders a transition once when it reads the state its props change', async () => {
    const renders: string[] = [];
    let slowRenders = 0;
    const onSelectedChange = () => undefined;
    const Reading = memo(function Reading({
      isSelected,
    }: {
      readonly isSelected: boolean;
    }) {
      const ui = useBehavior(toggleButton, { isSelected, onSelectedChange });
      const shown = useBehaviorState(ui, (state) => state.isSelected);
      renders.push(`${isSelected}:${shown}`);
      return <button {...ui.parts.root}>Bold</button>;
    });
    function Counted({ isOn }: { readonly isOn: boolean }) {
      if (isOn) slowRenders++;
      return <Slow isOn={isOn} />;
    }
    let select: () => void = () => undefined;
    let isPending = false;
    function App() {
      const [isSelected, set] = useState(false);
      const [pending, startPending] = useTransition();
      select = () => startPending(() => set(true));
      useLayoutEffect(() => {
        isPending = pending;
      });
      return (
        <>
          <Reading isSelected={isSelected} />
          {Array.from({ length: 30 }, (_, index) => (
            <Counted key={index} isOn={isSelected} />
          ))}
        </>
      );
    }
    render(<App />);
    renders.length = 0;

    select();
    await expect.poll(() => isPending).toBe(true);
    await expect.poll(() => isPending).toBe(false);
    // The transition yields after the component, and the end of that task
    // gives the instance its committed props back until the commit. React
    // checks the state the component read against them, and would render
    // the whole transition again, without yielding, if it differed.
    expect(renders).toEqual(['true:true']);
    expect(slowRenders).toBe(30);
  });

  it('never gives the instance the props of an older render', async () => {
    let setSelected: (isSelected: boolean) => void = () => undefined;
    let setCount: (count: number) => void = () => undefined;
    let current: BehaviorHandle<typeof toggleButton> | undefined;
    const onSelectedChange = () => undefined;
    function Shown({
      handle,
    }: {
      readonly handle: BehaviorHandle<typeof toggleButton>;
    }) {
      const isSelected = useBehaviorState(handle, (state) => state.isSelected);
      return <output>{isSelected ? 'On' : 'Off'}</output>;
    }
    function App() {
      const [isSelected, set] = useState(false);
      const [count, setCountState] = useState(0);
      setSelected = set;
      setCount = setCountState;
      const ui = useBehavior(toggleButton, { isSelected, onSelectedChange });
      current = ui;
      // A handle kept from the first render.
      const [first] = useState(ui);
      return (
        <>
          <button {...ui.parts.root}>Bold</button>
          <Shown handle={first} />
          <span>{count}</span>
        </>
      );
    }
    const page = render(<App />);
    const element = page.querySelector('button')!;
    await pointer.moveOutside(element);

    flushSync(() => setSelected(true));
    flushSync(() => setCount(1));
    expect(page.querySelector('output')!.textContent).toBe('On');
    expect(current!.instance.getState().isSelected).toBe(true);
    await pointer.move(element);
    expect(element.getAttribute('aria-pressed')).toBe('true');
  });

  it('changes nothing under StrictMode, which renders twice', async () => {
    const changes: string[] = [];
    let renders = 0;
    let setSelected: (isSelected: boolean) => void = () => undefined;
    function App() {
      const [isSelected, set] = useState(false);
      setSelected = set;
      const render = ++renders;
      const ui = useBehavior(toggleButton, {
        isSelected,
        onSelectedChange: (value) => changes.push(`${render}:${value}`),
      });
      return <button {...ui.parts.root}>Bold</button>;
    }
    const element = render(
      <StrictMode>
        <App />
      </StrictMode>,
    ).querySelector('button')!;

    flushSync(() => setSelected(true));
    expect(element.getAttribute('aria-pressed')).toBe('true');
    await pointer.move(element);
    expect(element.getAttribute('aria-pressed')).toBe('true');
    await pointer.click(element);
    // The callback of the render React kept: the second of each pair.
    expect(changes).toEqual([`${renders}:false`]);
  });
});
