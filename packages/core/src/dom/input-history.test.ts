import { describe, expect, it } from 'vitest';

import type { ChangeDetails } from '../runtime';
import { createInputHistory } from './input-history';
import type { InputHistoryOptions } from './input-history';

/** A key press as `keydown()` reads it, with no field around it. */
function press(key: string, init: Partial<KeyboardEvent> = {}) {
  let isPrevented = false;
  const event = {
    key,
    target: null,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    keyCode: 0,
    ...init,
    get defaultPrevented() {
      return isPrevented || init.defaultPrevented === true;
    },
    preventDefault() {
      isPrevented = true;
    },
  };
  return event as unknown as KeyboardEvent;
}

/** A text value with the history's own edge: every key reaches it. */
function field(
  entries: () => readonly string[] | undefined,
  options: Partial<InputHistoryOptions<string>> = {},
) {
  let value = '';
  const history = createInputHistory<string>({
    entries,
    read: () => value,
    write: (next) => {
      value = next;
    },
    isAtEdge: () => true,
    ...options,
  });
  return {
    history,
    value: () => value,
    type(text: string) {
      value = text;
    },
    up: () => history.keydown(press('ArrowUp')),
    down: () => history.keydown(press('ArrowDown')),
  };
}

describe('createInputHistory', () => {
  it('ArrowUp steps back, ArrowDown forward, and past the newest brings back the draft', () => {
    const input = field(() => ['one', 'two']);
    input.type('dra');
    expect(input.up()).toBe(true);
    expect(input.value()).toBe('two');
    expect(input.up()).toBe(true);
    expect(input.value()).toBe('one');
    // Nothing older: the key is the field's.
    expect(input.up()).toBe(false);
    expect(input.value()).toBe('one');
    input.down();
    expect(input.value()).toBe('two');
    input.down();
    expect(input.value()).toBe('dra');
    expect(input.down()).toBe(false);
  });

  it('prevents the default of a key it handled, and only then', () => {
    const { history } = field(() => ['one']);
    const up = press('ArrowUp');
    expect(history.keydown(up)).toBe(true);
    expect(up.defaultPrevented).toBe(true);
    const again = press('ArrowUp');
    expect(history.keydown(again)).toBe(false);
    expect(again.defaultPrevented).toBe(false);
  });

  it('keeps edits to a value brought back while the arrows move on', () => {
    const input = field(() => ['one', 'two']);
    input.up();
    input.type('two!');
    input.up();
    input.down();
    expect(input.value()).toBe('two!');
  });

  it('starts over from the newest when the entries change, as after a send', () => {
    let entries = ['one'];
    const input = field(() => entries);
    input.up();
    input.type('two');
    entries = ['one', 'two'];
    input.type('');
    input.up();
    expect(input.value()).toBe('two');
    input.down();
    expect(input.value()).toBe('');
  });

  it('notices entries added to the same array', () => {
    const entries = ['one'];
    const input = field(() => entries);
    input.up();
    entries.push('two');
    input.type('');
    input.up();
    expect(input.value()).toBe('two');
  });

  it('reset() starts again from the newest and forgets the edits', () => {
    const input = field(() => ['one', 'two']);
    input.type('draft');
    input.up();
    input.type('two!');
    input.history.reset();
    input.type('');
    input.up();
    expect(input.value()).toBe('two');
    input.down();
    expect(input.value()).toBe('');
  });

  it('a cancelled change keeps the place and leaves the key alone', () => {
    let isRefusing = true;
    const input = field(() => ['one', 'two'], {
      write: (_value, change) => {
        if (isRefusing) change.cancel();
      },
    });
    const up = press('ArrowUp');
    expect(input.history.keydown(up)).toBe(false);
    expect(up.defaultPrevented).toBe(false);
    isRefusing = false;
    expect(input.up()).toBe(true);
  });

  describe('with a controlled value, which arrives when its owner renders', () => {
    /** An owner that renders after each key, and keeps the value while busy. */
    function controlled(entries: readonly string[]) {
      let value = '';
      let asked: string | null = null;
      const owner = { isBusy: false };
      const history = createInputHistory<string>({
        entries: () => entries,
        read: () => value,
        write: (next) => {
          asked = next;
        },
        isAtEdge: () => true,
      });
      const render = () => {
        if (asked !== null && !owner.isBusy) value = asked;
        asked = null;
      };
      const key = (name: string) => {
        const isHandled = history.keydown(press(name));
        render();
        return isHandled;
      };
      return {
        owner,
        value: () => value,
        up: () => key('ArrowUp'),
        down: () => key('ArrowDown'),
        type(text: string) {
          for (const letter of text) {
            key(letter);
            value += letter;
          }
        },
      };
    }

    it('steps on once the value arrives', () => {
      const input = controlled(['one', 'two']);
      input.up();
      expect(input.value()).toBe('two');
      input.up();
      expect(input.value()).toBe('one');
      input.down();
      input.down();
      expect(input.value()).toBe('');
    });

    it('goes back to its place when the owner kept the old value', () => {
      const input = controlled(['one', 'two']);
      input.owner.isBusy = true;
      // The key is taken, but the owner keeps ''.
      expect(input.up()).toBe(true);
      expect(input.value()).toBe('');
      input.owner.isBusy = false;
      input.type('hi');
      // 'two' isn't skipped.
      input.up();
      expect(input.value()).toBe('two');
      // 'hi' is the draft, not an edit of 'two', and nothing comes after it.
      input.down();
      expect(input.value()).toBe('hi');
      expect(input.down()).toBe(false);
      expect(input.value()).toBe('hi');
    });

    it('notices a kept value on the next arrow too', () => {
      const input = controlled(['one', 'two']);
      input.owner.isBusy = true;
      input.up();
      input.owner.isBusy = false;
      input.up();
      expect(input.value()).toBe('two');
      input.down();
      expect(input.value()).toBe('');
    });
  });

  it('gives write() the change, for a bindable, whose return it ignores', () => {
    const changes: ChangeDetails[] = [];
    // A controlled bindable's set() returns false: the value comes later.
    const set = (change: ChangeDetails) => {
      changes.push(change);
      return false;
    };
    const { history } = field(() => ['one'], {
      write: (_value, change) => set(change),
    });
    expect(history.keydown(press('ArrowUp'))).toBe(true);
    expect(changes.map((change) => change.reason)).toEqual(['navigation']);
  });

  it('leaves other keys, modifiers, an IME and keys already handled alone', () => {
    const { history, value } = field(() => ['one']);
    for (const event of [
      press('ArrowLeft'),
      press('Enter'),
      press('ArrowUp', { shiftKey: true }),
      press('ArrowUp', { altKey: true }),
      press('ArrowUp', { ctrlKey: true }),
      press('ArrowUp', { metaKey: true }),
      press('ArrowUp', { isComposing: true }),
      press('ArrowUp', { keyCode: 229 }),
      press('ArrowUp', { defaultPrevented: true }),
    ]) {
      expect(history.keydown(event)).toBe(false);
    }
    expect(value()).toBe('');
  });

  it('asks isAtEdge with the direction', () => {
    const asked: string[] = [];
    const input = field(() => ['one'], {
      isAtEdge: (direction) => {
        asked.push(direction);
        return direction === 'down';
      },
    });
    expect(input.up()).toBe(false);
    expect(input.down()).toBe(false);
    expect(asked).toEqual(['up', 'down']);
  });

  it('does nothing without entries', () => {
    const input = field(() => undefined);
    expect(input.up()).toBe(false);
    expect(input.down()).toBe(false);
  });

  it('steps through any value, such as a list of tokens', () => {
    let value: readonly string[] = [];
    const history = createInputHistory<readonly string[]>({
      entries: () => [['a', 'b']],
      read: () => value,
      write: (next) => {
        value = next;
      },
      isAtEdge: () => true,
    });
    expect(history.keydown(press('ArrowUp'))).toBe(true);
    expect(value).toEqual(['a', 'b']);
  });
});

