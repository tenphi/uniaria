/**
 * A NumberField, and a TagField, whose owner answers late (#712): what is typed
 * since stays, and the value ends where the person left it. Each answer is given by hand.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNumberField } from './number-field';
import { useTagField } from './tag-field';

type Props = Parameters<typeof useNumberField>[0] & object;
let root: Root;
let container: HTMLElement;
/** Sets the owner's value from outside. */
let set: (value: number | null) => void;
let answers: (() => void)[];
let asked: (number | null)[];
const FRUITS = ['fig', 'apple', 'kiwi'];

beforeEach(() => {
  answers = [];
  asked = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const answer = () => flushSync(answers.shift()!);
const input = () => container.querySelector('input')!;
/** Over all that is there. */
const type = async (text: string) => {
  input().select();
  for (const key of text) await keyboard.press(key);
};
const enter = () => keyboard.press('Enter');

function show(
  props: Props = {},
  change: (value: number | null) => number | null | undefined = (value) =>
    value,
) {
  function Seats() {
    const [value, setValue] = useState<number | null>(5);
    set = (next) => flushSync(() => setValue(next));
    const { parts } = useNumberField({
      value,
      onValueChange(next) {
        asked.push(next);
        const given = change(next);
        if (given !== undefined) answers.push(() => setValue(given));
      },
      ...props,
    });
    return (
      <form onSubmit={(event) => event.preventDefault()}>
        <div {...parts.root}>
          <span
            {...parts.scrubArea}
            data-testid="scrub"
            style={{ position: 'fixed', left: 100, top: 200, width: 40 }}
          >
            Seats
          </span>
          <input {...parts.input} aria-label="Seats" />
          <button {...parts.increment} />
        </div>
      </form>
    );
  }
  flushSync(() => root.render(<Seats />));
  input().focus();
}

describe('an answer to a number from before the typing', () => {
  it('leaves what is typed', async () => {
    show();
    await type('100');
    await enter();
    await type('20');
    answer();
    expect(input().value).toBe('20');
    await enter();
    answer();
    expect([asked, input().value]).toEqual([[100, 20], '20']);
  });

  it('leaves a digit that shows already', async () => {
    show();
    await type('100');
    await enter();
    // The field shows its 5 until the answer comes: the text stays the same.
    await type('5');
    answer();
    expect(input().value).toBe('5');
    await keyboard.press('7');
    expect(input().value).toBe('57');
  });

  it('is also one to a step, or to several', async () => {
    show();
    await keyboard.press('ArrowUp');
    await type('30');
    await enter();
    await type('7');
    answer();
    answer();
    expect(input().value).toBe('7');
  });

  it.each([
    ['clamped', 50],
    ['rounded', 99],
  ])('may be another number: %s', async (_, given) => {
    show({}, () => given);
    await type('100');
    await enter();
    await type('20');
    answer();
    expect(input().value).toBe('20');
    // Its own, later on.
    set(3);
    expect(input().value).toBe('3');
  });
});

describe("the owner's own number", () => {
  it('replaces what is typed', async () => {
    show();
    await type('20');
    set(3);
    expect(input().value).toBe('3');
  });

  it('does so once every answer is there', async () => {
    show();
    await type('100');
    await enter();
    await type('20');
    answer();
    set(3);
    expect(input().value).toBe('3');
  });
});

it('a number typed back to the one it still shows is a change', async () => {
  show();
  await type('100');
  await enter();
  await type('5');
  await enter();
  answer();
  answer();
  expect([asked, input().value]).toEqual([[100, 5], '5']);
});

it('a reset takes away what is typed', async () => {
  show();
  await type('100');
  await enter();
  await type('20');
  container.querySelector('form')!.reset();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(input().value).toBe('5');
});

it('a step from what is typed counts from it, whatever comes', async () => {
  show();
  await type('100');
  await enter();
  await type('20');
  answer();
  await keyboard.press('ArrowUp');
  answer();
  expect([asked, input().value]).toEqual([[100, 21], '21']);
});

it('a change that is canceled owes no answer', async () => {
  const onValueChange: Props['onValueChange'] = (_, change) => change.cancel();
  show({ onValueChange });
  await type('100');
  await enter();
  await type('20');
  set(100);
  expect(input().value).toBe('100');
});

it('a change that the owner refused long ago is owed no more', async () => {
  show({}, () => undefined);
  await type('100');
  await enter();
  await type('20');
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + 2000);
  await keyboard.press('1');
  expect(input().value).toBe('201');
  set(3);
  expect(input().value).toBe('3');
});

it('the same digits typed again are no change where nothing is on its way', async () => {
  // The owner's own 5 is past the limit, and stays its own.
  show({ maxValue: 3 });
  await type('5');
  await enter();
  expect([asked, input().value]).toEqual([[], '5']);
});

describe('nothing new is asked for, and the number on its way comes', () => {
  beforeEach(async () => {
    show({ pixelsPerStep: 10 });
    await type('100');
    await enter();
  });
  const ends = () => {
    expect(asked).toEqual([100]);
    answer();
    expect(input().value).toBe('100');
  };

  it.each(['Enter', 'Tab'])(
    'by text that is no number, then %s',
    async (key) => {
      await type('-');
      expect(input().value).toBe('-');
      await keyboard.press(key);
      expect(input().value).toBe('5');
      ends();
    },
  );

  it.each(['Escape', 'release'])(
    'by a scrub without a step: %s',
    async (end) => {
      startScrub(0);
      endScrub(end);
      ends();
    },
  );

  it.each([
    ['refused', 'に', '5に'],
    ['given up', '', '5'],
  ])('by a composition that is %s', async (_, data, text) => {
    compose(data, text);
    expect(input().value).toBe('5');
    await keyboard.press('Tab');
    ends();
  });

  it.each([false, true])(
    'by one given up, WebKit’s last event after its end: %s',
    async (isAfter) => {
      composition('compositionstart', '');
      composed('5に', 'に');
      const last = () => composed('5', '', 'deleteCompositionText', false);
      if (!isAfter) last();
      composition('compositionend', '');
      if (isAfter) last();
      await keyboard.press('Tab');
      ends();
    },
  );

  it('by one that the answer came into, and the caret is at its end', async () => {
    composition('compositionstart', '');
    answer();
    compositionEnds('に', '5に');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([input().value, input().selectionStart]).toEqual(['100', 3]);
  });

  it('by a composition that was a number on its way', async () => {
    compose('1a', '1a', '1');
    expect(input().value).toBe('5');
    await keyboard.press('Tab');
    ends();
  });

  it('by a composition that the answer came into', async () => {
    const box = input();
    box.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    );
    answer();
    compositionEnds('に', '5に');
    expect(input().value).toBe('100');
    await keyboard.press('Tab');
    expect([asked, input().value]).toEqual([[100], '100']);
  });
});

