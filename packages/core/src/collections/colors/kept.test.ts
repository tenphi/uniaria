import { describe, expect, it, vi } from 'vitest';

import { createKeptColor } from './kept';
import { colorName } from './name';
import { oklch } from './oklch.fixture';
import { hsb, hsl, rgb } from './spaces';
import { parseColor } from './text';
import type { ColorFormat, ColorSpace } from './types';

type Text = string | null;

interface SetupOptions {
  readonly format?: ColorFormat;
  readonly hasAlpha?: boolean;
  /**
   * What the owner does with a value it hears: `now` takes it at once, `late`
   * waits for `answer()`, `refuse` never does, `cancel` cancels the change.
   */
  readonly owner?: 'now' | 'late' | 'refuse' | 'cancel';
  readonly rewrite?: (text: Text) => Text;
}

function setup(
  value: Text,
  {
    format = 'hex',
    hasAlpha = false,
    owner = 'now',
    rewrite = (text) => text,
  }: SetupOptions = {},
) {
  const asked: Text[] = [];
  const pendings: boolean[] = [];
  const state = { value, format, owner };
  const arrive = (text: Text) => {
    if (text === state.value) return;
    state.value = text;
    kept.arrive(text);
  };
  const line: Text[] = [];
  const kept = createKeptColor({
    format: () => state.format,
    hasAlpha: () => hasAlpha,
    ask(text, hasPending) {
      asked.push(text);
      pendings.push(hasPending);
      if (state.owner === 'cancel') return false;
      line.push(rewrite(text));
      return true;
    },
  });
  kept.arrive(value);
  /** The owner answers what it heard, `count` of them. */
  const answer = (count = line.length) => {
    for (const text of line.splice(0, count)) arrive(text);
  };
  const act = <T>(run: () => T): T => {
    const result = run();
    if (state.owner === 'now') answer();
    return result;
  };
  return {
    kept,
    asked,
    pendings,
    state,
    arrive,
    answer,
    move: (space: ColorSpace, changes: Record<string, number>) =>
      act(() => kept.move(space, changes)),
    set: (text: Text) =>
      act(() => kept.set(text === null ? null : parseColor(text))),
    cancel: (from: ReturnType<typeof kept.start>) =>
      act(() => kept.cancel(from)),
    end: (from: ReturnType<typeof kept.start>) => act(() => kept.end(from)),
    at: (space: ColorSpace) => kept.channels(space).map(Math.round),
  };
}

const PURPLE = '#7a4dbf';

describe('a value given', () => {
  it('is read once, and nothing is asked for', () => {
    const { at, asked, kept } = setup('rgb(122 77 191)');
    expect(at(hsb)).toEqual([264, 60, 75]);
    expect(at(hsl)).toEqual([264, 47, 53]);
    expect(at(rgb)).toEqual([122, 77, 191]);
    expect(kept.color()?.alpha).toBe(1);
    expect(asked).toEqual([]);
  });

  it('is written in `format` from the first change on', () => {
    const { move, asked } = setup('rgb(122 77 191)', { format: 'hsl' });
    move(rgb, { red: 123 });
    expect(asked).toEqual(['hsl(264.2 47.1% 52.5%)']);
  });
});

describe('without a color', () => {
  it('stands at red, and a press there gives red', () => {
    for (const none of [null, '', 'nothing']) {
      const { at, move, asked, kept } = setup(none);
      expect(kept.color()).toBeNull();
      expect(at(hsb)).toEqual([0, 100, 100]);
      expect(move(hsb, { saturation: 100, brightness: 100 })).toBe(true);
      expect(asked).toEqual(['#ff0000']);
    }
  });

  it('Escape gives none back', () => {
    const { move, asked, kept, cancel } = setup(null);
    const from = kept.start();
    move(hsb, { hue: 120 });
    cancel(from);
    expect(asked).toEqual(['#00ff00', null]);
    expect(kept.color()).toBeNull();
  });

  it('comes with a value of null too, and starts at red again', () => {
    const { set, at, asked } = setup(PURPLE);
    set(null);
    expect(asked).toEqual([null]);
    expect(at(hsb)).toEqual([0, 100, 100]);
  });
});

