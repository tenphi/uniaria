/**
 * The consumer's inline styles over a part's constant ones
 * (`PartProps.baseStyle`; #589, #601): through later renders, renders React
 * throws away, and on other elements.
 */

import { defineBehavior, prop } from '@uniaria/core';
import { createBaseStyle } from '@uniaria/core/dom';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import {
  Activity,
  Fragment,
  StrictMode,
  Suspense,
  startTransition,
  useState,
} from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useOneTimeCodeField } from './one-time-code-field';
import { useSplitter } from './splitter';
import { useBehavior } from './use-behavior';

let root: Root | undefined;
let container: HTMLElement;
const errors = vi.spyOn(console, 'error');

beforeEach(() => {
  errors.mockClear();
  container = document.createElement('div');
  container.style.width = '600px';
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  container.remove();
});

const render = async (node: ReactNode) => {
  flushSync(() => root!.render(node));
  // The rows' refs reach the binder in a microtask.
  await Promise.resolve();
};
const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector)!;
const findPanel = (key: string) => find(`[id$="-panel-${key}"]`);

const BASE = createBaseStyle({
  padding: 'var(--box-size)',
  'border-bottom': '2px solid red',
  'flex-grow': '1',
});

const box = defineBehavior({
  name: 'box',
  parts: ['root'],
  itemParts: ['row'],
  props: { size: prop('10px'), hasBase: prop(true) },
  setup(ctx) {
    ctx.watch(
      () => [ctx.props.size(), ctx.props.hasBase()].join(),
      () => ctx.invalidateItems(),
    );
    return {
      styles: () => ({
        style: { '--box-size': ctx.props.size() },
        baseStyle: ctx.props.hasBase() ? BASE : undefined,
      }),
    };
  },
  expose: () => ({}),
  connect: ({ api }) => ({ root: { attrs: {}, ...api.styles() } }),
  connectItem: ({ api }) => ({ attrs: {}, ...api.styles() }),
});

interface BoxProps {
  readonly own: CSSProperties;
  readonly size?: string;
  readonly hasBase?: boolean;
  readonly turn?: number;
}

function Box({ own, turn: _turn, ...props }: BoxProps) {
  const ui = useBehavior(box, props);
  const row = ui.getItemProps('row', 'a');
  return (
    <>
      <div
        {...ui.parts.root}
        style={{ ...(ui.parts.root.style as CSSProperties), ...own }}
      />
      <p {...row} style={{ ...(row.style as CSSProperties), ...own }} />
    </>
  );
}

/** What React doesn't commit: the transition that renders it waits. */
const never = new Promise(() => undefined);
function Waiting(): null {
  throw never;
}

