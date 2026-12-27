/**
 * A ColorChannelField whose app holds the color: a number that is typed, as
 * `color-typing.browser.test.tsx` has it for a color's text, a screen reader's
 * click, and what the picker around it does to the typing.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useColorChannelField } from './color-channel-field';
import { useColorField } from './color-field';
import { useColorPicker } from './color-picker';
import { OwnerProvider } from './owner';

type Value = string | null;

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
  container.remove();
});

const input = (label = 'red') =>
  container.querySelector<HTMLInputElement>(`[data-name="${label}"]`)!;
/** Types over what is there, with real keys. */
const type = async (text: string, label?: string) => {
  input(label).focus();
  input(label).select();
  await keyboard.type(text);
  expect(input(label).value).toBe(text);
};

function Channel({ channel = 'red' }: { channel?: string }) {
  const { parts } = useColorChannelField({ channel });
  return (
    <div {...parts.root}>
      <input {...parts.input} data-name={channel} />
    </div>
  );
}
function Text() {
  const { parts } = useColorField();
  return (
    <div {...parts.root}>
      <input {...parts.input} data-name="text" aria-label="Color" />
    </div>
  );
}

const asked: Value[] = [];
const commits: Value[] = [];
const answers: (() => void)[] = [];
beforeEach(() => {
  for (const list of [asked, commits, answers]) list.length = 0;
});

interface PickerProps {
  readonly first: Value;
  /** Whether `answers` give the app's answers. */
  readonly isLate?: boolean;
  readonly children: ReactNode;
}
/** An app that holds the color of an inline picker, in a form. */
function Picker({ first, isLate = false, children }: PickerProps) {
  const [value, setValue] = useState<Value>(first);
  const picker = useColorPicker({
    name: 'accent',
    value,
    onValueChange(next) {
      asked.push(next);
      if (isLate) answers.push(() => setValue(next));
      else setValue(next);
    },
  });
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <OwnerProvider owner={picker}>
        <div {...picker.parts.root}>
          <button {...picker.parts.clear}>Clear</button>
          {children}
          <input {...picker.parts.hiddenInput} />
        </div>
      </OwnerProvider>
      <button type="button">After</button>
    </form>
  );
}
const show = (node: ReactNode) => flushSync(() => root.render(node));
const button = (text: string) =>
  [...container.querySelectorAll('button')].find(
    (each) => each.textContent === text,
  )!;

it('Enter in a picker submits it, for an app that holds the color', async () => {
  const sent: unknown[] = [];
  function Page() {
    const [value, setValue] = useState<Value>('#000000');
    const picker = useColorPicker({
      name: 'accent',
      value,
      onValueChange: setValue,
    });
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sent.push([value, new FormData(event.currentTarget).get('accent')]);
        }}
      >
        <OwnerProvider owner={picker}>
          <div {...picker.parts.root}>
            <Channel />
            <input {...picker.parts.hiddenInput} />
          </div>
        </OwnerProvider>
        <button type="submit">Save</button>
      </form>
    );
  }
  flushSync(() => root.render(<Page />));
  await type('255');
  await keyboard.press('Enter');
  await expect.poll(() => sent).toEqual([['#ff0000', '#ff0000']]);
});

it('a screen reader’s click on a stepper is committed', async () => {
  function Red() {
    const [value, setValue] = useState<Value>('#404040');
    const { parts } = useColorChannelField({
      channel: 'red',
      value,
      onValueChange(next) {
        asked.push(next);
        setValue(next);
      },
      onValueCommit: (next) => commits.push(next),
    });
    return (
      <div {...parts.root}>
        <input {...parts.input} data-name="red" />
        <button {...parts.increment}>+</button>
      </div>
    );
  }
  show(<Red />);
  // It presses and lets go in one go.
  button('+').click();
  expect(asked).toEqual(['#414040']);
  await expect.poll(() => commits).toEqual(['#414040']);
});

it.each([
  ['red', '10', '64'],
  ['text', '#ff0000', '#404040'],
])('a reset drops what is typed in a picker’s field: %s', async (...given) => {
  const [label, typed, before] = given;
  show(
    <Picker first="#404040">
      <Channel />
      <Text />
    </Picker>,
  );
  await type(typed, label);
  flushSync(() => container.querySelector('form')!.reset());
  await expect.poll(() => input(label).value).toBe(before);
  flushSync(() => input(label).blur());
  expect(asked).toEqual([]);
});

