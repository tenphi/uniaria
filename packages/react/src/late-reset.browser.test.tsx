/**
 * What a person does right after a form's reset that the app answers late (#716),
 * in the fields that keep what is typed. `late-form.browser.test.tsx` has the
 * reset itself, for every kind of field.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAutocomplete } from './autocomplete';
import { useColorChannelField } from './color-channel-field';
import { useColorField } from './color-field';
import { useColorPicker } from './color-picker';
import { useCombobox } from './combobox';
import { useCommandList } from './command-list';
import { useOneTimeCodeField } from './one-time-code-field';
import { OwnerProvider } from './owner';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;
/** What the app holds, was asked for, and still has to answer. */
let held: unknown;
let asked: unknown[];
let answers: (() => void)[];
beforeEach(() => {
  asked = [];
  answers = [];
  container = document.body.appendChild(document.createElement('main'));
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const input = () =>
  container.querySelector<HTMLInputElement>('input:not([type=hidden])')!;
const keys = async (...all: string[]) => {
  for (const key of all) await keyboard.press(key);
};
const answer = async (count = answers.length) => {
  for (const each of answers.splice(0, count)) flushSync(each);
  await settle();
};
const reset = async () => {
  container.querySelector('form')!.reset();
  await settle();
};

interface Held<T> {
  readonly value: T;
  readonly set: (next: T) => void;
}
const show = <T,>(first: T, Field: (props: Held<T>) => ReactNode) => {
  function App() {
    const [value, setValue] = useState(first);
    held = value;
    return (
      <form onSubmit={(event) => event.preventDefault()}>
        <Field
          value={value}
          set={(next) => {
            asked.push(next);
            answers.push(() => setValue(() => next));
          }}
        />
        <button type="reset">Reset</button>
      </form>
    );
  }
  flushSync(() => root.render(<App />));
};

type Text = Held<string>;
const TextBox = ({ value, set }: Text) => {
  const { parts } = useTextField({ value, onValueChange: set });
  return <input {...parts.input} aria-label="a" />;
};
const Code = ({ value, set }: Text) => {
  const { parts } = useOneTimeCodeField({ value, onValueChange: set });
  return <input {...parts.input} aria-label="a" />;
};
const Search = ({ value, set }: Text) => {
  const { parts } = useAutocomplete({ inputValue: value, onInputChange: set });
  return <input {...parts.input} aria-label="a" />;
};
const Commands = ({ value, set }: Text) => {
  const { parts } = useCommandList({ inputValue: value, onInputChange: set });
  return <input {...parts.input} aria-label="a" />;
};
const Tags = ({ value, set }: Text) => {
  const { parts } = useTagField({
    allowsCustomValue: true,
    inputValue: value,
    onInputChange: set,
  });
  return <input {...parts.input} aria-label="a" />;
};
const Choice = ({ value, set }: Text) => {
  const { parts } = useCombobox({
    allowsCustomValue: true,
    inputValue: value,
    onInputChange: (next = '') => set(next),
  });
  return <input {...parts.input} aria-label="a" />;
};

it.each([
  ['TextField', TextBox],
  ['OneTimeCodeField', Code],
  ['Autocomplete', Search],
  ['CommandList', Commands],
  ['TagField', Tags],
  ['Combobox', Choice],
])('%s keeps what is typed as the answer comes', async (_, Field) => {
  show<string>('', Field);
  input().focus();
  await keys('1');
  await answer();
  await reset();
  expect(asked).toEqual(['1', '']);
  input().select();
  await keys('2');
  // The reset is answered, and the "2" isn't yet.
  await answer(1);
  await keys('3');
  await answer();
  expect([input().value, held]).toEqual(['23', '23']);
});

it('a text that still shows, typed again, is asked for again', async () => {
  show<string>('', TextBox);
  input().focus();
  await keys('7');
  await answer();
  await reset();
  input().select();
  await keys('7');
  expect(asked).toEqual(['7', '', '7']);
  await answer();
  expect([input().value, held]).toEqual(['7', '7']);
});

const Channel = ({ channel }: { readonly channel: string }) => {
  const { parts } = useColorChannelField({ channel });
  return <input {...parts.input} data-name={channel} />;
};
const Picker = ({ value, set }: Held<string | null>) => {
  const picker = useColorPicker({ value, onValueChange: set });
  return (
    <OwnerProvider owner={picker}>
      <div {...picker.parts.root}>
        <Channel channel="red" />
        <Channel channel="green" />
        <input {...picker.parts.hiddenInput} />
      </div>
    </OwnerProvider>
  );
};
it.each(['form.reset()', 'its button'])(
  'a channel of a picker counts from the color of a reset by %s',
  async (how) => {
    show<string | null>('#404040', Picker);
    input().focus();
    input().select();
    await keys('1', '0', 'Enter');
    await answer();
    if (how === 'form.reset()') await reset();
    else await pointer.click(container.querySelector('[type=reset]')!);
    await settle();
    container.querySelector<HTMLElement>('[data-name=green]')!.focus();
    await keys('ArrowUp');
    await answer();
    expect(asked).toEqual(['#0a4040', '#404040', '#404140']);
    expect(held).toBe('#404140');
  },
);

const Red = ({ value, set }: Held<string | null>) => {
  const { parts } = useColorChannelField({
    value,
    onValueChange: set,
    channel: 'red',
  });
  return (
    <>
      <input {...parts.input} aria-label="red" />
      <input {...parts.hiddenInput} />
    </>
  );
};
describe.each([
  ['a channel field', Red],
  ['a picker', Picker],
])('a reset that the app hasn’t taken, in %s', (_, Field) => {
  // It holds #800000, and was asked for #400000.
  const start = async () => {
    show<string | null>('#400000', Field);
    input().focus();
    input().select();
    await keys('1', '2', '8', 'Enter');
    await answer();
    await reset();
    expect([asked, held]).toEqual([['#800000', '#400000'], '#800000']);
  };
  const later = (ms: number) =>
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ms);
  // Focus never leaves the field, so nothing else ends the wait.
  const step = async () => {
    await keys('ArrowUp');
    return asked.at(-1);
  };
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('counts for a second', async () => {
    later(0);
    await start();
    later(999);
    expect(await step()).toBe('#410000');
  });

  it('was refused after that: a step counts from what shows', async () => {
    later(0);
    await start();
    later(1000);
    expect(await step()).toBe('#810000');
    // The refused one is given up.
    answers.shift();
    await answer();
    expect([held, input().value]).toEqual(['#810000', '129']);
    expect(await step()).toBe('#820000');
  });

  it('still arrives after that', async () => {
    later(0);
    await start();
    later(5000);
    await answer();
    expect([held, input().value]).toEqual(['#400000', '64']);
    expect(await step()).toBe('#410000');
  });
});

it.each([false, true])(
  'a color that is typed and not taken yet goes, the app holds it: %s',
  async (isHeld) => {
    show<string | null>('#ff0000', ({ value, set }) => {
      const { parts } = useColorField({
        ...(isHeld ? { value } : { defaultValue: '#ff0000' }),
        onValueChange: set,
      });
      return (
        <>
          <input {...parts.input} aria-label="a" />
          <input {...parts.hiddenInput} />
        </>
      );
    });
    input().focus();
    input().select();
    await keys(...'#336699');
    await reset();
    expect(input().value).toBe('#ff0000');
    input().blur();
    await settle();
    expect(asked).toEqual([]);
  },
);

/** What TagField says; it says nothing of a tag that a reset took back. */
let said: string[];
const showTags = (
  first: readonly string[],
  /** What the app makes of the tags it is asked for. */
  allow: (next: readonly string[]) => readonly string[] = (next) => next,
) => {
  said = [];
  const say = (labels: readonly string[]) => {
    said.push(labels.join());
    return labels.join();
  };
  show<readonly string[]>(first, ({ value, set }) => {
    const { parts } = useTagField({
      allowsCustomValue: true,
      value: [...value],
      onValueChange: (next) => set(allow(next)),
      addAnnouncement: say,
      removeAnnouncement: say,
    });
    return <input {...parts.input} aria-label="a" />;
  });
  input().focus();
};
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

it.each([[[]], [['pear']]])(
  'a tag that a reset overtook goes again, over %j',
  async (first: string[]) => {
    showTags(first);
    await keys('f', 'i', 'g', 'Enter');
    await reset();
    expect(asked).toEqual([[...first, 'fig'], first]);
    expect(input().value).toBe('');
    await answer(1);
    expect([held, input().value]).toEqual([[...first, 'fig'], '']);
    await answer();
    expect([held, input().value, said]).toEqual([first, '', []]);
  },
);

it('so does a pasted list that the app takes a part of', async () => {
  showTags(['pear'], (next) => next.filter((each) => each !== 'bad'));
  paste('bad,fig');
  await reset();
  expect(input().value).toBe('');
  await answer(1);
  expect([held, input().value]).toEqual([['pear', 'fig'], '']);
  await answer();
  expect([held, input().value, said]).toEqual([['pear'], '', []]);
});

it('a tag refused with a copy of the same tags is refused, and a reset ends it', async () => {
  showTags(['pear'], (next) => next.filter((each) => each !== 'bad'));
  await keys('b', 'a', 'd', 'Enter');
  await answer();
  expect([held, input().value]).toEqual([['pear'], 'bad']);
  // Its text is new text at once: the refused tag isn't asked for with it.
  await keys('g', 'e', 'Enter');
  await answer();
  expect([held, input().value]).toEqual([['pear', 'badge'], '']);
  said = [];
  await reset();
  await answer();
  expect([held, input().value, said]).toEqual([['pear'], '', []]);
});