const composition = (type: string, data: string) =>
  input().dispatchEvent(new CompositionEvent(type, { data, bubbles: true }));
const composed = (
  value: string,
  data: string,
  inputType = 'insertCompositionText',
  isComposing = true,
) => {
  input().value = value;
  const event = new InputEvent('input', { data, isComposing, bubbles: true });
  // Chromium empties the names that only WebKit has.
  Object.defineProperty(event, 'inputType', { value: inputType });
  input().dispatchEvent(event);
};
type End = (text: string, before: string, word: string) => void;
/** How each ends a word: the text with it, the text without, and the word. */
const ENGINES: readonly [string, End][] = [
  ['Chromium', (_text, _before, word) => composition('compositionend', word)],
  [
    'Firefox',
    (text, _before, word) => {
      composition('compositionend', word);
      composed(text, word, 'insertCompositionText', false);
    },
  ],
  [
    'WebKit',
    (text, before, word) => {
      composed(before, '', 'deleteCompositionText', false);
      composed(text, word, 'insertFromComposition', false);
      composition('compositionend', word);
    },
  ],
];

const compositionEnds = (data: string, text: string, step?: string) => {
  const box = input();
  if (step !== undefined) {
    box.value = step;
    box.dispatchEvent(
      new InputEvent('input', {
        data: step,
        bubbles: true,
        inputType: 'insertCompositionText',
        isComposing: true,
      }),
    );
  }
  box.value = text;
  const init = { data, bubbles: true, inputType: 'insertCompositionText' };
  box.dispatchEvent(new InputEvent('input', { ...init, isComposing: true }));
  box.dispatchEvent(
    new CompositionEvent('compositionend', { data, bubbles: true }),
  );
  // Firefox and Safari send one more, after the end.
  box.dispatchEvent(new InputEvent('input', init));
};
const compose = (data: string, text: string, step?: string) => {
  input().dispatchEvent(
    new CompositionEvent('compositionstart', { bubbles: true }),
  );
  compositionEnds(data, text, step);
};

it.each([
  ['refuses', () => undefined],
  ['keeps the limit that it holds', () => 5],
])('no number asks an app for nothing that %s', async (_, change) => {
  show({}, change);
  await type('100');
  await enter();
  if (answers.length > 0) answer();
  await type('-');
  await enter();
  expect([asked, input().value]).toEqual([[100], '5']);
});

it('a scrub against the limit asks for nothing, with Escape too', async () => {
  show({ pixelsPerStep: 10, minValue: 5 });
  await type('100');
  await enter();
  startScrub(-3);
  endScrub('Escape');
  expect(asked).toEqual([100]);
  answer();
  expect(input().value).toBe('100');
});

