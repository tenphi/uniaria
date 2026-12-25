/**
 * Items whose elements change hands (#601): rows under index keys that change
 * order, so an element goes from one item to another, and an item whose own
 * component replaces its element with the props it was given before.
 */

import { defineBehavior } from '@uniaria/core';
import { createReorder } from '@uniaria/core/dom';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import {
  Fragment,
  StrictMode,
  Suspense,
  memo,
  startTransition,
  useState,
} from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useSlider } from './slider';
import { useSplitter } from './splitter';
import { useTabs } from './tabs';
import { useBehavior } from './use-behavior';

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

/** The rows' refs reach the binder in a microtask, and observers a frame. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const show = async (node: ReactNode) => {
  flushSync(() => root.render(node));
  await settle();
};
const press = async (key: string, times: number) => {
  for (let time = 0; time < times; time++) await keyboard.press(key);
};
const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector)!;
const findPanel = (key: string) => find(`[id$="-panel-${key}"]`);
const width = (key: string) => Math.round(findPanel(key).offsetWidth);

const MODES = [
  ['', (node: ReactNode) => node],
  [' in StrictMode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
] as const;

describe.each(MODES)('rows under index keys%s', (_mode, wrap) => {
  it('panels that change order keep their sizes', async () => {
    function Panels({ keys }: { keys: readonly string[]; turn?: number }) {
      const ui = useSplitter({ panels: keys.map((key) => ({ key })) });
      return (
        <div
          {...ui.parts.root}
          style={{ ...(ui.parts.root.style as CSSProperties), width: 600 }}
        >
          {keys.map((key, index) => [
            <div key={index} {...ui.getItemProps('panel', key)} />,
            index < keys.length - 1 && (
              <div
                key={`${index}-handle`}
                {...ui.getItemProps('handle', key)}
                aria-label={key}
              />
            ),
          ])}
        </div>
      );
    }
    const keys = ['a', 'b', 'c'];
    await show(wrap(<Panels keys={keys} />));
    find('[aria-label="b"]').focus();
    await press('ArrowRight', 5);
    const before = keys.map(width);
    expect(before[1]).toBe(230);
    const reversed = [...keys].reverse();
    for (const turn of [0, 1]) {
      await show(wrap(<Panels keys={reversed} turn={turn} />));
      expect(keys.map(width), `turn ${turn}`).toEqual(before);
    }
    find('[aria-label="c"]').focus();
    await press('ArrowRight', 1);
    expect(width('c')).toBe(before[2]! + 6);
    expect(width('b')).toBe(before[1]! - 6);
  });

  it('a focused option keeps focus as one comes before it', async () => {
    const told: boolean[] = [];
    function Options({ keys }: { keys: readonly string[] }) {
      const ui = useListbox({
        items: keys.map((key) => ({ key, textValue: key })),
        onFocusChange: (isFocused) => told.push(isFocused),
      });
      return (
        <div {...ui.parts.root}>
          <div {...ui.parts.list} aria-label="Letters">
            {keys.map((key, index) => (
              <div key={index} {...ui.getItemProps('option', key)}>
                {key}
              </div>
            ))}
          </div>
        </div>
      );
    }
    await show(wrap(<Options keys={['a', 'b', 'c']} />));
    const second = container.querySelectorAll<HTMLElement>(
      '[data-element="Option"]',
    )[1]!;
    second.focus();
    await settle();
    let blurs = 0;
    second.addEventListener('blur', () => blurs++);
    await show(wrap(<Options keys={['new', 'a', 'b', 'c']} />));
    expect(second.textContent).toBe('a');
    expect(document.activeElement).toBe(second);
    expect(blurs).toBe(0);
    expect(told).toEqual([true]);
  });

  it("a slider's thumbs keep their styles as they change order", async () => {
    function Levels({ keys }: { keys: readonly string[] }) {
      const ui = useSlider({
        defaultValue: [20, 50, 80],
        thumbLabels: ['Low', 'Medium', 'High'],
      });
      return (
        <div {...ui.parts.root}>
          <span {...ui.parts.label}>Levels</span>
          <div {...ui.parts.track}>
            {keys.map((key, index) => (
              <div key={index} {...ui.getItemProps('indexedThumb', key)}>
                <input {...ui.getItemProps('indexedInput', key)} />
              </div>
            ))}
          </div>
        </div>
      );
    }
    const styles = () =>
      [...container.querySelectorAll('input')].map((input) => [
        input.style.position,
        input.style.opacity,
        input.parentElement!.style.touchAction,
      ]);
    await show(wrap(<Levels keys={['0', '1', '2']} />));
    const before = styles();
    expect(before[0]![2]).toBe('none');
    expect(before[0]![0]).toBe('absolute');
    await show(wrap(<Levels keys={['2', '1', '0']} />));
    expect(styles()).toEqual(before);
  });

  it('the tab indicator still follows the size of its tab', async () => {
    // The tabs have a text and a height: with empty ones nothing on the page
    // changes, and WebKit then never reports the new width.
    function Bar({ keys }: { keys: readonly string[] }) {
      const ui = useTabs({
        items: keys.map((key) => ({ key, textValue: key })),
        defaultValue: 'a',
      });
      return (
        <div {...ui.parts.root}>
          <div
            {...ui.parts.list}
            aria-label="Letters"
            style={{ position: 'relative', display: 'flex', width: 400 }}
          >
            {keys.map((key, index) => (
              <div
                key={index}
                {...ui.getItemProps('tab', key)}
                data-tab={key}
                style={{ width: 50, height: 20, flex: 'none' }}
              >
                {key}
              </div>
            ))}
          </div>
        </div>
      );
    }
    const measured = () =>
      find('[data-element="List"]').style.getPropertyValue(
        '--tabs-indicator-width',
      );
    await show(wrap(<Bar keys={['a', 'b', 'c']} />));
    expect(measured()).toBe('50px');
    await show(wrap(<Bar keys={['c', 'b', 'a']} />));
    find('[data-tab="a"]').style.width = '90px';
    await expect.poll(measured).toBe('90px');
  });

  it('the handles of a list to reorder keep their touch-action', async () => {
    const list = defineBehavior({
      name: 'list',
      parts: ['root'],
      itemParts: ['row', 'grip'],
      props: {},
      setup: (ctx) =>
        createReorder(ctx, {
          item: 'row',
          handle: 'grip',
          keys: () => ['a', 'b', 'c'],
          onReorder: () => undefined,
          message: () => '',
        }),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
      connectItem: ({ api }, part, key) =>
        part === 'row' ? api.itemProps(key) : api.handleProps(key),
    });
    function Rows({ keys }: { keys: readonly string[] }) {
      const ui = useBehavior(list, {});
      return (
        <div {...ui.parts.root}>
          {keys.map((key, index) => (
            <div key={index} {...ui.getItemProps('row', key)}>
              <span {...ui.getItemProps('grip', key)}>{key}</span>
            </div>
          ))}
        </div>
      );
    }
    const actions = () =>
      [...container.querySelectorAll('span')].map(
        (grip) => grip.style.touchAction,
      );
    await show(wrap(<Rows keys={['a', 'b', 'c']} />));
    expect(actions()).toEqual(['none', 'none', 'none']);
    await show(wrap(<Rows keys={['c', 'b', 'a']} />));
    expect(actions()).toEqual(['none', 'none', 'none']);
  });
});

describe.each(MODES)(
  'a panel that replaces its own element after a resize%s',
  (_mode, wrap) => {
    /** The owner renders once, so the panel's props are the first ones. */
    function Splitter({
      children,
    }: {
      children: (panel: object) => ReactNode;
    }) {
      const ui = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return (
        <div
          {...ui.parts.root}
          style={{ ...(ui.parts.root.style as CSSProperties), width: 600 }}
        >
          {children(ui.getItemProps('panel', 'a'))}
          <div
            {...ui.getItemProps('handle', 'a')}
            aria-label="a"
            style={{
              ...(ui.getItemProps('handle', 'a').style as CSSProperties),
              height: 40,
            }}
          />
          <div {...ui.getItemProps('panel', 'b')}>
            <i className="mark" style={{ marginLeft: 40 }}>
              x
            </i>
          </div>
        </div>
      );
    }
    let swap!: (tag: 'div' | 'section' | null) => void;
    function Panel(props: object) {
      const [Tag, setTag] = useState<'div' | 'section' | null>('div');
      swap = (tag) => flushSync(() => setTag(tag));
      return Tag && <Tag {...props} />;
    }
    const grow = () => Number(getComputedStyle(findPanel('a')).flexGrow);
    const value = () =>
      Number(find('[aria-label="a"]').getAttribute('aria-valuenow'));

    it('with the keys', async () => {
      await show(wrap(<Splitter>{(panel) => <Panel {...panel} />}</Splitter>));
      find('[aria-label="a"]').focus();
      await press('ArrowRight', 10);
      expect(grow()).toBe(60);
      swap('section');
      await settle();
      expect(findPanel('a').tagName).toBe('SECTION');
      expect(grow()).toBe(60);
      await press('ArrowRight', 10);
      expect([grow(), value()]).toEqual([70, 70]);
    });

    it('in the middle of a drag', async () => {
      await show(wrap(<Splitter>{(panel) => <Panel {...panel} />}</Splitter>));
      await pointer.down(find('[aria-label="a"]'));
      await pointer.move(find('.mark'));
      const dragged = grow();
      expect(dragged).toBeGreaterThan(50);
      swap('section');
      await settle();
      expect(grow()).toBe(dragged);
      await pointer.move(find('.mark'));
      expect(grow()).toBeGreaterThan(dragged);
      expect(Math.round(grow())).toBe(value());
      await pointer.up();
    });

    it('hidden, and shown again', async () => {
      await show(wrap(<Splitter>{(panel) => <Panel {...panel} />}</Splitter>));
      find('[aria-label="a"]').focus();
      await press('ArrowRight', 5);
      swap(null);
      await settle();
      await press('ArrowRight', 5);
      swap('div');
      await settle();
      expect(grow()).toBe(60);
      await press('ArrowRight', 10);
      expect([grow(), value()]).toEqual([70, 70]);
    });

    it('from a Suspense fallback to what it waited for', async () => {
      let isLoaded = false;
      let load!: () => void;
      const loading = new Promise<void>((resolve) => {
        load = () => {
          isLoaded = true;
          resolve();
        };
      });
      function Late(props: object) {
        if (!isLoaded) throw loading;
        return <section {...props} />;
      }
      await show(
        wrap(
          <Splitter>
            {(panel) => (
              <Suspense fallback={<div {...panel} />}>
                <Late {...panel} />
              </Suspense>
            )}
          </Splitter>,
        ),
      );
      find('[aria-label="a"]').focus();
      await press('ArrowRight', 10);
      load();
      await expect.poll(() => findPanel('a')?.tagName).toBe('SECTION');
      await settle();
      expect(grow()).toBe(60);
      await press('ArrowRight', 10);
      expect([grow(), value()]).toEqual([70, 70]);
    });

    it("keeps the consumer's own style", async () => {
      await show(
        wrap(
          <Splitter>
            {(panel) => (
              <Panel
                {...panel}
                {...{
                  style: {
                    ...(panel as { style?: CSSProperties }).style,
                    minWidth: 70,
                  },
                }}
              />
            )}
          </Splitter>,
        ),
      );
      find('[aria-label="a"]').focus();
      await press('ArrowRight', 10);
      swap('section');
      await settle();
      expect(findPanel('a').style.minWidth).toBe('70px');
      expect(grow()).toBe(60);
    });
  },
);