describe('channels a text has no room for', () => {
  it('a gray and black keep the hue, black the saturation too', () => {
    const { move, at } = setup(PURPLE);
    move(hsb, { saturation: 0 });
    expect(at(hsb)).toEqual([264, 0, 75]);
    move(hsb, { saturation: 40, brightness: 0 });
    expect(at(hsb)).toEqual([264, 40, 0]);
    move(hsb, { brightness: 75 });
    expect(at(hsb)).toEqual([264, 40, 75]);
  });

  it('white keeps them in HSL', () => {
    const { move, at } = setup(PURPLE);
    move(hsl, { lightness: 100 });
    expect(at(hsl)).toEqual([264, 47, 100]);
    move(hsl, { lightness: 50 });
    expect(at(hsl)).toEqual([264, 47, 50]);
  });

  it('a gray from outside keeps the hue, another color has its own', () => {
    const { arrive, at } = setup(PURPLE);
    expect(at(hsb)).toEqual([264, 60, 75]);
    arrive('#808080');
    expect(at(hsb)).toEqual([264, 0, 50]);
    arrive('#000000');
    expect(at(hsb)).toEqual([264, 0, 0]);
    arrive('#00ff00');
    expect(at(hsb)).toEqual([120, 100, 100]);
  });

  it('a step that gives the same text moves the thumb and asks nothing', () => {
    const { move, at, asked } = setup('hsl(264 60% 5%)');
    const saturation = at(hsb)[1]!;
    const before = asked.length;
    let dead = 0;
    for (let step = 1; step <= 20; step++) {
      if (!move(hsb, { saturation: saturation - step })) dead++;
      expect(at(hsb)[1]).toBe(saturation - step);
    }
    expect(dead).toBeGreaterThan(5);
    expect(asked.length - before).toBe(20 - dead);
  });

  it('a hue is chosen on a gray first', () => {
    const { kept, move, end, at, asked } = setup('#808080');
    const from = kept.start();
    for (const hue of [40, 90, 200]) expect(move(hsb, { hue })).toBe(false);
    expect(end(from)).toBe(false);
    expect(at(hsb)).toEqual([200, 0, 50]);
    move(hsb, { saturation: 100 });
    expect(at(hsb)[0]).toBe(200);
    expect(asked).toEqual(['#005580']);
  });
});