it('a composition that was a longer number on its way leaves what was typed', async () => {
  show();
  await type('20');
  compose('1a', '201a', '201');
  expect(input().value).toBe('20');
  await enter();
  expect(asked).toEqual([20]);
});

it('a composition that is undone leaves what was typed before it', async () => {
  show();
  await type('100');
  await enter();
  await type('20');
  compose('に', '20に');
  answer();
  expect(input().value).toBe('20');
  await enter();
  expect(asked).toEqual([100, 20]);
});

it('a composition that is undone leaves the caret where it was', async () => {
  show();
  await type('123');
  await keyboard.press('ArrowLeft');
  await keyboard.press('ArrowLeft');
  compose('に', '1に23');
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect([input().value, input().selectionStart]).toEqual(['123', 1]);
});

it.each(ENGINES)(
  'a number that is composed over it stays, as %s sends it',
  async (_, end) => {
    show();
    await type('100');
    await enter();
    input().select();
    composition('compositionstart', '5');
    composed('20', '20');
    end('20', '', '20');
    answer();
    expect(input().value).toBe('20');
    await enter();
    expect(asked).toEqual([100, 20]);
  },
);

it('digits that a phone composes stay', async () => {
  show();
  await type('100');
  await enter();
  compose('5', '5');
  answer();
  expect(input().value).toBe('5');
});

const mouse = (type: string, x: number, target: EventTarget) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: x,
      clientY: 205,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
/** Past the 3 px that begin one, then `steps` steps. */
const startScrub = (steps: number) => {
  mouse('pointerdown', 120, container.querySelector('[data-testid=scrub]')!);
  mouse('pointermove', 124, document);
  mouse('pointermove', 120 + steps * 10, document);
};
const endScrub = (how: string) => {
  if (how === 'release') return mouse('pointerup', 120, document);
  return document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
};

it('Escape in a scrub without a step leaves what is typed', async () => {
  show({ pixelsPerStep: 10 });
  await type('20');
  startScrub(0);
  endScrub('Escape');
  expect([asked, input().value]).toEqual([[], '20']);
  await enter();
  expect(asked).toEqual([20]);
});

it.each([
  [999, 100],
  [1000, 5],
])(
  'Escape takes back only the scrub, %i ms after a change',
  async (ms, end) => {
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    show();
    await type('100');
    await enter();
    clock.mockReturnValue(now + ms);
    startScrub(3);
    expect(asked.length).toBeGreaterThan(1);
    endScrub('Escape');
    expect(asked.at(-1)).toBe(end);
    while (answers.length > 0) answer();
    expect(input().value).toBe(String(end));
  },
);

it('the same number asked for again waits a second of its own', async () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  show({}, () => 50);
  await type('100');
  await enter();
  clock.mockReturnValue(now + 900);
  await type('100');
  await enter();
  await type('2');
  clock.mockReturnValue(now + 1100);
  answer();
  expect(input().value).toBe('2');
});