// Without StrictMode, whose second attach hides all of this.
describe('a child that renders older props than its owner', () => {
  const panels = (keys: readonly string[]) => keys.map((key) => ({ key }));
  let swap: Record<string, () => void> = {};
  /** Keeps the props it first had, as a `memo` with its own comparator. */
  const Kept = memo(
    function Kept({ name, props }: { name: string; props: object }) {
      const [Tag, setTag] = useState<'div' | 'section'>('div');
      swap[name] = () => flushSync(() => setTag('section'));
      return <Tag {...props} />;
    },
    (before, after) => before.name === after.name,
  );
  const grow = (key: string) =>
    Number(getComputedStyle(findPanel(key)).flexGrow);
  const value = (key: string) =>
    Number(find(`[aria-label="${key}"]`).getAttribute('aria-valuenow'));
  beforeEach(() => {
    swap = {};
  });

  function Two({ children }: { turn?: number; children?: ReactNode }) {
    const ui = useSplitter({ panels: panels(['a', 'b']) });
    return (
      <div {...ui.parts.root}>
        <Kept name="a" props={ui.getItemProps('panel', 'a')} />
        <div {...ui.getItemProps('handle', 'a')} aria-label="a" />
        <div {...ui.getItemProps('panel', 'b')} />
        {children}
      </div>
    );
  }

  it('its new element follows the handle', async () => {
    await show(<Two />);
    find('[aria-label="a"]').focus();
    await press('ArrowRight', 5);
    // The owner renders with newer props, which the child leaves out.
    await show(<Two turn={1} />);
    await press('ArrowRight', 5);
    swap['a']!();
    await settle();
    expect(findPanel('a').tagName).toBe('SECTION');
    expect(grow('a')).toBe(60);
    await press('ArrowRight', 5);
    expect([grow('a'), value('a')]).toEqual([65, 65]);
  });

  it("while a transition of the owner's waits", async () => {
    const never = new Promise(() => undefined);
    function Waiting(): null {
      throw never;
    }
    let start!: () => void;
    function App() {
      const [isWaiting, setWaiting] = useState(false);
      start = () => startTransition(() => setWaiting(true));
      return (
        <Suspense fallback="Loading">
          <Two turn={Number(isWaiting)}>{isWaiting && <Waiting />}</Two>
        </Suspense>
      );
    }
    await show(<App />);
    find('[aria-label="a"]').focus();
    await press('ArrowRight', 10);
    start();
    await settle();
    swap['a']!();
    await settle();
    expect(findPanel('a').tagName).toBe('SECTION');
    expect(grow('a')).toBe(60);
    await press('ArrowRight', 5);
    expect([grow('a'), value('a')]).toEqual([65, 65]);
  });

  it('its element then goes to another panel, under index keys', async () => {
    function Four({ keys }: { keys: readonly string[] }) {
      const ui = useSplitter({ panels: panels(keys) });
      return (
        <div {...ui.parts.root}>
          {keys.map((key, index) => (
            <Fragment key={index}>
              <Own props={ui.getItemProps('panel', key)} index={index} />
              {index < keys.length - 1 && (
                <div {...ui.getItemProps('handle', key)} aria-label={key} />
              )}
            </Fragment>
          ))}
        </div>
      );
    }
    function Own({ props, index }: { props: object; index: number }) {
      const [Tag, setTag] = useState<'div' | 'section'>('div');
      swap[index] = () => flushSync(() => setTag('section'));
      return <Tag {...props} />;
    }
    await show(<Four keys={['a', 'b', 'c', 'd']} />);
    find('[aria-label="b"]').focus();
    await press('ArrowRight', 5);
    swap[1]!();
    await settle();
    expect(grow('b')).toBe(30);
    await show(<Four keys={['a', 'c', 'b', 'd']} />);
    expect(['a', 'b', 'c', 'd'].map(grow)).toEqual([25, 30, 20, 25]);
    find('[aria-label="c"]').focus();
    await press('ArrowRight', 1);
    expect(['a', 'b', 'c', 'd'].map(grow)).toEqual([25, 29, 21, 25]);
  });
});
