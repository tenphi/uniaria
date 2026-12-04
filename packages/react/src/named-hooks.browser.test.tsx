import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useRef } from 'react';
import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useButton, useButtonState } from './button';
import { mergeProps } from './merge-props';
import { useSwitch, useSwitchState } from './switch';

let root: Root | undefined;
let container: HTMLElement | undefined;

function render(node: ReactNode): HTMLElement {
  if (!root) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  }
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container!;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
});

describe('mergeProps with part props', () => {
  function Save(props: {
    readonly onPress: () => void;
    readonly onKeyDown?: (event: KeyboardEvent) => void;
    readonly own?: RefObject<HTMLButtonElement | null>;
    readonly className?: string;
  }) {
    const save = useButton({ onPress: props.onPress });
    return (
      <button
        {...mergeProps(save.parts.root, {
          onKeyDown: props.onKeyDown,
          ref: props.own,
          className: props.className,
        })}
      >
        Save
      </button>
    );
  }

  it("runs the consumer's handler first, then UniAria's", async () => {
    const calls: string[] = [];
    const element = render(
      <Save
        onPress={() => calls.push('press')}
        onKeyDown={() => calls.push('own')}
      />,
    ).querySelector('button')!;
    element.focus();
    // WebKit sometimes loses this key (#105): say whether the button had
    // focus before it, and where focus was after it.
    expect(document.activeElement).toBe(element);
    await keyboard.press('Enter');
    expect(
      calls,
      `focus after the key: ${document.activeElement?.tagName}, page focus: ${document.hasFocus()}`,
    ).toEqual(['own', 'press']);
  });

  it("skips UniAria's handler when the consumer's prevents the default", async () => {
    const onPress = vi.fn();
    const element = render(
      <Save onPress={onPress} onKeyDown={(event) => event.preventDefault()} />,
    ).querySelector('button')!;
    element.focus();
    await keyboard.press('Enter');
    expect(onPress).not.toHaveBeenCalled();
  });

  it('keeps the part working with a ref of its own, across renders', async () => {
    const onPress = vi.fn();
    let own: RefObject<HTMLButtonElement | null> | undefined;
    function Holder(props: { readonly className: string }) {
      own = useRef<HTMLButtonElement | null>(null);
      return <Save onPress={onPress} own={own} className={props.className} />;
    }
    const element = render(<Holder className="first" />).querySelector(
      'button',
    )!;
    render(<Holder className="second" />);
    expect(own?.current).toBe(element);
    expect(element.className).toBe('second');
    expect(element.getAttribute('data-uni')).toBe('button');
    element.focus();
    await keyboard.press('Enter');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(element.hasAttribute('data-focus-visible')).toBe(true);
  });
});

describe('named hooks', () => {
  it('useButton renders as useBehavior(button) does', () => {
    function Save() {
      const save = useButton();
      return <button {...save.parts.root}>Save</button>;
    }
    const element = render(<Save />).querySelector('button')!;
    expect(element.getAttribute('data-uni')).toBe('button');
    expect(element.getAttribute('type')).toBe('button');
  });

  it('useSwitchState reads one value of the state', async () => {
    const onSelectedChange = vi.fn();
    function Wifi() {
      const wifi = useSwitch({ defaultSelected: false, onSelectedChange });
      const isSelected = useSwitchState(wifi, (state) => state.isSelected);
      return (
        <label {...wifi.parts.root}>
          <input {...wifi.parts.input} />
          <span {...wifi.parts.label}>Wi-Fi</span>
          <output>{isSelected ? 'on' : 'off'}</output>
        </label>
      );
    }
    const container = render(<Wifi />);
    const input = container.querySelector('input')!;
    expect(container.querySelector('output')!.textContent).toBe('off');
    input.focus();
    await keyboard.press(' ');
    await vi.waitFor(() =>
      expect(container.querySelector('output')!.textContent).toBe('on'),
    );
    // The change callback gets the change's details too.
    expect(onSelectedChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: 'press', source: 'keyboard' }),
    );
    expect(useButtonState).toBeTypeOf('function');
  });
});