describe('the next tag, with an owner that answers late', () => {
  let tags: string[][];
  let change: (next: readonly string[]) => readonly string[];
  let setTags: (next: readonly string[]) => void;
  let field: ReturnType<typeof useTagField>;
  type TagProps = Parameters<typeof useTagField>[0] & object;
  function Tags({ hasTags, ...props }: TagProps & { hasTags?: boolean }) {
    const [value, setValue] = useState<readonly string[]>([]);
    setTags = (next) => flushSync(() => setValue(next));
    field = useTagField({
      allowsCustomValue: true,
      value,
      onValueChange(next) {
        tags.push([...next]);
        answers.push(() => setValue(change(next)));
      },
      ...props,
    });
    const { parts, getItemProps } = field;
    return (
      <div {...parts.root}>
        {hasTags && (
          <div {...parts.tagList}>
            {value.map((name) => (
              <span key={name} {...getItemProps('tag', name)}>
                <span data-testid="tag">{name}</span>
                <button
                  {...getItemProps('tagRemove', name)}
                  data-testid={`remove ${name}`}
                />
              </span>
            ))}
          </div>
        )}
        <input {...parts.input} aria-label="Tags" />
        <button {...parts.clear} data-testid="clear" />
        {props.hasSuggestions && (
          <div {...parts.popover}>
            <div {...parts.list}>
              {FRUITS.map((name) => (
                <div key={name} {...getItemProps('option', name)}>
                  {name}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }
  /** The options that the filter shows. */
  const options = () =>
    [...container.querySelectorAll<HTMLElement>('[role=option]')]
      .filter((option) => option.checkVisibility())
      .map((option) => option.textContent);
  /** For a list that must not open. */
  const timeToOpen = () => new Promise((resolve) => setTimeout(resolve, 100));
  const fruits: TagProps = {
    hasSuggestions: true,
    items: FRUITS.map((key) => ({ key, textValue: key })),
  };
  const shownTags = () =>
    [...container.querySelectorAll('[data-testid=tag]')].map(
      (each) => each.textContent,
    );
  const showTags = (props: TagProps & { hasTags?: boolean } = {}) => {
    flushSync(() => root.render(<Tags {...props} />));
    input().focus();
  };
  /** As a person types: on from what is there. */
  const keys = async (text: string) => {
    for (const key of text) await keyboard.press(key);
  };
  const caret = () => [input().selectionStart, input().selectionEnd];
  const paste = (text: string) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    });
    // Firefox empties the data that an event is made with.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    input().dispatchEvent(event);
  };
  beforeEach(() => {
    // An answer counts for a second, however slow the page is.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    tags = [];
    change = (next) => next;
  });

  it.each(['Enter', ','])('goes on after %s', async (key) => {
    showTags();
    await keys('fig');
    await keyboard.press(key);
    await keys('ap');
    answer();
    expect([input().value, caret()]).toEqual(['ap', [2, 2]]);
    await keys('ple');
    await keyboard.press(key);
    expect(tags).toEqual([['fig'], ['fig', 'apple']]);
    answer();
    expect(input().value).toBe('');
  });

  it('keeps the caret where it was in it', async () => {
    showTags();
    await keys('fig');
    await enter();
    await keys('ale');
    await keyboard.press('ArrowLeft');
    await keyboard.press('ArrowLeft');
    answer();
    expect([input().value, caret()]).toEqual(['ale', [1, 1]]);
  });

  it('typed over the last one stays, also where it starts the same', async () => {
    showTags();
    await keys('fig');
    await enter();
    input().select();
    await keys('figs');
    answer();
    expect(input().value).toBe('figs');
  });

  it.each([
    ['a word that corrects it', 'figs'],
    ['a paste', 'figure'],
  ])('%s, put over the last one in one go, stays whole', async (_, text) => {
    showTags();
    await keys('fig');
    await enter();
    input().select();
    // One `input` event for all of it.
    document.execCommand('insertText', false, text);
    expect(input().value).toBe(text);
    answer();
    expect(input().value).toBe(text);
    await enter();
    expect(tags[1]).toEqual(['fig', text]);
  });

  it.each([
    ['a part', 5, 8, [2, 5]],
    ['all', 0, 8, [0, 5]],
    ['a part of both', 2, 6, [0, 3]],
  ])('keeps what is selected of it: %s', async (_, start, end, selected) => {
    showTags();
    await keys('fig');
    await enter();
    await keys('apple');
    input().setSelectionRange(start, end);
    answer();
    expect([input().value, caret()]).toEqual(['apple', selected]);
  });

  describe.each(ENGINES)(
    'composed on from the last one, as %s sends it',
    (_, end) => {
      const task = () => new Promise((resolve) => setTimeout(resolve, 20));
      // A phone takes the word that is there into the new one.
      it.each([
        ['on from it', 'figap', 'ap'],
        ['into another', 'kiwi', 'kiwi'],
      ])('%s', async (_name, word, rest) => {
        showTags();
        await keys('fig');
        await enter();
        composition('compositionstart', 'fig');
        composed('figa', 'figa');
        composed(word, word);
        end(word, '', word);
        answer();
        await task();
        expect(input().value).toBe(rest);
      });

      it.each<[string, (all: readonly string[]) => string[], string, string[]]>(
        [
          [
            'its own spelling',
            (all) => all.map((each) => each.toUpperCase()),
            'ap',
            ['ANA', 'FIG', 'ap'],
          ],
          ['a refusal', () => ['ANA'], 'figap', ['ANA', 'figap']],
        ],
      )('an answer mid-word: %s', async (_name, given, rest, next) => {
        change = given;
        showTags({ hasTags: true });
        setTags(['ana']);
        await keys('fig');
        await enter();
        composition('compositionstart', '');
        composed('figa', 'a');
        answer();
        // Written now, the text would come back with the word.
        expect(input().value).toBe('figa');
        composed('figap', 'ap');
        end('figap', 'fig', 'ap');
        await task();
        expect(input().value).toBe(rest);
        await enter();
        // The answer is in the value: it isn't asked for again.
        expect(tags[1]).toEqual(next);
      });
    },
  );

  it('a word that is given up leaves nothing of the last one', async () => {
    showTags();
    await keys('fig');
    await enter();
    composition('compositionstart', '');
    composed('figa', 'a');
    composed('fig', '', 'deleteCompositionText', false);
    composition('compositionend', '');
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(input().value).toBe('');
  });

  it('a composition that took the last one away leaves it no claim', async () => {
    showTags();
    await keys('fig');
    await enter();
    composition('compositionstart', 'fig');
    composed('figa', 'figa');
    // WebKit's, for a word that is given up: nothing is left.
    composed('', '', 'deleteCompositionText', false);
    composition('compositionend', '');
    await keys('figs');
    answer();
    expect(input().value).toBe('figs');
  });

  it.each([
    ['on from it', 'figap', 'ap'],
    ['over it', 'kiwi', 'kiwi'],
  ])('written %s by a script', async (_, text, rest) => {
    showTags();
    await keys('fig');
    await enter();
    input().value = text;
    input().dispatchEvent(new Event('input', { bubbles: true }));
    answer();
    expect(input().value).toBe(rest);
  });

  describe.each(ENGINES)('composed, as %s sends it', (_, end) => {
    const begin = (text: string) => {
      composition('compositionstart', '');
      composed(`fig${text}`, text);
    };
    const task = () => new Promise((resolve) => setTimeout(resolve, 20));
    beforeEach(async () => {
      showTags();
      await keys('fig');
      await enter();
      begin('a');
      answer();
      // Written now, the word would come twice.
      expect(input().value).toBe('figa');
      composed('figap', 'ap');
      end('figap', 'fig', 'ap');
    });

    it('goes on once the word is done', async () => {
      await task();
      expect([input().value, caret()]).toEqual(['ap', [2, 2]]);
      await enter();
      expect(tags).toEqual([['fig'], ['fig', 'ap']]);
    });

    it('is a tag of its own with Enter right after the word', async () => {
      input().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      );
      expect(tags).toEqual([['fig'], ['fig', 'ap']]);
      await task();
      answer();
      await task();
      expect(input().value).toBe('');
    });
  });

  it('starts empty where nothing was', async () => {
    showTags();
    await keys('fig');
    await enter();
    answer();
    expect(input().value).toBe('');
  });

  it.each(['Enter', ','])(
    'two more with %s before the first answer lose nothing',
    async (key) => {
      showTags();
      for (const tag of ['fig', 'ap', 'ki']) {
        await keys(tag);
        await keyboard.press(key);
      }
      expect(tags).toEqual([['fig'], ['fig', 'ap'], ['fig', 'ap', 'ki']]);
      await keys('x');
      const shown: string[] = [];
      while (answers.length > 0) {
        answer();
        shown.push(input().value);
      }
      expect(shown).toEqual(['apkix', 'kix', 'x']);
    },
  );

  it('an answer to several at once takes them all out', async () => {
    showTags();
    for (const tag of ['fig', 'ap']) {
      await keys(tag);
      await enter();
    }
    await keys('x');
    answers.shift();
    answer();
    expect(input().value).toBe('x');
    // Each is said.
    const said = () =>
      [...document.querySelectorAll('[aria-live=polite] > *')].map(
        (each) => each.textContent,
      );
    await expect.poll(said).toEqual(['Added fig', 'Added ap']);
  });

  it('stays after a paste of several, with what was refused', async () => {
    showTags({ validateTag: (tag) => tag !== 'bad' });
    await keys('a');
    paste('b,bad,c');
    expect(tags).toEqual([['ab', 'c']]);
    await keys('x');
    answer();
    expect([input().value, caret()]).toEqual(['bad, x', [6, 6]]);
  });

  it('keeps refused text through another tag', async () => {
    showTags({ validateTag: (tag) => tag !== 'bad' });
    paste('bad,c');
    await keys('d');
    await enter();
    expect(tags).toEqual([['c'], ['c', 'd']]);
    answer();
    expect(input().value).toBe('bad, d');
    answer();
    expect(input().value).toBe('bad');
  });

  it('pasted as a list goes on from the tag before', async () => {
    showTags();
    await keys('fig');
    await enter();
    paste('b,c');
    expect(tags).toEqual([['fig'], ['fig', 'b', 'c']]);
    answer();
    answer();
    expect(input().value).toBe('');
  });

  it('pasted over the tag before is a list of its own', async () => {
    showTags();
    await keys('fig');
    await enter();
    input().select();
    paste('b,c');
    expect(tags[1]).toEqual(['fig', 'b', 'c']);
  });

  it('the same again only leaves the input', async () => {
    showTags();
    await keys('fig');
    await enter();
    await keys('fig');
    await enter();
    expect([tags, input().value]).toEqual([[['fig']], 'fig']);
    answer();
    expect(input().value).toBe('');
  });

  it('counts for the limit', async () => {
    showTags({ maxTags: 1 });
    await keys('fig');
    await enter();
    await keys('ap');
    await enter();
    expect(tags).toEqual([['fig']]);
    answer();
    expect(input().value).toBe('ap');
  });

  it('a refused tag is edited, once a second passed', async () => {
    showTags();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    await keys('fig');
    await enter();
    clock.mockReturnValue(now + 999);
    await keys('s');
    await enter();
    expect(tags[1]).toEqual(['fig', 's']);
    clock.mockReturnValue(now + 3000);
    await enter();
    expect(tags[2]).toEqual(['figs']);
  });

  it('a cancelled tag is edited at once', async () => {
    showTags({
      onValueChange(next, details) {
        tags.push([...next]);
        details.cancel();
      },
    });
    await keys('fig');
    await enter();
    await keys('s');
    await enter();
    expect(tags).toEqual([['fig'], ['figs']]);
  });

  it('filters the list by itself', async () => {
    showTags(fruits);
    await keys('fig');
    await enter();
    await keys('ap');
    answer();
    expect(input().value).toBe('ap');
    await expect.poll(options).toEqual(['apple']);
    await enter();
    expect(tags[1]).toEqual(['fig', 'apple']);
    answer();
    await expect.poll(options).toEqual(FRUITS);
  });

  it('filters a list that stayed open', async () => {
    showTags(fruits);
    await keys('a');
    await enter();
    await keys('p');
    expect(options()).toEqual(['apple']);
    answer();
    expect(input().value).toBe('p');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(options()).toEqual(['apple']);
  });

  it('opens no list that the person closed', async () => {
    showTags(fruits);
    await keys('a');
    await enter();
    await keys('p');
    await keyboard.press('Escape');
    // It leaves the screen a moment after it closed.
    await expect.poll(options).toEqual([]);
    answer();
    await timeToOpen();
    expect([input().value, options()]).toEqual(['p', []]);
  });

  it('opens no list once focus left', async () => {
    showTags({ ...fruits, shouldCommitOnBlur: false });
    await keys('fig');
    await enter();
    await keys('ki');
    input().blur();
    await expect.poll(options).toEqual([]);
    answer();
    await timeToOpen();
    expect([input().value, options()]).toEqual(['ki', []]);
  });

  it('goes on after an option that was picked', async () => {
    showTags(fruits);
    await keys('f');
    await keyboard.press('ArrowDown');
    await enter();
    expect(tags).toEqual([['fig']]);
    await keys('ki');
    answer();
    expect(input().value).toBe('ki');
    await expect.poll(options).toEqual(['kiwi']);
  });

  it('two options picked before the first answer are both added', async () => {
    showTags(fruits);
    await keyboard.press('ArrowDown');
    await enter();
    await keyboard.press('ArrowDown');
    await enter();
    expect(tags).toEqual([['fig'], ['fig', 'apple']]);
  });

  it('a value of the owner’s own leaves the text', async () => {
    showTags();
    setTags(['mine']);
    await keys('fig');
    await enter();
    await keys('s');
    setTags(['other']);
    expect(input().value).toBe('figs');
    await enter();
    expect(tags[1]).toEqual(['other', 'figs']);
  });

  it('more tags of the owner’s own, a second later, leave the text', async () => {
    showTags();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    await keys('fig');
    await enter();
    clock.mockReturnValue(now + 1000);
    setTags(['other']);
    expect(input().value).toBe('fig');
  });

  describe('that writes them its own way (#735)', () => {
    const upper = (all: readonly string[]) =>
      all.map((each) => each.toUpperCase());
    const slug = (all: readonly string[]) =>
      all.map((each) => each.toLowerCase().replaceAll(' ', '-'));
    const ids = (all: readonly string[]) => all.map((_, index) => `t${index}`);

    it.each([
      ['upper case', upper],
      ['a slug', slug],
      ['sorted, too', (all: readonly string[]) => upper(all).sort()],
      ['ids', ids],
    ])('%s: the text leaves, and the next tag stays', async (_, given) => {
      change = given;
      showTags();
      setTags(['Zoe']);
      await keys('Red Fig');
      await enter();
      await keys('a');
      answer();
      expect([input().value, caret()]).toEqual(['a', [1, 1]]);
      await keys('b');
      await enter();
      expect(tags[1]).toEqual([...given(['Zoe', 'Red Fig']), 'ab']);
      answer();
      expect(input().value).toBe('');
    });

    it('several before the first answer', async () => {
      change = upper;
      showTags();
      for (const tag of ['fig', 'ap', 'ki']) {
        await keys(tag);
        await enter();
      }
      await keys('x');
      const shown: string[] = [];
      while (answers.length > 0) {
        answer();
        shown.push(input().value);
      }
      expect(shown).toEqual(['apkix', 'kix', 'x']);
    });

    it('goes on from the tags as the owner wrote them', async () => {
      change = upper;
      showTags();
      await keys('fig');
      await enter();
      await keys('ap');
      await enter();
      answer();
      await keys('ki');
      await enter();
      expect(tags[2]).toEqual(['FIG', 'ap', 'ki']);
    });

    it('a list that it takes all of', async () => {
      change = upper;
      showTags();
      paste('b,c');
      await keys('x');
      answer();
      expect(input().value).toBe('x');
    });
  });

  describe('that refuses', () => {
    it.each<[string, (all: readonly string[]) => readonly string[]]>([
      ['and only sorts', (all) => all.slice(0, 2).sort()],
      ['and tidies the others', (all) => ['ZOE', all[1]!]],
      [
        'one it has, written another way',
        (all) =>
          all.filter(
            (each, index) =>
              all.findIndex(
                (other) => other.toLowerCase() === each.toLowerCase(),
              ) === index,
          ),
      ],
      ['past its limit', (all) => all.slice(0, 2)],
    ])('%s: the text stays', async (_, given) => {
      change = given;
      showTags();
      setTags(['Zoe', 'Kiwi']);
      await keys('kiwi');
      await enter();
      answer();
      expect(input().value).toBe('kiwi');
      await keys('s');
      await enter();
      expect(tags[1]!.at(-1)).toBe('kiwis');
    });

    it('a part of a list: only that part stays', async () => {
      change = (all) => all.filter((each) => each !== 'b');
      showTags();
      paste('a,b,c');
      await keys('x');
      answer();
      expect([input().value, caret()]).toEqual(['b, x', [4, 4]]);
    });

    it('the first of two: its text stays before the next', async () => {
      change = (all) => all.filter((each) => each !== 'fig');
      showTags();
      await keys('fig');
      await enter();
      await keys('ap');
      await enter();
      await keys('x');
      answer();
      expect(input().value).toBe('figapx');
      answer();
      expect(input().value).toBe('fig, x');
    });
  });

  // Each found in the review of #742, with every answer given in order.
  describe('that rewrites, limits or refuses, with several on their way', () => {
    const upper = (all: readonly string[]) =>
      all.map((each) => each.toUpperCase());
    const without = (bad: string) => (all: readonly string[]) =>
      all.filter((each) => each.toLowerCase() !== bad);
    const give = (value: readonly string[]) => {
      answers.shift();
      setTags(value);
    };
    const said = () =>
      [...document.querySelectorAll('[aria-live=polite] > *')].map(
        (each) => each.textContent,
      );
    const add = async (text: string) => {
      await keys(text);
      await enter();
    };
    const press = (id: string) =>
      flushSync(() =>
        container.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click(),
      );
    const remove = (name: string) => press(`remove ${name}`);
    const clear = () => flushSync(() => field.actions.clear());

    it('a tag that a later request asks for too is no spelling of another', async () => {
      showTags();
      paste('jis,vet');
      await add('kow');
      // One at a time.
      give(['jis']);
      expect(input().value).toBe('vet, kow');
      give(['jis', 'vet']);
      // `vet` is the one more: `kow` was refused.
      expect(input().value).toBe('kow');
    });

    it('a tag written another way isn’t the removal of it', async () => {
      change = (all) => upper(without('bad')(all));
      showTags({ hasTags: true });
      setTags(['Kiwi']);
      await add('bad');
      remove('Kiwi');
      expect(tags).toEqual([['Kiwi', 'bad'], ['bad']]);
      answer();
      expect([shownTags(), input().value]).toEqual([['KIWI'], 'bad']);
      answer();
      expect(input().value).toBe('bad');
    });

    it('one that the owner drops for its limit isn’t either', async () => {
      // It shows the newest three.
      change = (all) => all.slice(-3);
      showTags({ hasTags: true });
      setTags(['aa', 'bb', 'cc']);
      await add('dd');
      await add('ee');
      remove('aa');
      while (answers.length > 0) answer();
      expect([shownTags(), input().value]).toEqual([['cc', 'dd', 'ee'], '']);
    });

    it('a refusal isn’t the answer to a clear that asked for the same', async () => {
      change = without('bad');
      showTags();
      await add('bad');
      clear();
      await add('fig');
      expect(tags).toEqual([['bad'], [], ['fig']]);
      while (answers.length > 0) answer();
      expect(input().value).toBe('');
      await expect.poll(said).toEqual(['Added fig']);
    });

    it('a refused tag that a later answer holds leaves the input', async () => {
      change = (all) => all.slice(0, 4);
      showTags({ hasTags: true });
      setTags(['aa', 'bb', 'cc', 'dd']);
      await add('ee');
      remove('aa');
      expect(tags.at(-1)).toEqual(['bb', 'cc', 'dd', 'ee']);
      answer();
      expect(input().value).toBe('ee');
      answer();
      expect(input().value).toBe('');
      await add('ff');
      expect(tags.at(-1)).toEqual(['bb', 'cc', 'dd', 'ee', 'ff']);
    });

    it('but not once it was edited, or refused again', async () => {
      change = without('ee');
      showTags({ hasTags: true });
      setTags(['aa']);
      await add('ee');
      remove('aa');
      answer();
      answer();
      expect(input().value).toBe('ee');
      await add('s');
      expect(tags.at(-1)).toEqual(['ees']);
    });

    it.each([
      ['whole', () => [], 'ap, fig, kiwi'],
      [
        'in part, by one that rewrites',
        (all: readonly string[]) => upper(without('fig')(all)),
        'ap, fig, kiwi',
      ],
      ['in part', without('fig'), 'fig'],
    ])('a pasted list refused %s stays as text', async (_, given, text) => {
      change = given;
      showTags();
      paste('ap,fig,kiwi');
      expect(input().value).toBe('');
      answer();
      expect(input().value).toBe(text);
    });

    it('a pasted list that is cancelled stays as text, with what was typed', async () => {
      showTags({ onValueChange: (_next, details) => details.cancel() });
      await keys('k');
      paste('ap,fig');
      expect(input().value).toBe('kap, fig');
    });

    it('one answer to a tag and a list leaves what it refused', async () => {
      change = without('cc');
      showTags();
      await add('aa');
      paste('bb,cc');
      answers.shift();
      answer();
      expect(input().value).toBe('cc');
    });

    it('a tag that was added and cleared before one answer is never said', async () => {
      showTags({ hasTags: true });
      setTags(['fig']);
      await add('lem');
      // The button: what `clear()` takes out is never said.
      press('clear');
      expect(tags).toEqual([['fig', 'lem'], []]);
      answers.shift();
      answer();
      await expect.poll(said).toEqual(['Removed fig']);
    });

    it('a tag that was there is said, also when it was added again meanwhile', async () => {
      showTags({ hasTags: true });
      setTags(['fig', 'ap']);
      press('remove fig');
      await add('fig');
      press('clear');
      expect(tags).toEqual([['ap'], ['ap', 'fig'], []]);
      answers.splice(0, 2);
      answer();
      // The tag list says the second one as it leaves the page.
      await expect.poll(said).toEqual(['Removed ap', 'Removed fig']);
    });

    it('a cleared tag stays gone, however the owner writes it', async () => {
      change = upper;
      showTags();
      await add('fig');
      clear();
      answer();
      await add('ap');
      expect(tags.at(-1)).toEqual(['ap']);
      while (answers.length > 0) answer();
      expect(input().value).toBe('');
    });
  });

  describe('and a tag removed before the answer (#731)', () => {
    const remove = (name: string) =>
      flushSync(() =>
        container
          .querySelector<HTMLElement>(`[data-testid="remove ${name}"]`)!
          .click(),
      );

    it('keeps the added one', async () => {
      showTags({ hasTags: true });
      setTags(['ana']);
      await keys('bo');
      await enter();
      remove('ana');
      expect(tags).toEqual([['ana', 'bo'], ['bo']]);
      answer();
      expect(input().value).toBe('');
      answer();
      expect(shownTags()).toEqual(['bo']);
    });

    it('keeps one added after it', async () => {
      showTags({ hasTags: true });
      setTags(['ana', 'cy']);
      remove('ana');
      input().focus();
      await keys('bo');
      await enter();
      expect(tags).toEqual([['cy'], ['cy', 'bo']]);
      answer();
      expect(input().value).toBe('bo');
      answer();
      expect([input().value, shownTags()]).toEqual(['', ['cy', 'bo']]);
    });

    it('removes two', () => {
      showTags({ hasTags: true });
      setTags(['ana', 'cy', 'di']);
      remove('ana');
      remove('cy');
      remove('cy');
      expect(tags).toEqual([['cy', 'di'], ['di']]);
    });

    it('comes back a second after a removal that was refused', () => {
      showTags({ hasTags: true });
      setTags(['ana', 'cy']);
      const now = Date.now();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
      remove('ana');
      clock.mockReturnValue(now + 1000);
      remove('cy');
      expect(tags).toEqual([['cy'], ['ana']]);
    });

    it('Escape empties the text, not what was asked for', async () => {
      showTags();
      await keys('fig');
      await enter();
      await keyboard.press('Escape');
      expect(input().value).toBe('');
      await keys('fi');
      await enter();
      expect(tags[1]).toEqual(['fig', 'fi']);
      answer();
      expect(input().value).toBe('fi');
    });

    it('unpicks an option, and keeps the one added', async () => {
      showTags(fruits);
      setTags(['kiwi']);
      await keys('fig');
      await enter();
      // One closes the list, one empties the text.
      await keyboard.press('Escape');
      await keyboard.press('Escape');
      await keyboard.press('ArrowDown');
      await expect.poll(options).toEqual(FRUITS);
      flushSync(() =>
        container.querySelectorAll<HTMLElement>('[role=option]')[2]!.click(),
      );
      expect(tags.at(-1)).toEqual(['fig']);
    });
  });
});
