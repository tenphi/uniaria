/**
 * The consumer's inline styles over a part's, through later renders (#589).
 * UniAria yields a property the consumer set. Left out of the rendered
 * style, React would clear it, and a shorthand with it: `flex` over
 * `flex-grow`, or `padding` under `padding-left`. So it goes on rendering,
 * from the part's `yieldedStyle`.
 */

import { bindable, defineBehavior, prop } from '@uniaria/core';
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

/**
 * Yields as the definitions do: once its element is there, the names in
 * `yields` move to `yieldedStyle`, as if it had found the consumer's on the
 * element. It takes `drops` away, and `width` while `isPlain`, by leaving
 * them out.
 */
const box = defineBehavior({
  name: 'box',
  parts: ['root', 'extra'],
  itemParts: ['row'],
  props: {
    yields: prop<readonly string[]>([], { attribute: false }),
    drops: prop<readonly string[]>([], { attribute: false }),
    size: prop('10px'),
    isPlain: prop(false),
    count: bindable(0),
  },
  setup(ctx) {
    const isRead = ctx.state(false);
    ctx.effect(() => isRead.set(true));
    /** The styles it yields, or those it doesn't. */
    const pick = (isYielded: boolean) => {
      const all: Record<string, string> = {
        padding: ctx.props.size(),
        'border-bottom': '2px solid red',
        'flex-grow': '1',
        ...(ctx.props.isPlain() ? {} : { '--size': ctx.props.size() }),
      };
      return Object.fromEntries(
        Object.entries(all).filter(
          ([name]) =>
            !ctx.props.drops().includes(name) &&
            (isRead.get() && ctx.props.yields().includes(name)) === isYielded,
        ),
      );
    };
    return {
      styles: () => {
        const style = pick(false);
        const yieldedStyle = pick(true);
        // A part whose styles are all yielded may return no `style`.
        return Object.keys(style).length > 0
          ? { style, yieldedStyle }
          : { yieldedStyle };
      },
    };
  },
  expose: ({ props }) => ({ count: props.count.get() }),
  connect: ({ api, props }) => ({
    root: { attrs: {}, ...api.styles() },
    extra: { attrs: {}, style: props.isPlain() ? undefined : { width: '7px' } },
  }),
  connectItem: ({ api }) => ({ attrs: {}, ...api.styles() }),
});

interface BoxProps {
  readonly own: CSSProperties;
  readonly yields: readonly string[];
  readonly drops?: readonly string[];
  readonly size?: string;
  readonly isPlain?: boolean;
  readonly hasRoot?: boolean;
  readonly turn?: number;
}