function Split({
  own,
  keys = ['a', 'b'],
  layout,
}: {
  readonly own: CSSProperties;
  readonly keys?: readonly string[];
  readonly layout?: Readonly<Record<string, number>>;
  readonly turn?: number;
}) {
  const split = useSplitter({
    panels: keys.map((key) => ({ key })),
    ...(layout ? { layout } : {}),
  });
  return (
    <div {...split.parts.root}>
      {keys.map((key, index) => {
        const panel = split.getItemProps('panel', key);
        return (
          <Fragment key={key}>
            <div
              {...panel}
              style={{
                ...(panel.style as CSSProperties),
                ...(key === 'b' ? {} : own),
              }}
            />
            {index < keys.length - 1 && (
              <div {...split.getItemProps('handle', key)} aria-label={key} />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/**
 * A splitter whose hook stays while its parts come and go. `pins` names the
 * panels with a `flex` of their own.
 */
function Parts({
  keys = ['a', 'b'],
  pins = [],
  pinAt,
  keyOf = (key) => key,
  size,
  show = (parts) => parts,
}: {
  readonly keys?: readonly string[];
  readonly pins?: readonly string[];
  /** A place whose panel has one, whichever panel it is. */
  readonly pinAt?: number;
  /** The React key: another one is another element. */
  readonly keyOf?: (key: string, index: number) => string | number;
  /** The first panel's `defaultSize`. */
  readonly size?: '200px';
  /** What the parts sit in, below the hook. */
  readonly show?: (parts: ReactNode) => ReactNode;
  readonly turn?: number;
}) {
  const split = useSplitter({
    panels: keys.map((key) =>
      key === 'a' && size ? { key, defaultSize: size } : { key },
    ),
  });
  return show(
    <div {...split.parts.root}>
      {keys.map((key, index) => {
        const panel = split.getItemProps('panel', key);
        return (
          <Fragment key={keyOf(key, index)}>
            <div
              {...panel}
              style={{
                ...(panel.style as CSSProperties),
                ...(pins.includes(key) || index === pinAt
                  ? { flex: '0 0 120px' }
                  : {}),
              }}
            />
            {index < keys.length - 1 && (
              <div {...split.getItemProps('handle', key)} aria-label={key} />
            )}
          </Fragment>
        );
      })}
    </div>,
  );
}

/** The pinned panel holds its size, and the other one takes the rest. */
function expectPinned(name: string) {
  const { style, offsetWidth } = findPanel('a');
  expect([style.flex, offsetWidth], name).toEqual(['0 0 120px', 120]);
  expect(findPanel('b').offsetWidth, name).toBe(480);
  expect(find('[data-uni="splitter"]').style.display, name).toBe('flex');
}

const MODES = [
  ['', (node: ReactNode) => node],
  [' in StrictMode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
] as const;

describe.each(MODES)("the consumer's inline style%s", (_mode, wrap) => {
  it("stays over Splitter's flex through later renders", async () => {
    const own = { flex: '0 0 120px' };
    for (let turn = 0; turn < 4; turn++) {
      await render(wrap(<Split own={{ ...own }} turn={turn} />));
      const panel = findPanel('a');
      expect(panel.style.flex, `turn ${turn}`).toBe('0 0 120px');
      expect(panel.offsetWidth, `turn ${turn}`).toBe(120);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it("stays over Splitter's flex on a panel added later, and as sizes change", async () => {
    const own = { flex: '0 0 120px' };
    const show = (props: Partial<Parameters<typeof Split>[0]>) =>
      render(wrap(<Split own={{ ...own }} {...props} />));
    const keys = ['a', 'b', 'c'];
    await show({});
    for (let turn = 0; turn < 3; turn++) await show({ keys, turn });
    for (const size of [30, 40]) {
      await show({
        keys,
        layout: { a: size, b: 50 - size / 2, c: 50 - size / 2 },
      });
      for (const key of ['a', 'c']) {
        const { style } = findPanel(key);
        expect(style.flex, `${key} at ${size}`).toBe('0 0 120px');
      }
      expect(getComputedStyle(findPanel('b')).flexGrow).toBe(
        String(50 - size / 2),
      );
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it("stays over Splitter's flex through a render React throws away", async () => {
    let rerender!: (turn: number) => void;
    let suspend!: () => void;
    function App() {
      const [turn, setTurn] = useState(0);
      const [isWaiting, setWaiting] = useState(false);
      rerender = (next) => flushSync(() => setTurn(next));
      suspend = () => startTransition(() => setWaiting(true));
      return (
        <Suspense fallback="Loading">
          <Split
            own={{ flex: '0 0 120px' }}
            layout={isWaiting ? { a: 20, b: 80 } : { a: 40, b: 60 }}
            turn={turn}
          />
          {isWaiting && <Waiting />}
        </Suspense>
      );
    }
    await render(wrap(<App />));
    suspend();
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (let turn = 1; turn < 4; turn++) {
      rerender(turn);
      expect(getComputedStyle(findPanel('a')).flex, `turn ${turn}`).toBe(
        '0 0 120px',
      );
      expect(getComputedStyle(findPanel('b')).flexGrow, `turn ${turn}`).toBe(
        '60',
      );
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['a side over a shorthand', { paddingLeft: '3px' }],
    ['a longhand over a border', { borderBottomWidth: '5px' }],
  ] as const)('stays through later renders: %s', async (_name, own) => {
    const seen: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      await render(wrap(<Box own={{ ...own }} turn={turn} />));
      for (const selector of ['[data-uni="box"]', 'p']) {
        seen.push(find(selector).style.cssText);
      }
    }
    expect(new Set(seen).size, seen.join('\n')).toBe(1);
    const [[name, value]] = Object.entries(own) as [
      [keyof CSSStyleDeclaration, string],
    ];
    expect(find('p').style[name]).toBe(value);
    expect(errors).not.toHaveBeenCalled();
  });

  it('a part that has no base any more, and has one again', async () => {
    const paddings = () =>
      ['[data-uni="box"]', 'p'].map(
        (each) => getComputedStyle(find(each)).padding,
      );
    for (let round = 0; round < 2; round++) {
      await render(wrap(<Box own={{}} size="4px" />));
      expect(paddings()).toEqual(['4px', '4px']);
      await render(wrap(<Box own={{}} hasBase={false} />));
      expect(paddings()).toEqual(['0px', '0px']);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it('stays with var() in it', async () => {
    const own = {
      paddingLeft: 'var(--mine)',
      '--mine': '3px',
    } as CSSProperties;
    for (let turn = 0; turn < 3; turn++) {
      await render(wrap(<Box own={{ ...own }} turn={turn} />));
      for (const selector of ['[data-uni="box"]', 'p']) {
        const style = getComputedStyle(find(selector));
        expect(style.padding, `turn ${turn}`).toBe('10px 10px 10px 3px');
      }
    }
  });

  it('stays through a render React throws away', async () => {
    let rerender!: (turn: number) => void;
    let suspend!: () => void;
    function App() {
      const [turn, setTurn] = useState(0);
      const [isWaiting, setWaiting] = useState(false);
      rerender = (next) => flushSync(() => setTurn(next));
      suspend = () => startTransition(() => setWaiting(true));
      return (
        <Suspense fallback="Loading">
          <Box
            own={{ flex: '0 0 120px' }}
            size={isWaiting ? '20px' : '10px'}
            turn={turn}
          />
          {isWaiting && <Waiting />}
        </Suspense>
      );
    }
    await render(wrap(<App />));
    rerender(1);
    suspend();
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (let turn = 2; turn < 5; turn++) {
      rerender(turn);
      for (const selector of ['[data-uni="box"]', 'p']) {
        const { flex, padding } = getComputedStyle(find(selector));
        expect([flex, padding], `turn ${turn}`).toEqual(['0 0 120px', '10px']);
      }
    }
    expect(errors).not.toHaveBeenCalled();
  });

  const show = (props: Parameters<typeof Parts>[0]) =>
    render(wrap(<Parts {...props} />));

  it('goes with its element: a new one without it follows the layout', async () => {
    const expectLayout = (name: string, grow: number) => {
      const panel = findPanel('a');
      expect([getComputedStyle(panel).flex, panel.offsetWidth], name).toEqual([
        `${grow} 1 0px`,
        grow * 6,
      ]);
    };
    const pinned = { pins: ['a'], keyOf: (key: string) => `${key}-pinned` };
    await show(pinned);
    await show({ ...pinned, turn: 1 });
    expectPinned('before');
    await show({});
    expectLayout('at the switch', 50);
    await show({ turn: 1 });
    expectLayout('a render later', 50);
    find('[aria-label="a"]').focus();
    await keyboard.press('ArrowRight');
    await keyboard.press('ArrowRight');
    expectLayout('after the keys', 52);
    await show({ turn: 2 });
    expectLayout('a render after the keys', 52);
    expect(errors).not.toHaveBeenCalled();
  });

  it('comes with a new element, and stays as the layout changes (#601)', async () => {
    const pinned = { pins: ['a'], keyOf: (key: string) => `${key}-pinned` };
    await show({});
    await show({ turn: 1 });
    // Two ways and back, so each element has one before it.
    for (let round = 0; round < 2; round++) {
      await show(pinned);
      expectPinned(`${round}: at the switch`);
      await show({ ...pinned, turn: 1 });
      expectPinned(`${round}: a render later`);
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      expectPinned(`${round}: after a key`);
      expect(getComputedStyle(findPanel('b')).flexGrow).toBe(
        String(49 - round),
      );
      await show({ ...pinned, turn: 2 });
      expectPinned(`${round}: a render after the key`);
      await show({});
      expect(getComputedStyle(findPanel('a')).flex).toBe(`${51 + round} 1 0px`);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it('stays at its place under index keys, as the panels change order', async () => {
    const placed = {
      pinAt: 0,
      keyOf: (_key: string, index: number) => index,
    };
    await show(placed);
    await show({ ...placed, turn: 1 });
    for (const [index, keys] of [
      ['b', 'a'],
      ['a', 'b'],
    ].entries()) {
      for (let turn = 0; turn < 3; turn++) {
        const name = `order ${index}, turn ${turn}`;
        await show({ ...placed, keys, turn });
        const [first, second] = keys.map(findPanel) as [
          HTMLElement,
          HTMLElement,
        ];
        expect(first.style.flex, name).toBe('0 0 120px');
        expect([first.offsetWidth, second.offsetWidth], name).toEqual([
          120, 480,
        ]);
      }
    }
  });

  it('comes with the parts, hidden before without it', async () => {
    await show({});
    await show({ show: () => <p>Hidden</p> });
    for (let turn = 0; turn < 3; turn++) {
      await show({ pins: ['a'], turn });
      expectPinned(`turn ${turn}`);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it('stays as its panel takes another element: index keys, another order', async () => {
    const pinned = {
      pins: ['a'],
      keyOf: (_key: string, index: number) => index,
    };
    await show(pinned);
    await show({ ...pinned, turn: 1 });
    for (let turn = 2; turn < 5; turn++) {
      await show({ ...pinned, keys: ['b', 'a'], turn });
      expectPinned(`turn ${turn}`);
    }
  });

  it('leaves the layout to the handle, with parts that come after the hook', async () => {
    const loading = {
      size: '200px',
      show: () => <p>Loading</p>,
    } as const;
    await show(loading);
    await show({ ...loading, turn: 1 });
    await show({ size: '200px' });
    expect(findPanel('a').offsetWidth).toBe(200);
    expect(find('[data-uni="splitter"]').style.display).toBe('flex');
    find('[aria-label="a"]').focus();
    await keyboard.press('ArrowRight');
    await show({ size: '200px', turn: 1 });
    expect(findPanel('a').offsetWidth).toBeGreaterThan(200);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    [
      'an Activity',
      (isShown: boolean) => (parts: ReactNode) => (
        <Activity mode={isShown ? 'visible' : 'hidden'}>{parts}</Activity>
      ),
    ],
    [
      'a Suspense',
      (isShown: boolean) => (parts: ReactNode) => (
        <Suspense fallback="Loading">
          {parts}
          {!isShown && <Waiting />}
        </Suspense>
      ),
    ],
  ] as const)('stays through %s below the hook', async (_name, within) => {
    const pins = ['a'];
    await show({ pins, show: within(true) });
    for (let turn = 0; turn < 2; turn++) {
      await show({ pins, show: within(false) });
      await show({ pins, show: within(false), turn });
      await show({ pins, show: within(true) });
      expectPinned(`shown again ${turn}`);
      await show({ pins, show: within(true), turn });
      expectPinned(`a render later ${turn}`);
    }
  });

  it("stays on the root: a shorthand over the layout's direction", async () => {
    function Root({ turn, own }: { turn: number; own?: CSSProperties }) {
      const { parts } = useSplitter({ panels: [{ key: 'a' }] });
      return (
        <div
          key={String(own !== undefined)}
          {...parts.root}
          title={String(turn)}
          style={{ ...(parts.root.style as CSSProperties), ...own }}
        />
      );
    }
    for (let turn = 0; turn < 3; turn++) {
      await render(
        wrap(<Root turn={turn} own={{ flexFlow: 'column wrap' }} />),
      );
      const { flexFlow, display } = find('[data-uni="splitter"]').style;
      expect([flexFlow, display], `turn ${turn}`).toEqual([
        'column wrap',
        'flex',
      ]);
    }
    // Another element without it has the layout's.
    for (let turn = 0; turn < 3; turn++) {
      await render(wrap(<Root turn={turn} />));
      const { flexDirection, display } = getComputedStyle(
        find('[data-uni="splitter"]'),
      );
      expect([flexDirection, display], `turn ${turn}`).toEqual(['row', 'flex']);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['0 0 120px', 120],
    ['none', 90],
  ] as const)(
    'flex: %s on a panel with a size in pixels',
    async (flex, size) => {
      function Fixed({ turn }: { readonly turn: number }) {
        const split = useSplitter({
          panels: [{ key: 'a', defaultSize: '200px' }, { key: 'b' }],
        });
        const panel = split.getItemProps('panel', 'a');
        return (
          <div {...split.parts.root} title={String(turn)}>
            <div {...panel} style={{ ...(panel.style as CSSProperties), flex }}>
              <div style={{ width: 90 }} />
            </div>
            <div {...split.getItemProps('handle', 'a')} aria-label="a" />
            <div {...split.getItemProps('panel', 'b')} />
          </div>
        );
      }
      for (let turn = 0; turn < 3; turn++) {
        await render(wrap(<Fixed turn={turn} />));
        expect(findPanel('a').offsetWidth, `turn ${turn}`).toBe(size);
      }
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      expect(findPanel('a').offsetWidth, 'after a key').toBe(size);
    },
  );

  it('stays over a collapsed panel', async () => {
    function Collapsed({ turn }: { readonly turn: number }) {
      const split = useSplitter({
        panels: [{ key: 'a', isCollapsible: true, minSize: 20 }, { key: 'b' }],
        defaultLayout: { a: 0, b: 100 },
      });
      const panel = split.getItemProps('panel', 'a');
      return (
        <div {...split.parts.root} title={String(turn)}>
          <div
            {...panel}
            style={{ ...(panel.style as CSSProperties), flex: '0 0 120px' }}
          />
          <div {...split.getItemProps('handle', 'a')} aria-label="a" />
          <div {...split.getItemProps('panel', 'b')} />
        </div>
      );
    }
    for (let turn = 0; turn < 3; turn++) {
      await render(wrap(<Collapsed turn={turn} />));
      expect(findPanel('a').offsetWidth, `turn ${turn}`).toBe(120);
    }
  });

  it('stays on an element that a child swaps and pins, as its owner renders', async () => {
    let swap!: () => void;
    function Child(props: { style?: CSSProperties }) {
      const [isPinned, setPinned] = useState(false);
      swap = () => flushSync(() => setPinned(true));
      return isPinned ? (
        <section {...props} style={{ ...props.style, flex: '0 0 120px' }} />
      ) : (
        <div {...props} />
      );
    }
    function Owner({ turn }: { readonly turn: number }) {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return (
        <div {...split.parts.root} title={String(turn)}>
          <Child {...(split.getItemProps('panel', 'a') as object)} />
          <div {...split.getItemProps('handle', 'a')} aria-label="a" />
          <div {...split.getItemProps('panel', 'b')} />
        </div>
      );
    }
    await render(wrap(<Owner turn={0} />));
    find('[aria-label="a"]').focus();
    await keyboard.press('ArrowRight');
    swap();
    for (let turn = 1; turn < 4; turn++) {
      expect(findPanel('a').offsetWidth, `turn ${turn}`).toBe(120);
      await render(wrap(<Owner turn={turn} />));
      await keyboard.press('ArrowRight');
    }
    expect(findPanel('a').offsetWidth).toBe(120);
  });

  it('a `flexBasis` alone leaves a collapsed panel to its handle', async () => {
    function Collapsed() {
      const split = useSplitter({
        panels: [{ key: 'a', isCollapsible: true, minSize: 20 }, { key: 'b' }],
        defaultLayout: { a: 0, b: 100 },
      });
      const panel = split.getItemProps('panel', 'a');
      return (
        <div {...split.parts.root}>
          <div
            {...panel}
            style={{ ...(panel.style as CSSProperties), flexBasis: '90px' }}
          />
          <div {...split.getItemProps('handle', 'a')} aria-label="a" />
          <div {...split.getItemProps('panel', 'b')} />
        </div>
      );
    }
    await render(wrap(<Collapsed />));
    find('[aria-label="a"]').focus();
    await keyboard.press('Enter');
    expect(getComputedStyle(findPanel('a')).flex).toBe('20 1 90px');
  });

  it('a pin taken away gives the layout back, on a panel with a size in pixels', async () => {
    function Pixels({ flex }: { readonly flex?: string }) {
      const split = useSplitter({
        panels: [{ key: 'a', defaultSize: '200px' }, { key: 'b' }],
      });
      const panel = split.getItemProps('panel', 'a');
      return (
        <div {...split.parts.root}>
          <div
            {...panel}
            style={{
              ...(panel.style as CSSProperties),
              ...(flex ? { flex } : {}),
            }}
          />
          <div {...split.getItemProps('handle', 'a')} aria-label="a" />
          <div {...split.getItemProps('panel', 'b')} />
        </div>
      );
    }
    for (let round = 0; round < 2; round++) {
      await render(wrap(<Pixels flex="0 0 120px" />));
      expect(findPanel('a').offsetWidth).toBe(120);
      await render(wrap(<Pixels />));
      expect(findPanel('a').offsetWidth).toBe(200);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  describe('a part of `flex` (#589)', () => {
    const flexes = (own: CSSProperties, key: string, size?: string) => {
      function One({ turn }: { readonly turn: number }) {
        const split = useSplitter({
          panels: [
            size ? { key: 'a', defaultSize: size as '200px' } : { key: 'a' },
            { key: 'b' },
          ],
        });
        const panel = split.getItemProps('panel', 'a');
        return (
          <div {...split.parts.root} title={String(turn)}>
            <div
              {...panel}
              key={key}
              style={{ ...(panel.style as CSSProperties), ...own }}
            />
            <div {...split.getItemProps('handle', 'a')} aria-label="a" />
            <div {...split.getItemProps('panel', 'b')} />
          </div>
        );
      }
      return One;
    };
    const flexOf = async (
      own: CSSProperties,
      { key = 'one', size }: { key?: string; size?: string } = {},
    ) => {
      const One = flexes(own, key, size);
      const seen: string[] = [];
      for (let turn = 0; turn < 2; turn++) {
        await render(wrap(<One turn={turn} />));
        seen.push(getComputedStyle(findPanel('a')).flex);
      }
      expect(seen[1]).toBe(seen[0]);
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      return [seen[0], getComputedStyle(findPanel('a')).flex];
    };

    it.each([
      [{ flexShrink: 0 }, '50 0 0px', '51 0 0px'],
      [{ flexBasis: '90px' }, '50 1 90px', '51 1 90px'],
      [{ flexGrow: 5 }, '5 1 0px', '5 1 0px'],
      [{ flex: '1 1 0px' }, '1 1 0px', '1 1 0px'],
    ] as const)('%o, and a key on the handle', async (own, first, moved) => {
      expect(await flexOf(own)).toEqual([first, moved]);
      expect(errors).not.toHaveBeenCalled();
    });

    it('a growth of theirs takes the panel out, whatever its size', async () => {
      expect(await flexOf({ flex: 'none' }, { size: '50%' })).toEqual([
        '0 0 auto',
        '0 0 auto',
      ]);
    });
  });

  it.each([
    { flexGrow: 5 },
    { flexShrink: 0 },
    { flexBasis: '90px' },
    { flexGrow: 5, flexBasis: '90px' },
    { flex: '0 0 120px' },
  ])('%o taken away gives the layout back at once', async (own) => {
    for (const size of [50, 51]) {
      await render(wrap(<Split own={own} />));
      await render(wrap(<Split own={{}} />));
      expect(getComputedStyle(findPanel('a')).flex).toBe(`${size} 1 0px`);
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      expect(getComputedStyle(findPanel('a')).flex).toBe(`${size + 1} 1 0px`);
      expect(findPanel('a').offsetWidth).toBe((size + 1) * 6);
    }
    // React's own warning, for a part of a shorthand that comes and goes.
    for (const [message] of errors.mock.calls) {
      expect(message).toContain('a style property during rerender');
    }
  });

  it('a `flexBasis` in place of the whole style stays through an Activity', async () => {
    function Alone({ isShown }: { readonly isShown: boolean }) {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return (
        <Activity mode={isShown ? 'visible' : 'hidden'}>
          <div {...split.parts.root}>
            <div
              {...split.getItemProps('panel', 'a')}
              style={{ flexBasis: '90px' }}
            />
            <div {...split.getItemProps('handle', 'a')} aria-label="a" />
            <div {...split.getItemProps('panel', 'b')} />
          </div>
        </Activity>
      );
    }
    for (const isShown of [true, false, true, false, true]) {
      await render(wrap(<Alone isShown={isShown} />));
      expect(findPanel('a').style.flexBasis).toBe('90px');
      if (!isShown) continue;
      expect(getComputedStyle(findPanel('a')).flex).toBe('50 1 90px');
    }
  });

  it('a `flex` that equals ours in part may change later (#589)', async () => {
    for (const [flex, turns] of [
      ['1 1 0px', 2],
      ['0 0 120px', 3],
    ] as const) {
      for (let turn = 0; turn < turns; turn++) {
        await render(wrap(<Split own={{ flex }} turn={turn} />));
        expect(findPanel('a').style.flex, `${flex}, turn ${turn}`).toBe(flex);
      }
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      expect(findPanel('a').style.flex, `${flex}, after a key`).toBe(flex);
    }
    expect(findPanel('a').offsetWidth).toBe(120);
  });

  it('a panel holds a fixed size by its own size props', async () => {
    function Fixed({ width }: { readonly width: number }) {
      const size = '120px';
      const split = useSplitter({
        panels: [
          { key: 'a', defaultSize: size, minSize: size, maxSize: size },
          { key: 'b' },
        ],
      });
      return (
        <div
          {...split.parts.root}
          style={{ ...(split.parts.root.style as CSSProperties), width }}
        >
          <div {...split.getItemProps('panel', 'a')} />
          <div {...split.getItemProps('handle', 'a')} aria-label="a" />
          <div {...split.getItemProps('panel', 'b')} />
        </div>
      );
    }
    for (const width of [600, 900, 300]) {
      await render(wrap(<Fixed width={width} />));
      await expect.poll(() => findPanel('a').offsetWidth).toBe(120);
      find('[aria-label="a"]').focus();
      await keyboard.press('ArrowRight');
      expect(findPanel('a').offsetWidth, String(width)).toBe(120);
    }
  });

  it.each([
    [{ paddingLeft: '3px' }, 'padding', '0px 0px 0px 3px'],
    [{ borderBottom: '2px solid red' }, 'borderWidth', '0px 0px 2px'],
    [{ left: '5px' }, 'inset', '0px 0px 0px 5px'],
  ] as const)('one side of a shorthand: %o', async (own, name, expected) => {
    function Code({ turn }: { readonly turn: number }) {
      const { parts } = useOneTimeCodeField({ length: 4 });
      return (
        <div {...parts.root} title={String(turn)}>
          <div {...parts.wrapper}>
            <input
              {...parts.input}
              aria-label="Code"
              style={{ ...(parts.input.style as CSSProperties), ...own }}
            />
          </div>
        </div>
      );
    }
    for (let turn = 0; turn < 3; turn++) {
      await render(wrap(<Code turn={turn} />));
      expect(getComputedStyle(find('input'))[name], `turn ${turn}`).toBe(
        expected,
      );
    }
    expect(errors).not.toHaveBeenCalled();
  });
});