it('a number typed as focus leaves the picker keeps an unanswered one', async () => {
  show(
    <Picker first="#404040" isLate>
      <Channel />
      <Channel channel="green" />
    </Picker>,
  );
  await type('10');
  await type('20', 'green');
  button('After').focus();
  expect(asked).toEqual(['#0a4040', '#0a1440']);
  for (const answer of answers) flushSync(answer);
  expect([input().value, input('green').value]).toEqual(['10', '20']);
});

it('clear, the first control of an inline picker, gives focus to the next', async () => {
  show(
    <Picker first="#404040">
      <Channel />
    </Picker>,
  );
  button('Clear').focus();
  await keyboard.press('Enter');
  await expect.poll(() => asked).toEqual([null]);
  await expect.poll(() => document.activeElement).toBe(input());
});

it.each([false, true])(
  'digits typed while the app answers late stay (in a picker: %s)',
  async (isInPicker) => {
    function Red() {
      const [value, setValue] = useState<Value>('#404040');
      const { parts } = useColorChannelField({
        channel: 'red',
        value,
        onValueChange(next) {
          asked.push(next);
          answers.push(() => setValue(next));
        },
      });
      return (
        <div {...parts.root}>
          <input {...parts.input} data-name="red" />
        </div>
      );
    }
    show(
      isInPicker ? (
        <Picker first="#404040" isLate>
          <Channel />
        </Picker>
      ) : (
        <Red />
      ),
    );
    const answer = () => flushSync(answers.shift()!);
    await type('1');
    await keyboard.press('Enter');
    await type('12');
    answer();
    expect(input().value).toBe('12');
    await keyboard.press('Enter');
    await type('120');
    answer();
    expect(input().value).toBe('120');
    await keyboard.press('Enter');
    // The number that the app still holds, while 120 has no answer.
    await type('12');
    await keyboard.press('Enter');
    await type('120');
    await keyboard.press('Enter');
    while (answers.length > 0) answer();
    expect(asked).toEqual([
      '#014040',
      '#0c4040',
      '#784040',
      '#0c4040',
      '#784040',
    ]);
    expect(input().value).toBe('120');
  },
);

it('the number that shows is asked for, while another field’s color has no answer', async () => {
  show(
    <Picker first="#404040" isLate>
      <Text />
      <Channel />
    </Picker>,
  );
  await type('#ff0000', 'text');
  await keyboard.press('Enter');
  await type('64');
  await keyboard.press('Enter');
  for (const answer of answers) flushSync(answer);
  expect([asked[0], asked.length, input().value]).toEqual(['#ff0000', 2, '64']);
});

/** A color of its own, whose app answers late. */
function LateRed({
  channel = 'red',
  space,
}: {
  readonly channel?: string;
  readonly space?: 'hsb' | 'hsl';
}) {
  const [value, setValue] = useState<Value>('#404040');
  const { parts } = useColorChannelField({
    channel,
    space,
    value,
    onValueChange(next) {
      asked.push(next);
      answers.push(() => setValue(next));
    },
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} data-name="red" />
    </div>
  );
}
const answerNext = () => flushSync(answers.shift()!);

it('digits typed after several steps stay through their answers', async () => {
  show(<LateRed />);
  input().focus();
  await keyboard.press('ArrowUp');
  await keyboard.press('ArrowUp');
  expect(asked).toHaveLength(2);
  input().select();
  await keyboard.press('1');
  answerNext();
  await keyboard.press('2');
  answerNext();
  await keyboard.press('0');
  expect(input().value).toBe('120');
  await keyboard.press('Enter');
  expect(asked.at(-1)).toBe('#784040');
});

it('digits stay through the answer to another field’s color', async () => {
  show(
    <Picker first="#404040" isLate>
      <Text />
      <Channel />
    </Picker>,
  );
  await type('#ff0000', 'text');
  await keyboard.press('Enter');
  await type('20');
  answerNext();
  expect(input().value).toBe('20');
  // The same digit over the one that shows is typing too.
  await keyboard.press('Enter');
  expect(asked.at(-1)).toBe('#140000');
});

it('one digit typed over the same is asked for, another color on its way', async () => {
  show(
    <Picker first="#054040" isLate>
      <Text />
      <Channel />
    </Picker>,
  );
  await type('#ff0000', 'text');
  await keyboard.press('Enter');
  await type('5');
  answerNext();
  expect(input().value).toBe('5');
  await keyboard.press('Enter');
  expect(asked.at(-1)).toBe('#050000');
});