describe('two spaces at once', () => {
  it('HSB and HSL share one hue, also on a gray', () => {
    const { move, at } = setup('#808080');
    at(hsl);
    move(hsb, { hue: 200 });
    expect(at(hsl)[0]).toBe(200);
    move(hsl, { hue: 300 });
    expect(at(hsb)[0]).toBe(300);
    // One that is asked for later has it as well.
    const other = setup('#808080');
    other.move(hsb, { hue: 200 });
    expect(other.at(hsl)[0]).toBe(200);
  });

  it('a move leaves its own space alone, and the others follow', () => {
    const { move, at, kept } = setup(PURPLE);
    at(rgb);
    kept.channels(oklch);
    move(hsb, { brightness: 33 });
    expect(at(hsb)).toEqual([264, 60, 33]);
    expect(at(rgb)).toEqual([54, 34, 84]);
    const [, , hue = 0] = kept.channels(oklch);
    expect(Math.abs(hue - 299)).toBeLessThan(1);
  });

  it('a gray made in one keeps the hue in the others', () => {
    const { move, at, kept } = setup(PURPLE);
    at(hsb);
    const [, , hue] = kept.channels(oklch);
    move(rgb, { red: 100, green: 100, blue: 100 });
    expect(at(hsb)[0]).toBe(264);
    expect(kept.channels(oklch)[2]).toBe(hue);
  });

  it("chroma's number comes back when there is room again", () => {
    const { move, kept, asked } = setup('oklch(60% 0.2 298)', {
      format: oklch,
    });
    move(oklch, { lightness: 97 });
    expect(asked[0]).toMatch(/^oklch\(9[67][.\d]*% 0\.0/);
    expect(kept.channels(oklch)[1]).toBeCloseTo(0.2, 5);
    move(oklch, { lightness: 60 });
    expect(asked[1]).toBe('oklch(60% 0.2 298)');
  });

  it("a pure blue's chroma does not end before it", () => {
    const { kept, move, asked } = setup('oklch(45.2% 0.313 264.05)', {
      format: oklch,
    });
    const { max } = oklch.channels[1]!;
    const values = kept.channels(oklch);
    expect(
      (max as (v: readonly number[], g: 'srgb') => number)(values, 'srgb'),
    ).toBeCloseTo(0.313, 3);
    move(oklch, { hue: 264.05 });
    expect(asked).toEqual([]);
  });
});

describe('Escape and letting go', () => {
  it('Escape gives back the text as it was written, and the channels', () => {
    const { kept, move, cancel, at, asked, state } = setup('#0D0C0D');
    move(hsb, { saturation: 9 });
    const before = kept.channels(hsb);
    const from = kept.start();
    move(hsb, { hue: 10, saturation: 90, brightness: 90 });
    cancel(from);
    expect(asked.at(-1)).toBe('#0D0C0D');
    expect(state.value).toBe('#0D0C0D');
    expect(kept.channels(hsb)).toEqual(before);
    expect(at(hsb)[1]).toBe(9);
  });

  it('Escape after dead steps asks nothing, and the thumb goes back', () => {
    const { kept, move, cancel, asked, at } = setup('#808080');
    const from = kept.start();
    move(hsb, { hue: 200 });
    expect(cancel(from)).toBe(false);
    expect(asked).toEqual([]);
    expect(at(hsb)[0]).toBe(0);
  });

  it('a drag that ends where it began gives that text back, without a commit', () => {
    const { kept, move, end, asked, state } = setup('RGB(13 12 13)');
    const from = kept.start();
    move(hsb, { brightness: 80 });
    move(hsb, { brightness: 5.098 });
    expect(asked.at(-1)).toBe('#0d0c0d');
    expect(end(from)).toBe(false);
    expect(state.value).toBe('RGB(13 12 13)');
    expect(asked).toHaveLength(3);
  });

  it('a drag that ends elsewhere has something to commit', () => {
    const { kept, move, end, asked } = setup(PURPLE);
    const from = kept.start();
    move(hsb, { brightness: 80 });
    expect(end(from)).toBe(true);
    expect(asked).toHaveLength(1);
  });
});

describe('an owner that answers late', () => {
  it('a drag through gray keeps the hue', () => {
    const { move, answer, at, asked } = setup(PURPLE, { owner: 'late' });
    for (const saturation of [40, 0, 40, 80]) move(hsb, { saturation });
    expect(asked).toHaveLength(4);
    expect(at(hsb)).toEqual([264, 60, 75]);
    for (const saturation of [40, 0, 40, 80]) {
      answer(1);
      expect(at(hsb)).toEqual([264, saturation, 75]);
    }
  });

  it('a change of one channel keeps the one asked for before', () => {
    const { move, answer, at } = setup(PURPLE, { owner: 'late' });
    move(hsb, { hue: 120 });
    move(hsb, { saturation: 90 });
    answer();
    expect(at(hsb)).toEqual([120, 90, 75]);
  });

  it('hears of a change back, once', () => {
    const { kept, move, cancel, answer, asked, pendings, state } = setup(
      PURPLE,
      { owner: 'late' },
    );
    const from = kept.start();
    move(hsb, { brightness: 20 });
    expect(cancel(from)).toBe(true);
    expect(cancel(from)).toBe(false);
    expect(asked).toEqual(['#211533', PURPLE]);
    expect(pendings).toEqual([false, true]);
    answer();
    expect(state.value).toBe(PURPLE);
    expect(kept.channels(hsb)).toEqual(from.entry.channels.get(hsb));
  });

  it('skips some: the ones before are answered too', () => {
    const { move, arrive, at, asked } = setup(PURPLE, { owner: 'late' });
    for (const brightness of [10, 20, 30]) move(hsb, { brightness });
    arrive(asked[1]!);
    expect(at(hsb)).toEqual([264, 60, 20]);
    arrive(asked[2]!);
    expect(at(hsb)).toEqual([264, 60, 30]);
  });

  it('its own value in between ends the wait', () => {
    const { move, arrive, at } = setup(PURPLE, { owner: 'late' });
    move(hsb, { brightness: 10 });
    arrive('#00ff00');
    move(hsb, { brightness: 50 });
    arrive('#008000');
    expect(at(hsb)).toEqual([120, 100, 50]);
  });
});

describe('an owner that writes it another way', () => {
  it('keeps the channels', () => {
    const { move, at, state } = setup(PURPLE, {
      rewrite: (text) => text && text.toUpperCase(),
    });
    move(hsb, { saturation: 0 });
    expect(state.value).toBe('#BFBFBF');
    expect(at(hsb)).toEqual([264, 0, 75]);
  });

  it('writes the same value again without a change', () => {
    const { move, arrive, at } = setup('#808080');
    move(hsb, { hue: 200 });
    arrive('rgb(128 128 128)');
    expect(at(hsb)).toEqual([200, 0, 50]);
  });
});

describe('an owner that refuses', () => {
  it('leaves the color and its hue', () => {
    const { move, at, arrive } = setup(PURPLE, { owner: 'refuse' });
    move(hsb, { saturation: 0 });
    expect(at(hsb)).toEqual([264, 60, 75]);
    arrive('#bfbfbf');
    expect(at(hsb)).toEqual([264, 0, 75]);
  });

  it('a cancelled change is forgotten', () => {
    const { move, at, asked, pendings } = setup(PURPLE, { owner: 'cancel' });
    expect(move(hsb, { hue: 120 })).toBe(false);
    move(hsb, { brightness: 50 });
    expect(asked[1]).toBe('#513380');
    expect(pendings).toEqual([false, false]);
    expect(at(hsb)).toEqual([264, 60, 75]);
  });

  it('waits for a hundred at most', () => {
    const { move, arrive, at, asked } = setup('#000000', { owner: 'refuse' });
    for (let red = 1; red <= 150; red++) move(rgb, { red });
    expect(asked).toHaveLength(150);
    // The oldest went first: this one is read anew, with a hue of its own.
    move(hsb, { hue: 200, saturation: 0 });
    arrive(asked[0]!);
    expect(at(rgb)).toEqual([1, 0, 0]);
  });
});

describe('alpha', () => {
  it('is a channel of every space', () => {
    const { move, asked, kept } = setup(PURPLE, { hasAlpha: true });
    move(hsb, { alpha: 50 });
    move(hsl, { hue: 0 });
    expect(asked).toEqual(['#7a4dbf80', '#bf4d4d80']);
    expect(kept.color()?.alpha).toBeCloseTo(0.5, 2);
  });

  it('without it, a value stays as it was written until a change', () => {
    const { move, asked } = setup('#7a4dbf80');
    expect(move(hsb, {})).toBe(false);
    move(hsb, { brightness: 80 });
    expect(asked).toEqual(['#8252cc']);
  });

  it('without it, the same color set again keeps the text’s own', () => {
    const { kept, asked } = setup('#ff000080');
    expect(kept.set(parseColor('#ff0000'))).toBe(false);
    expect(asked).toEqual([]);
    // Alpha may be turned on later: then the text's counts.
    expect(kept.color()?.alpha).toBeCloseTo(0.5, 2);
  });
});

describe('focus leaves', () => {
  it('a hue that was refused is not asked for again', () => {
    const { kept, move, asked } = setup(PURPLE, { owner: 'refuse' });
    move(hsb, { hue: 120 });
    move(hsb, { saturation: 90 });
    kept.leave();
    move(hsb, { brightness: 50 });
    expect(asked.map((text) => colorName(text!, { isHueOnly: true }))).toEqual([
      'green',
      'green',
      'purple',
    ]);
  });

  it('a late answer still finds its channels, on a gray', () => {
    const { kept, move, answer, at } = setup(PURPLE, { owner: 'late' });
    move(hsb, { hue: 120 });
    move(hsb, { saturation: 0 });
    kept.leave();
    answer();
    expect(at(hsb)).toEqual([120, 0, 75]);
  });

  it('and returns: a step back to the value is still heard', () => {
    const { kept, move, answer, asked, pendings, state } = setup(PURPLE, {
      owner: 'late',
    });
    move(hsb, { brightness: 20 });
    kept.leave();
    expect(move(hsb, {})).toBe(true);
    expect(asked).toEqual(['#211533', PURPLE]);
    expect(pendings).toEqual([false, true]);
    answer();
    expect(state.value).toBe(PURPLE);
  });
});

it('a text that rounds to another when it is read again is asked for once', () => {
  const { move, asked } = setup('#7A4DBF', { format: oklch });
  move(oklch, { hue: 41.594 });
  move(oklch, { lightness: 80 });
  const before = [...asked];
  expect(before).toHaveLength(2);
  expect(move(oklch, { lightness: 80 })).toBe(false);
  expect(asked).toEqual(before);
});

it('another `format` asks nothing, and the next change is written in it', () => {
  const { state, move, asked, at } = setup(PURPLE);
  move(hsb, { saturation: 0 });
  state.format = 'rgb';
  expect(move(hsb, { hue: 10 })).toBe(false);
  move(hsb, { brightness: 50 });
  expect(at(hsb)).toEqual([10, 0, 50]);
  expect(asked).toEqual(['#bfbfbf', 'rgb(128 128 128)']);
});

it('a gray that a reset asked for keeps its hue, however late it comes', () => {
  vi.useFakeTimers();
  try {
    const { kept, move, arrive, at } = setup('#ff0000', { owner: 'late' });
    move(hsb, { hue: 240 });
    kept.owe('#808080');
    expect(kept.last().text).toBe('#808080');
    vi.advanceTimersByTime(1000);
    // Refused, as it seems: a step counts from what shows.
    expect(kept.last().text).toBe('#ff0000');
    arrive('#808080');
    expect(at(hsb)).toEqual([240, 0, 50]);
  } finally {
    vi.useRealTimers();
  }
});

it('a change after a reset still counts once the reset seems refused', () => {
  vi.useFakeTimers();
  try {
    const { kept, move } = setup('#ff0000', { owner: 'late' });
    kept.owe('#808080');
    move(rgb, { red: 129 });
    vi.advanceTimersByTime(1000);
    expect(kept.last().text).toBe('#818080');
  } finally {
    vi.useRealTimers();
  }
});