function Box({ own, hasRoot = true, turn: _turn, ...props }: BoxProps) {
  const ui = useBehavior(box, props);
  const row = ui.getItemProps('row', 'a');
  return (
    <>
      {hasRoot && (
        <div
          {...ui.parts.root}
          style={{ ...(ui.parts.root.style as CSSProperties), ...own }}
        />
      )}
      <div {...ui.parts.extra} />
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
      expect(findPanel('b').style.flexGrow).toBe(String(50 - size / 2));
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
      expect(findPanel('a').style.flex, `turn ${turn}`).toBe('0 0 120px');
      expect(findPanel('b').style.flexGrow, `turn ${turn}`).toBe('60');
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['a side over a shorthand', { paddingLeft: '3px' }, ['padding']],
    [
      'a longhand over a border',
      { borderBottomWidth: '5px' },
      ['border-bottom'],
    ],
  ] as const)('stays through later renders: %s', async (_name, own, yields) => {
    const seen: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      await render(wrap(<Box own={{ ...own }} yields={yields} turn={turn} />));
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

  it('stays when UniAria yields every property, and returns no style', async () => {
    const yields = ['padding', 'border-bottom', 'flex-grow', '--size'];
    for (let turn = 0; turn < 4; turn++) {
      await render(
        wrap(<Box own={{ flex: '0 0 120px' }} yields={yields} turn={turn} />),
      );
      for (const selector of ['[data-uni="box"]', 'p']) {
        const { flex, padding } = find(selector).style;
        expect([flex, padding], `turn ${turn}`).toEqual(['0 0 120px', '10px']);
      }
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it("a style the definition takes away goes, and doesn't come back on a new element", async () => {
    const props = { own: {}, yields: [] };
    await render(wrap(<Box {...props} size="4px" />));
    expect(find('[data-uni="box"]').style.padding).toBe('4px');
    expect(find('[data-element="Extra"]').style.width).toBe('7px');
    for (let turn = 0; turn < 3; turn++) {
      await render(
        wrap(<Box {...props} drops={['padding']} isPlain turn={turn} />),
      );
      expect(find('[data-uni="box"]').style.padding).toBe('');
      expect(find('p').style.padding).toBe('');
      expect(find('[data-element="Extra"]').style.width).toBe('');
    }
    await render(wrap(<Box {...props} drops={['padding']} hasRoot={false} />));
    await render(wrap(<Box {...props} drops={['padding']} />));
    expect(find('[data-uni="box"]').style.padding).toBe('');
    await render(wrap(<Box {...props} size="6px" />));
    expect(find('[data-uni="box"]').style.padding).toBe('6px');
    expect(errors).not.toHaveBeenCalled();
  });

  it('stays with var() in it', async () => {
    const own = {
      paddingLeft: 'var(--mine)',
      '--mine': '3px',
    } as CSSProperties;
    for (let turn = 0; turn < 3; turn++) {
      await render(
        wrap(<Box own={{ ...own }} yields={['padding']} turn={turn} />),
      );
      for (const selector of ['[data-uni="box"]', 'p']) {
        const style = getComputedStyle(find(selector));
        expect(style.padding, `turn ${turn}`).toBe('10px 10px 10px 3px');
      }
    }
  });

  it.each([
    ['its own property', { padding: '3px' }],
    ['a shorthand over it', { flex: '0 0 120px' }],
  ] as const)(
    "leaves nothing of UniAria's behind, once both took theirs away: %s",
    async (_name, own) => {
      const name = Object.keys(own)[0] as 'padding' | 'flex';
      const props = { yields: ['padding', 'flex-grow'] };
      const drops = ['padding', 'flex-grow'];
      const styles = () =>
        ['[data-uni="box"]', 'p'].map((each) => find(each).style[name]);
      await render(wrap(<Box {...props} own={{ ...own }} />));
      await render(wrap(<Box own={{ ...own }} yields={[]} drops={drops} />));
      for (let turn = 0; turn < 3; turn++) {
        await render(
          wrap(<Box own={{}} yields={[]} drops={drops} turn={turn} />),
        );
        expect(styles(), `turn ${turn}`).toEqual(['', '']);
      }
    },
  );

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
            yields={['flex-grow']}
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
        const { flex, padding } = find(selector).style;
        expect([flex, padding], `turn ${turn}`).toEqual(['0 0 120px', '10px']);
      }
    }
    expect(errors).not.toHaveBeenCalled();
  });

  const show = (props: Parameters<typeof Parts>[0]) =>
    render(wrap(<Parts {...props} />));

  it('goes with its element: a new one without it follows the layout', async () => {
    const expectLayout = (name: string, grow: number) => {
      const { style, offsetWidth } = findPanel('a');
      expect([style.flex, offsetWidth], name).toEqual([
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
      expect(findPanel('b').style.flexGrow).toBe(String(49 - round));
      await show({ ...pinned, turn: 2 });
      expectPinned(`${round}: a render after the key`);
      await show({});
      expect(findPanel('a').style.flex).toBe(`${51 + round} 1 0px`);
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
      const { flexDirection, display } = find('[data-uni="splitter"]').style;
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
});