it.each([
  ['another', <LateRed />, <LateRed channel="green" />, '64'],
  [
    'the same of another space',
    <LateRed channel="saturation" space="hsb" />,
    <LateRed channel="saturation" space="hsl" />,
    '0%',
  ],
])('digits typed for one channel are none for %s', async (...given) => {
  const [, before, after, shown] = given;
  show(before);
  await type('20');
  show(after);
  expect(input().value).toBe(shown);
  input().blur();
  expect(asked).toEqual([]);
});

describe('right after a reset that the app answers late (#716)', () => {
  function Fields({ channel }: { readonly channel: string }) {
    const [value, setValue] = useState<Value>('#404040');
    const props = {
      value,
      onValueChange(next: Value) {
        asked.push(next);
        answers.push(() => setValue(next));
      },
      onValueCommit: (next: Value) => commits.push(next),
    };
    const red = useColorChannelField({ channel: 'red', ...props });
    const text = useColorField(props);
    const { parts } = channel === 'red' ? red : text;
    return (
      <form onSubmit={(event) => event.preventDefault()}>
        <input {...parts.input} data-name={channel} aria-label="a" />
        <input {...parts.hiddenInput} />
      </form>
    );
  }
  const reset = async () => {
    container.querySelector('form')!.reset();
    await new Promise((resolve) => setTimeout(resolve, 20));
  };

  it.each([
    ['red', '10', '20', '#144040'],
    ['text', '#0000ff', '#00ff00', '#00ff00'],
  ])('what is typed into %s stays', async (label, first, then, color) => {
    show(<Fields channel={label} />);
    await type(first, label);
    await keyboard.press('Enter');
    await reset();
    await type(then, label);
    answerNext();
    answerNext();
    expect(input(label).value).toBe(then);
    await keyboard.press('Enter');
    expect(asked.at(-1)).toBe(color);
  });

  it('a step counts from the color of the reset', async () => {
    show(<Fields channel="red" />);
    await type('10');
    await keyboard.press('Enter');
    await reset();
    input().focus();
    await keyboard.press('ArrowUp');
    expect(asked).toEqual(['#0a4040', '#404040', '#414040']);
  });

  it('digits typed into a picker’s field stay', async () => {
    show(
      <Picker first="#404040" isLate>
        <Channel />
      </Picker>,
    );
    await type('10');
    await keyboard.press('Enter');
    await reset();
    await type('20');
    answerNext();
    answerNext();
    expect(input().value).toBe('20');
  });

  it('a field that holds its own color owes nothing after one', async () => {
    function Own() {
      const { parts } = useColorField({
        defaultValue: '#404040',
        onValueChange: (next) => asked.push(next),
      });
      return (
        <form onSubmit={(event) => event.preventDefault()}>
          <input {...parts.input} data-name="text" aria-label="a" />
          <input {...parts.hiddenInput} />
        </form>
      );
    }
    show(<Own />);
    await type('#00ff00', 'text');
    await keyboard.press('Enter');
    await reset();
    await type('#404040', 'text');
    await keyboard.press('Enter');
    expect(asked).toEqual(['#00ff00', '#404040']);
  });

  it('a change after it commits once', async () => {
    show(<Fields channel="red" />);
    await type('10');
    await keyboard.press('Enter');
    answerNext();
    await reset();
    answerNext();
    commits.length = 0;
    await type('20');
    await keyboard.press('Enter');
    answerNext();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(commits).toEqual(['#144040']);
  });

  it.each([
    ['red', '10', '#0a4040', true],
    ['red', '10', '#0a4040', false],
    ['text', '#0000ff', '#0000ff', true],
    ['text', '#0000ff', '#0000ff', false],
  ])(
    'the color committed last is committed again: %s %s %s, late %s',
    async (label, typed, color, isLate) => {
      show(<Fields channel={label} />);
      const enter = async () => {
        await type(typed, label);
        await keyboard.press('Enter');
      };
      await enter();
      answerNext();
      expect(commits).toEqual([color]);
      await reset();
      if (!isLate) answerNext();
      await enter();
      for (const each of answers.splice(0)) flushSync(each);
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(commits).toEqual([color, color]);
    },
  );

  it('the reset commits nothing', async () => {
    show(<Fields channel="red" />);
    await type('10');
    await keyboard.press('Enter');
    answerNext();
    commits.length = 0;
    await reset();
    answerNext();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect([input().value, commits]).toEqual(['64', []]);
  });
});