describe('createInputHistory with getEntryKey', () => {
  interface Message {
    readonly id: string;
    readonly text: string;
  }

  /** Entries made again from `messages` on every read, as a selector does. */
  function chat(messages: Message[], getEntryKey?: (entry: Message) => string) {
    let value: Message = { id: 'draft', text: '' };
    const written: string[] = [];
    const history = createInputHistory<Message>({
      entries: () => messages.map((message) => ({ ...message })),
      read: () => value,
      write: (next) => {
        value = next;
        written.push(next.text);
      },
      isAtEdge: () => true,
      getEntryKey,
    });
    return {
      up: () => history.keydown(press('ArrowUp')),
      down: () => history.keydown(press('ArrowDown')),
      edit(text: string) {
        value = { ...value, text };
      },
      value: () => value.text,
      written,
    };
  }

  it('keeps its place when the entries are made again, and a new one doesn’t move it', () => {
    const messages = [
      { id: 'm1', text: 'one' },
      { id: 'm2', text: 'two' },
      { id: 'm3', text: 'three' },
    ];
    const keyed = chat(messages, (message) => message.id);
    keyed.up();
    keyed.up();
    messages.push({ id: 'm4', text: 'four' });
    keyed.up();
    expect(keyed.written).toEqual(['three', 'two', 'one']);
  });

  it('starts over on every read without keys, since new objects differ', () => {
    const plain = chat([
      { id: 'm1', text: 'one' },
      { id: 'm2', text: 'two' },
    ]);
    plain.up();
    plain.up();
    expect(plain.written).toEqual(['two', 'two']);
  });

  it('keeps edits and the draft on their keys', () => {
    const messages = [
      { id: 'm1', text: 'one' },
      { id: 'm2', text: 'two' },
    ];
    const keyed = chat(messages, (message) => message.id);
    keyed.edit('draft');
    keyed.up();
    keyed.edit('two!');
    keyed.up();
    // A message arrives between the two shown.
    messages.splice(1, 0, { id: 'm1b', text: 'one and a half' });
    keyed.down();
    expect(keyed.value()).toBe('one and a half');
    keyed.down();
    expect(keyed.value()).toBe('two!');
    keyed.down();
    expect(keyed.value()).toBe('draft');
  });

  it('goes back to the draft when the entry shown is gone', () => {
    const messages = [
      { id: 'm1', text: 'one' },
      { id: 'm2', text: 'two' },
    ];
    const keyed = chat(messages, (message) => message.id);
    keyed.edit('draft');
    keyed.up();
    messages.pop();
    // The place is the draft now: down has nowhere to go, up shows m1.
    expect(keyed.down()).toBe(false);
    keyed.up();
    expect(keyed.value()).toBe('one');
  });
});
