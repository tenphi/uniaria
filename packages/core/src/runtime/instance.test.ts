import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  defineBehavior,
  isOwnerDefinition,
  itemId,
  partElement,
  partMarker,
} from './define';
import type {
  ItemPartOf,
  LinkKey,
  PropsOf,
  ResetOptions,
  StateOf,
} from './define';
import type { ChangeDetails, ChangeOptions } from './change';
import { createInstance } from './instance';
import { observeChanges } from './observe';
import { bindable, event, prop } from './schema';

/** A disclosure like design decision 9's example, plus a watcher and an effect. */
const disclosure = defineBehavior({
  name: 'disclosure',
  parts: ['trigger', 'panel'],
  props: {
    isOpen: bindable(false),
    isDisabled: prop(false),
    label: prop<string | undefined>(undefined),
  },
  events: { toggle: event<{ isOpen: boolean }>() },
  setup(ctx) {
    const toggles = ctx.state(0);
    const log: string[] = [];
    ctx.watch(
      () => ctx.props.isDisabled(),
      (isDisabled, previous) =>
        log.push(`disabled ${previous} → ${isDisabled}`),
    );
    ctx.effect(() => {
      log.push('start');
      return () => log.push('stop');
    });
    const toggle = () => {
      if (ctx.props.isDisabled()) return;
      const isOpen = !ctx.props.isOpen.get();
      toggles.set(toggles.get() + 1);
      ctx.props.isOpen.set(isOpen);
      ctx.emit('toggle', { isOpen });
    };
    const setOpen = (isOpen: boolean) => ctx.props.isOpen.set(isOpen);
    return { toggle, setOpen, toggles: () => toggles.get(), log };
  },
  expose({ props, api }) {
    return {
      isOpen: props.isOpen.get(),
      isDisabled: props.isDisabled(),
      toggles: api.toggles(),
    };
  },
  connect({ props, ids, api }) {
    const isOpen = props.isOpen.get();
    return {
      trigger: {
        attrs: {
          id: ids.trigger,
          'aria-expanded': String(isOpen),
          'aria-controls': ids.panel,
          'aria-label': props.label(),
        },
        on: { click: api.toggle },
      },
      panel: {
        attrs: { id: ids.panel, hidden: isOpen ? undefined : '' },
        style: { '--toggles': String(api.toggles()) },
      },
    };
  },
});

const click = (
  instance: ReturnType<typeof createInstance<typeof disclosure>>,
) => instance.connect().trigger.on!.click!(undefined as never);

describe('defineBehavior', () => {
  it('derives props, callbacks and state types from the definition', () => {
    expectTypeOf<PropsOf<typeof disclosure>>().toEqualTypeOf<
      {
        readonly isOpen?: boolean;
        readonly isDisabled?: boolean;
        readonly label?: string | undefined;
      } & { readonly defaultOpen?: boolean } & {
        readonly onOpenChange?: (
          value: boolean,
          details: ChangeDetails,
        ) => void;
      } & { readonly onToggle?: (detail: { isOpen: boolean }) => void }
    >();
    expectTypeOf<StateOf<typeof disclosure>>().toEqualTypeOf<{
      isOpen: boolean;
      isDisabled: boolean;
      toggles: number;
    }>();
  });

  it('resolves attributes and events for adapters', () => {
    expect(disclosure.schema).toEqual({
      props: [
        {
          key: 'isOpen',
          defaultKey: 'defaultOpen',
          kind: 'bindable',
          defaultValue: false,
          type: 'boolean',
          attribute: 'default-open',
          changeEvent: 'openChange',
        },
        {
          key: 'isDisabled',
          kind: 'prop',
          defaultValue: false,
          type: 'boolean',
          attribute: 'disabled',
        },
        {
          key: 'label',
          kind: 'prop',
          defaultValue: undefined,
          type: 'string',
          attribute: 'label',
        },
      ],
      events: ['openChange', 'toggle'],
    });
  });

  it('drops predicate prefixes from derived names', () => {
    const def = defineBehavior({
      name: 'prefixes',
      parts: ['root'],
      props: {
        shouldPreventFocusOnPress: prop(false),
        hasArrow: prop(false),
        isolate: prop(false),
        isExpanded: bindable(false),
      },
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expectTypeOf<PropsOf<typeof def>>().toHaveProperty('defaultExpanded');
    expectTypeOf<PropsOf<typeof def>>().toHaveProperty('onExpandedChange');
    expect(def.schema.props.map((info) => info.attribute)).toEqual([
      'prevent-focus-on-press',
      'has-arrow',
      'isolate',
      'default-expanded',
    ]);
    expect(def.schema.events).toEqual(['expandedChange']);
  });

  it('takes a custom change event and attribute', () => {
    const def = defineBehavior({
      name: 'custom',
      parts: ['root'],
      props: {
        value: bindable(0, { event: 'valueCommit', attribute: 'initial' }),
        maxCount: prop(3, { attribute: false }),
      },
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expectTypeOf<PropsOf<typeof def>>().toHaveProperty('onValueCommit');
    expect(def.schema.events).toEqual(['valueCommit']);
    expect(def.schema.props.map((info) => info.attribute)).toEqual([
      'initial',
      false,
    ]);
  });

  it('rejects names that are not kebab-case', () => {
    expect(() =>
      defineBehavior({
        name: 'BadName',
        parts: ['root'],
        props: {},
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      }),
    ).toThrow(/kebab-case/);
  });

  it('rejects a prop that collides with a callback', () => {
    expect(() =>
      defineBehavior({
        name: 'clash',
        parts: ['root'],
        props: { onPress: prop<string | undefined>(undefined) },
        events: { press: event() },
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      }),
    ).toThrow(/defined twice/);
  });

  it('rejects an outside part that is the root or no part', () => {
    for (const part of ['root', 'missing']) {
      expect(() =>
        defineBehavior({
          name: 'overlay',
          parts: ['root', 'trigger'],
          outsideParts: [part as 'trigger'],
          props: {},
          setup: () => ({}),
          expose: () => ({}),
          connect: () => ({ root: { attrs: {} }, trigger: { attrs: {} } }),
        }),
      ).toThrow(/outside part/);
    }
  });
});

describe('createInstance', () => {
  it('connects parts with data-element and stable ids', () => {
    const instance = createInstance(disclosure, { id: 'd' });
    const { trigger, panel } = instance.connect();
    expect(trigger.attrs).toEqual({
      id: 'd-trigger',
      'aria-expanded': 'false',
      'aria-controls': 'd-panel',
      'aria-label': undefined,
      'data-element': 'Trigger',
    });
    expect(panel.attrs).toMatchObject({
      id: 'd-panel',
      hidden: '',
      'data-element': 'Panel',
    });
    expect(panel.style).toEqual({ '--toggles': '0' });
    expect(instance.ids).toEqual({ trigger: 'd-trigger', panel: 'd-panel' });
  });

  it('marks the root by data-uni, a part outside it by data-uni-part, others by data-element', () => {
    expect(partMarker('toggle-button', 'root')).toEqual([
      'data-uni',
      'toggle-button',
    ]);
    expect(partMarker('dialog', 'trigger', true)).toEqual([
      'data-uni-part',
      'dialog-trigger',
    ]);
    expect(partMarker('pop-up', 'hiddenInput', true)).toEqual([
      'data-uni-part',
      'pop-up-hidden-input',
    ]);
    expect(partMarker('pop-up', 'hiddenInput')).toEqual([
      'data-element',
      'HiddenInput',
    ]);
    expect(partElement('hiddenInput')).toBe('HiddenInput');
    const overlay = defineBehavior({
      name: 'pop-up',
      parts: ['trigger', 'root', 'hiddenInput'],
      outsideParts: ['trigger'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: ({ ids }) => ({
        trigger: { attrs: { type: 'button' } },
        root: { attrs: { id: ids.root } },
        hiddenInput: { attrs: { type: 'hidden' } },
      }),
    });
    const { trigger, root, hiddenInput } = createInstance(overlay, {
      id: 't',
    }).connect();
    expect(root.attrs).toEqual({ id: 't-root', 'data-uni': 'pop-up' });
    expect(trigger.attrs).toEqual({
      type: 'button',
      'data-uni-part': 'pop-up-trigger',
    });
    expect(hiddenInput.attrs).toEqual({
      type: 'hidden',
      'data-element': 'HiddenInput',
    });
  });

  it('generates an id when the adapter gives none', () => {
    const a = createInstance(disclosure);
    const b = createInstance(disclosure);
    expect(a.id).not.toBe(b.id);
  });

  it('never serves a stale cache inside a batch', () => {
    const instance = createInstance(disclosure);
    instance.batch(() => {
      expect(instance.getState().isOpen).toBe(false);
      instance.api.setOpen(true);
      expect(instance.getState().isOpen).toBe(true);
      expect(instance.connect().trigger.attrs['aria-expanded']).toBe('true');
    });
  });

  it('caches connect() and expose() until something changes', () => {
    const instance = createInstance(disclosure);
    expect(instance.connect()).toBe(instance.connect());
    expect(instance.getState()).toBe(instance.getState());

    const parts = instance.connect();
    const state = instance.getState();
    click(instance);
    expect(instance.connect()).not.toBe(parts);
    expect(instance.getState()).not.toBe(state);
  });

  it('returns the same state object while only internal state changes', () => {
    const counter = defineBehavior({
      name: 'counter',
      parts: ['root'],
      props: {},
      setup(ctx) {
        const internal = ctx.state(0);
        const shown = ctx.state(0);
        return { internal, shown };
      },
      expose: ({ api }) => ({ shown: api.shown.get() }),
      connect: ({ api }) => ({
        root: { attrs: { 'data-internal': String(api.internal.get()) } },
      }),
    });
    const instance = createInstance(counter);
    const state = instance.getState();
    instance.api.internal.set(1);
    expect(instance.connect().root.attrs['data-internal']).toBe('1');
    expect(instance.getState()).toBe(state);
    instance.api.shown.set(1);
    expect(instance.getState()).toEqual({ shown: 1 });
  });

  describe('bindables', () => {
    it('commits uncontrolled changes and reports them', () => {
      const onOpenChange = vi.fn();
      const instance = createInstance(disclosure, {
        props: { defaultOpen: true, onOpenChange },
      });
      expect(instance.getState().isOpen).toBe(true);

      click(instance);

      expect(instance.getState().isOpen).toBe(false);
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    });

    it('reads null as the default, unless it stands for a value of its own', () => {
      const hinted = defineBehavior({
        name: 'hinted',
        parts: ['root'],
        props: {
          plain: prop<string | null>('F8'),
          shortcut: prop<string | null>('F8', { nullAttribute: 'none' }),
        },
        setup: (ctx) => ctx.props,
        expose: ({ api }) => ({
          plain: api.plain(),
          shortcut: api.shortcut(),
        }),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(hinted, {
        props: { plain: null, shortcut: null },
      });
      expect(instance.getState()).toEqual({ plain: 'F8', shortcut: null });
      instance.setProps({ shortcut: undefined });
      instance.sync();
      expect(instance.getState()).toEqual({ plain: 'F8', shortcut: 'F8' });
    });

    it('follows its default until the first uncontrolled change', () => {
      const instance = createInstance(disclosure);
      instance.setProps({ defaultOpen: true });
      expect(instance.getState().isOpen).toBe(true);

      click(instance);
      expect(instance.getState().isOpen).toBe(false);

      instance.setProps({ defaultOpen: true, label: 'x' });
      expect(instance.getState().isOpen).toBe(false);
    });

    it('only requests controlled changes', () => {
      const onOpenChange = vi.fn();
      const instance = createInstance(disclosure, {
        props: { isOpen: false, onOpenChange },
      });

      click(instance);

      expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
      expect(instance.getState().isOpen).toBe(false);
      expect(instance.connect().trigger.attrs['aria-expanded']).toBe('false');

      instance.setProps({ isOpen: true, onOpenChange });
      instance.sync();
      expect(instance.getState().isOpen).toBe(true);
    });

    it('does not report a change to the current value', () => {
      const onOpenChange = vi.fn();
      const instance = createInstance(disclosure, { props: { onOpenChange } });
      instance.api.setOpen(false);
      expect(onOpenChange).not.toHaveBeenCalled();
      instance.api.setOpen(true);
      instance.api.setOpen(true);
      expect(onOpenChange.mock.calls.map(([value]) => value)).toEqual([true]);
    });

    it('reads its current value from outside through getValue()', () => {
      const instance = createInstance(disclosure, {
        props: { defaultOpen: true },
      });
      expectTypeOf(instance.getValue('isOpen')).toEqualTypeOf<boolean>();
      expect(instance.getValue('isOpen')).toBe(true);

      click(instance);
      expect(instance.getValue('isOpen')).toBe(false);

      instance.setProps({ defaultOpen: true, isOpen: true });
      expect(instance.getValue('isOpen')).toBe(true);
      expect(() => instance.getValue('isDisabled' as never)).toThrow(
        '"isDisabled" is not a bindable',
      );
    });

    it('goes back to its own value when the prop goes, by default', () => {
      const instance = createInstance(disclosure, {
        props: { defaultOpen: true },
      });
      click(instance);
      instance.setProps({ defaultOpen: true, isOpen: true });
      instance.setProps({ defaultOpen: true });
      expect(instance.getState().isOpen).toBe(false);
    });

    it('keeps the controlled value as its own with shouldKeepControlledValue', () => {
      const onOpenChange = vi.fn();
      const instance = createInstance(disclosure, {
        props: { isOpen: true, onOpenChange },
        shouldKeepControlledValue: true,
      });
      instance.setProps({ onOpenChange });
      instance.sync();
      expect(instance.getState().isOpen).toBe(true);
      expect(onOpenChange).not.toHaveBeenCalled();
      // Uncontrolled from now on, from the value it kept.
      click(instance);
      expect(instance.getState().isOpen).toBe(false);
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());

      // Over a value it changed itself before, too.
      instance.setProps({ isOpen: true, onOpenChange });
      instance.setProps({ onOpenChange });
      expect(instance.getState().isOpen).toBe(true);
    });

    it('still resets a kept value to its default', () => {
      const onValueChange = vi.fn();
      const field = defineBehavior({
        name: 'kept-field',
        parts: ['root'],
        props: { value: bindable('') },
        setup: (ctx) => ({ reset: () => ctx.props.value.reset() }),
        expose: ({ props }) => ({ value: props.value.get() }),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(field, {
        props: { defaultValue: 'a', value: 'b', onValueChange: onValueChange },
        shouldKeepControlledValue: true,
      });
      instance.setProps({ defaultValue: 'a', onValueChange: onValueChange });
      expect(instance.getState().value).toBe('b');
      instance.api.reset();
      expect(instance.getState().value).toBe('a');
      expect(onValueChange).toHaveBeenCalledWith('a', expect.anything());
    });
  });

  describe('bindable reset', () => {
    /** A field whose `api.reset()` calls the bindable's. */
    const resettable = defineBehavior({
      name: 'resettable',
      parts: ['root'],
      props: {
        value: bindable<readonly string[]>([]),
        text: bindable(''),
      },
      setup(ctx) {
        return {
          set: (value: readonly string[]) => ctx.props.value.set(value),
          setText: (text: string, change?: ChangeOptions) =>
            ctx.props.text.set(text, change),
          reset: (options?: ResetOptions<readonly string[]>) =>
            ctx.props.value.reset(options),
          resetText: (options?: ResetOptions<string>) =>
            ctx.props.text.reset(options),
        };
      },
      expose: ({ props }) => ({
        value: props.value.get(),
        text: props.text.get(),
      }),
      connect: () => ({ root: { attrs: {} } }),
    });

    it('follows a default set after mount, reporting nothing when unchanged', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { onTextChange },
      });
      instance.setProps({ defaultText: 'late', onTextChange });

      expect(instance.api.resetText()).toBe('late');
      expect(instance.getState().text).toBe('late');
      expect(onTextChange).not.toHaveBeenCalled();
    });

    it('puts an uncontrolled value back on its default and reports it', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { defaultText: 'a', onTextChange },
      });
      instance.api.setText('typed');
      onTextChange.mockClear();
      const version = instance.getSnapshot();

      expect(instance.api.resetText({ fallback: 'ignored' })).toBe('a');

      expect(instance.getState().text).toBe('a');
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual(['a']);
      expect(instance.getSnapshot()).toBe(version + 1);
    });

    it('follows a default set after a change, and one changed after the reset', () => {
      const instance = createInstance(resettable);
      instance.api.setText('typed');
      instance.setProps({ defaultText: 'late' });
      expect(instance.getState().text).toBe('typed');

      instance.api.resetText();
      expect(instance.getState().text).toBe('late');

      instance.setProps({ defaultText: 'later' });
      expect(instance.getState().text).toBe('later');
    });

    it('goes back to the schema default without default<Name>', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, { props: { onTextChange } });
      instance.api.setText('typed');
      onTextChange.mockClear();

      expect(instance.api.resetText()).toBe('');
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual(['']);
    });

    it('only asks a controlled value for its default, else the fallback', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { text: 'mine', onTextChange },
      });

      expect(instance.api.resetText({ fallback: 'mounted' })).toBe('mounted');
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual([
        'mounted',
      ]);
      expect(instance.getState().text).toBe('mine');

      instance.setProps({ text: 'mine', defaultText: 'default', onTextChange });
      onTextChange.mockClear();
      instance.api.resetText({ fallback: 'mounted' });
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual([
        'default',
      ]);

      instance.setProps({ text: 'mine', onTextChange });
      onTextChange.mockClear();
      instance.api.resetText();
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual(['']);
      expect(instance.getState().text).toBe('mine');
    });

    it('asks a controlled value for nothing when it is already there', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { text: 'mounted', onTextChange },
      });
      instance.api.resetText({ fallback: 'mounted' });
      expect(onTextChange).not.toHaveBeenCalled();
    });

    it('compares with isEqual, so an equal value reports nothing', () => {
      const onValueChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { value: ['a'], onValueChange },
      });
      const isEqual = (a: readonly string[], b: readonly string[]) =>
        a.join() === b.join();

      instance.api.reset({ fallback: ['a'] });
      expect(onValueChange).toHaveBeenCalledTimes(1);

      onValueChange.mockClear();
      instance.api.reset({ fallback: ['a'], isEqual });
      expect(onValueChange).not.toHaveBeenCalled();

      instance.setProps({ onValueChange });
      instance.api.set(['b']);
      instance.api.set([]);
      onValueChange.mockClear();
      instance.api.reset({ isEqual });
      expect(onValueChange).not.toHaveBeenCalled();
      // Still back on its default, so a later one applies.
      instance.setProps({ defaultValue: ['c'], onValueChange });
      expect(instance.getState().value).toEqual(['c']);
    });

    it('reads defaults through readDefault, never the value changed', () => {
      const onTextChange = vi.fn();
      const instance = createInstance(resettable, {
        props: { defaultText: ' a ', onTextChange },
      });
      const readDefault = (text: string) => text.trim();

      // The default as read is the value now, so nothing changes.
      expect(instance.api.resetText({ readDefault })).toBe('a');
      expect(onTextChange).not.toHaveBeenCalled();

      // A changed value is read as it is.
      instance.api.setText('b');
      instance.api.setText(' a ');
      onTextChange.mockClear();
      expect(instance.api.resetText({ readDefault })).toBe('a');
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual(['a']);
      expect(instance.getState().text).toBe(' a ');

      // A controlled value's default too, but not the fallback.
      instance.setProps({ text: 'x', defaultText: ' a ', onTextChange });
      onTextChange.mockClear();
      instance.api.resetText({ fallback: ' f ', readDefault });
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual(['a']);
      instance.setProps({ text: 'x', onTextChange });
      onTextChange.mockClear();
      instance.api.resetText({ fallback: ' f ', readDefault });
      expect(onTextChange.mock.calls.map(([value]) => value)).toEqual([' f ']);
    });

    it('runs beforeReport right before the change callback, and only then', () => {
      const calls: string[] = [];
      const instance = createInstance(resettable, {
        props: {
          defaultText: 'a',
          onTextChange: (text: string) => calls.push(`report ${text}`),
        },
      });
      const beforeReport = (text: string) => calls.push(`before ${text}`);

      instance.api.resetText({ beforeReport });
      expect(calls).toEqual([]);

      instance.api.setText('b');
      calls.length = 0;
      instance.api.resetText({ beforeReport });
      expect(calls).toEqual(['before a', 'report a']);
    });

    describe('while a controlled owner still has to answer (#716)', () => {
      afterEach(() => void vi.useRealTimers());
      /** An owner that holds `value`, and answers when the test says so. */
      const late = (value: string, more: Record<string, unknown> = {}) => {
        vi.useFakeTimers();
        const told: [string, string][] = [];
        const instance = createInstance(resettable, {
          props: {
            text: value,
            onTextChange: (next: string, { reason }: ChangeDetails) =>
              told.push([next, reason]),
            ...more,
          },
        });
        instance.start();
        // Read too, as an adapter does to show it.
        const answer = (text: string) => {
          instance.setProps({ ...instance.getProps(), text });
          instance.sync();
          expect(instance.getState().text).toBe(text);
        };
        const reset = () => instance.api.resetText({ fallback: 'a' });
        return { instance, told, answer, reset };
      };

      it('asks for the value the owner holds, once', () => {
        const { instance, told, reset } = late('a');
        instance.api.setText('b');
        reset();
        reset();
        expect(told).toEqual([
          ['b', 'action'],
          ['a', 'reset'],
        ]);
      });

      it.each([
        [999, 2],
        [1000, 1],
      ])('for a second: %i ms', (ms, count) => {
        const { instance, told, reset } = late('a');
        instance.api.setText('b');
        vi.advanceTimersByTime(ms);
        reset();
        expect(told).toHaveLength(count);
      });

      it('asks for nothing where the owner was told of that value last', () => {
        const { instance, told, reset } = late('a');
        instance.api.setText('b');
        instance.api.setText('a', { hasPending: true });
        reset();
        expect(told.map(([text]) => text)).toEqual(['b', 'a']);
      });

      it('asks for nothing where the owner answered, and went back itself', () => {
        const { instance, told, answer, reset } = late('a');
        instance.api.setText('b');
        answer('b');
        answer('a');
        reset();
        expect(told).toHaveLength(1);
      });

      it('asks for it while the last of several has no answer', () => {
        const { instance, told, answer, reset } = late('a');
        instance.api.setText('b');
        reset();
        instance.api.setText('b');
        answer('b');
        answer('a');
        reset();
        expect(told.map(([text]) => text)).toEqual(['b', 'a', 'b', 'a']);
      });

      it('asks for it after a render that was thrown away', () => {
        const { instance, told, reset } = late('a');
        instance.api.setText('b');
        const props = instance.getProps();
        instance.setProps({ ...props, text: 'b' });
        expect(instance.getState().text).toBe('b');
        instance.setProps(props);
        reset();
        expect(told.at(-1)).toEqual(['a', 'reset']);
      });

      it('asks for nothing where the owner answered with a limit of its own', () => {
        const { instance, told, answer, reset } = late('a');
        instance.api.setText('b');
        answer('b');
        instance.api.setText('z');
        answer('a');
        reset();
        expect(told.map(([text]) => text)).toEqual(['b', 'z']);
      });

      it('reports the change from the value that the owner was told of', () => {
        const { instance, reset } = late('a');
        const changes: unknown[] = [];
        const stop = observeChanges(({ value, previous }) =>
          changes.push([previous, value]),
        );
        instance.api.setText('b');
        reset();
        stop();
        expect(changes).toEqual([
          ['a', 'b'],
          ['b', 'a'],
        ]);
      });

      describe('an owner that makes a new array in each render', () => {
        const start = () => {
          const told: string[] = [];
          const instance = createInstance(resettable, {
            props: {
              value: ['a'],
              onValueChange: (next: readonly string[]) =>
                told.push(next.join()),
            },
          });
          instance.start();
          const render = (...value: string[]) => {
            instance.setProps({ ...instance.getProps(), value });
            instance.sync();
          };
          const reset = () =>
            instance.api.reset({
              fallback: ['a'],
              isEqual: (one, other) => one.join() === other.join(),
            });
          return { instance, told, render, reset };
        };

        it('has answered nothing by rendering what it held', () => {
          const { instance, told, render, reset } = start();
          instance.api.set(['a', 'b']);
          render('a');
          render('a');
          reset();
          expect(told).toEqual(['a,b', 'a']);
        });

        it('has answered with a copy of what it was told', () => {
          const { instance, told, render, reset } = start();
          for (const last of ['b', 'c', 'd']) instance.api.set(['a', last]);
          render('a', 'd');
          render('a');
          reset();
          expect(told).toEqual(['a,b', 'a,c', 'a,d']);
        });
      });

      it('reports the change from the value held, where that is another one', () => {
        const { instance, reset } = late('z');
        const changes: unknown[] = [];
        const stop = observeChanges(({ value, previous }) =>
          changes.push([previous, value]),
        );
        instance.api.setText('b');
        reset();
        stop();
        expect(changes).toEqual([
          ['z', 'b'],
          ['z', 'a'],
        ]);
      });

      it('compares as the component does', () => {
        const told: unknown[] = [];
        const instance = createInstance(resettable, {
          props: {
            value: ['a'],
            onValueChange: (next: unknown) => told.push(next),
          },
        });
        instance.start();
        instance.api.set(['a', 'b']);
        const same = (one: readonly string[], other: readonly string[]) =>
          one.join() === other.join();
        const options = { fallback: ['a'], isEqual: same };
        instance.api.reset(options);
        instance.api.reset({ ...options, fallback: ['a'] });
        expect(told).toEqual([['a', 'b'], ['a']]);
      });

      it('a cancelled change leaves the one before it waiting', () => {
        const told: string[] = [];
        const { instance, reset } = late('a', {
          onTextChange(next: string, details: { cancel(): void }) {
            told.push(next);
            if (next === 'c') details.cancel();
          },
        });
        instance.api.setText('c');
        reset();
        expect(told).toEqual(['c']);
        instance.api.setText('b');
        instance.api.setText('c');
        reset();
        expect(told).toEqual(['c', 'b', 'c', 'a']);
      });

      it('a cancelled reset asks again the next time', () => {
        const told: string[] = [];
        const { instance, reset } = late('a', {
          onTextChange(next: string, details: { cancel(): void }) {
            told.push(next);
            if (next === 'a') details.cancel();
          },
        });
        instance.api.setText('b');
        reset();
        reset();
        expect(told).toEqual(['b', 'a', 'a']);
      });

      it('asks for nothing after a change of an uncontrolled value', () => {
        const { instance, told, answer, reset } = late('a', {
          text: undefined,
        });
        instance.api.setText('b');
        answer('a');
        reset();
        expect(told).toHaveLength(1);
      });
    });
  });

  describe('props', () => {
    it('falls back to defaults and reads the latest props', () => {
      const instance = createInstance(disclosure);
      expect(instance.getState().isDisabled).toBe(false);
      instance.setProps({ isDisabled: true });
      expect(instance.getState().isDisabled).toBe(true);
    });

    it('stores props silently and notifies on sync', () => {
      const instance = createInstance(disclosure);
      const listener = vi.fn();
      instance.subscribe(listener);

      instance.setProps({ isDisabled: true });
      expect(listener).not.toHaveBeenCalled();

      instance.sync();
      expect(listener).toHaveBeenCalledTimes(1);

      instance.sync();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('ignores new callback identities', () => {
      const instance = createInstance(disclosure, {
        props: { onToggle: () => undefined },
      });
      const listener = vi.fn();
      instance.subscribe(listener);
      instance.setProps({ onToggle: () => undefined });
      instance.sync();
      expect(listener).not.toHaveBeenCalled();
    });

    it('calls the latest event callback', () => {
      const first = vi.fn();
      const second = vi.fn();
      const instance = createInstance(disclosure, {
        props: { onToggle: first },
      });
      instance.setProps({ onToggle: second });
      click(instance);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledWith({ isOpen: true });
    });
  });

  describe('handlers', () => {
    it('run in a batch, so one action flushes once', () => {
      const instance = createInstance(disclosure);
      const listener = vi.fn();
      instance.subscribe(listener);

      click(instance);

      expect(listener).toHaveBeenCalledTimes(1);
      expect(instance.getState()).toEqual({
        isOpen: true,
        isDisabled: false,
        toggles: 1,
      });
    });
  });

  describe('lifecycle', () => {
    it('runs effects between start and stop, idempotently', () => {
      const instance = createInstance(disclosure);
      const { log } = instance.api;

      instance.start();
      instance.start();
      instance.stop();
      instance.stop();
      instance.start();

      expect(log).toEqual(['start', 'stop', 'start']);
      expect(instance.isStarted()).toBe(true);
    });

    it('runs watchers after a flush, only while started', () => {
      const instance = createInstance(disclosure);
      const { log } = instance.api;

      instance.setProps({ isDisabled: true });
      instance.sync();
      expect(log).toEqual([]);

      instance.start();
      instance.setProps({ isDisabled: false });
      instance.sync();
      expect(log).toEqual(['start', 'disabled true → false']);

      instance.stop();
      instance.setProps({ isDisabled: true });
      instance.sync();
      instance.start();
      instance.setProps({ isDisabled: true, label: 'x' });
      instance.sync();
      expect(log).toEqual(['start', 'disabled true → false', 'stop', 'start']);
    });

    it('settles state changed by watchers before other listeners read it', () => {
      const def = defineBehavior({
        name: 'settle',
        parts: ['root'],
        props: { isDisabled: prop(false) },
        setup(ctx) {
          const isPressed = ctx.state(true);
          ctx.watch(
            () => ctx.props.isDisabled(),
            (isDisabled) => {
              if (isDisabled) isPressed.set(false);
            },
          );
          return { isPressed: () => isPressed.get() };
        },
        expose: ({ api }) => ({ isPressed: api.isPressed() }),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(def);
      instance.start();
      const seen: boolean[] = [];
      instance.subscribe(() => seen.push(instance.getState().isPressed));

      instance.setProps({ isDisabled: true });
      instance.sync();

      // No listener ever sees the press the watcher cancelled.
      expect(seen.length).toBeGreaterThan(0);
      expect(seen).not.toContain(true);
    });

    it('runs no watcher once a callback stops the instance', () => {
      const def = defineBehavior({
        name: 'removed',
        parts: ['root'],
        props: { count: prop(0) },
        events: { countChange: event<number>() },
        setup(ctx) {
          const log: string[] = [];
          // A consumer can remove the element when it hears of a change.
          ctx.watch(ctx.props.count, (count) => {
            log.push('first');
            ctx.emit('countChange', count);
          });
          ctx.watch(ctx.props.count, () => log.push('second'));
          return { log };
        },
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(def, {
        props: { onCountChange: () => instance.stop() },
      });
      instance.start();
      instance.setProps({ count: 1, onCountChange: () => instance.stop() });
      instance.sync();
      expect(instance.isStarted()).toBe(false);
      expect(instance.api.log).toEqual(['first']);
    });
  });

  describe('memo', () => {
    it('recomputes only when a dependency changes', () => {
      const compute = vi.fn((label: string | undefined) => label?.length ?? 0);
      const def = defineBehavior({
        name: 'memo',
        parts: ['root'],
        props: { label: prop<string | undefined>(undefined) },
        setup(ctx) {
          return { length: ctx.memo(() => [ctx.props.label()], compute) };
        },
        expose: ({ api }) => ({ length: api.length() }),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(def, { props: { label: 'ab' } });
      const { length } = instance.api;

      expect(length()).toBe(2);
      expect(length()).toBe(2);
      instance.setProps({ label: 'abc' });
      expect(length()).toBe(3);
      expect(compute).toHaveBeenCalledTimes(2);
    });
  });

  it('registers part elements', () => {
    const instance = createInstance(disclosure);
    const element = {};
    expect(instance.element('trigger')).toBeNull();
    instance.attach('trigger', element);
    expect(instance.element('trigger')).toBe(element);
    instance.attach('trigger', null);
    expect(instance.element('trigger')).toBeNull();
  });

  it('counts a new part element as a change while started', () => {
    const instance = createInstance(disclosure);
    const listener = vi.fn();
    instance.subscribe(listener);
    instance.attach('trigger', {});
    expect(listener).not.toHaveBeenCalled();

    instance.start();
    const element = {};
    instance.attach('trigger', element);
    expect(listener).toHaveBeenCalledTimes(1);
    instance.attach('trigger', element);
    expect(listener).toHaveBeenCalledTimes(1);
    instance.attach('trigger', null);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

/** Composes the disclosure, as a component built on another would. */
const accordionItem = defineBehavior({
  name: 'accordion-item',
  parts: ['heading', 'trigger', 'body'],
  props: {
    isExpanded: bindable(false),
    isDisabled: prop(false),
  },
  events: { toggle: event<{ isOpen: boolean }>() },
  setup(ctx) {
    const inner = ctx.use(
      disclosure,
      () => ({
        isOpen: ctx.props.isExpanded.get(),
        isDisabled: ctx.props.isDisabled(),
        onOpenChange: (isOpen) => ctx.props.isExpanded.set(isOpen),
        onToggle: (detail) => ctx.emit('toggle', detail),
      }),
      { parts: { panel: 'body' } },
    );
    return { inner };
  },
  expose({ api }) {
    return { ...api.inner.state(), isItem: true };
  },
  connect({ ids, api }) {
    const { trigger, panel } = api.inner.connect();
    return { heading: { attrs: { id: ids.heading } }, trigger, body: panel };
  },
});

describe('actions', () => {
  const panel = defineBehavior({
    name: 'panel',
    parts: ['root'],
    props: { isOpen: bindable(false) },
    actions: ['open', 'close'],
    setup(ctx) {
      const open = () => {
        ctx.props.isOpen.set(true);
      };
      const close = () => {
        ctx.props.isOpen.set(false);
      };
      return { open, close, internal: () => 'internal' };
    },
    expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
    connect: () => ({ root: { attrs: {} } }),
  });

  it('exposes only the listed members of setup(), typed', () => {
    const instance = createInstance(panel);
    expect(Object.keys(instance.actions)).toEqual(['open', 'close']);
    expectTypeOf(instance.actions).toEqualTypeOf<{
      open: () => void;
      close: () => void;
    }>();
    expectTypeOf<
      keyof ReturnType<typeof createInstance<typeof disclosure>>['actions']
    >().toEqualTypeOf<never>();
  });

  it('runs each action in a batch, so it notifies once', () => {
    const instance = createInstance(panel);
    instance.start();
    const listener = vi.fn();
    instance.subscribe(listener);
    instance.actions.open();
    expect(instance.getState().isOpen).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    instance.actions.close();
    expect(instance.getState().isOpen).toBe(false);
  });

  it('requests through the bindable when controlled', () => {
    const onOpenChange = vi.fn();
    const instance = createInstance(panel, {
      props: { isOpen: false, onOpenChange },
    });
    instance.actions.open();
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
    expect(instance.getState().isOpen).toBe(false);
  });

  it('rejects an action setup() does not return as a function', () => {
    const broken = defineBehavior({
      name: 'broken',
      parts: ['root'],
      props: {},
      actions: ['open'],
      setup: () => ({ open: 'not a function' }),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expect(() => createInstance(broken)).toThrow(
      'broken: action "open" is not a function setup() returns.',
    );
  });

  it('rejects an action named like a prop', () => {
    expect(() =>
      defineBehavior({
        name: 'clash',
        parts: ['root'],
        props: { isOpen: bindable(false) },
        actions: ['isOpen'],
        setup: () => ({ isOpen: () => undefined }),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      }),
    ).toThrow('"isOpen" is defined twice');
  });
});

describe('a definition without expose()', () => {
  /** A counter with no public state: only its parts show the count. */
  const counter = defineBehavior({
    name: 'counter',
    parts: ['root'],
    props: { step: prop(1) },
    setup(ctx) {
      const count = ctx.state(0);
      return { count, add: () => count.set(count.get() + ctx.props.step()) };
    },
    connect: ({ api }) => ({
      root: {
        attrs: { 'data-count': String(api.count.get()) },
        on: { click: api.add },
      },
    }),
  });

  it('has an empty public state, typed as none, that never changes', () => {
    const instance = createInstance(counter);
    const state = instance.getState();
    expect(state).toEqual({});
    expectTypeOf<StateOf<typeof counter>>().toEqualTypeOf<
      Readonly<Record<never, never>>
    >();
    instance.connect().root.on!.click!(undefined as never);
    expect(instance.connect().root.attrs['data-count']).toBe('1');
    // Selectors comparing by identity see no change.
    expect(instance.getState()).toBe(state);
  });

  it('composes with ctx.use(), whose state() is empty too', () => {
    const outer = defineBehavior({
      name: 'outer',
      parts: ['root'],
      props: {},
      setup: (ctx) => ({ inner: ctx.use(counter, () => ({ step: 2 })) }),
      expose: ({ api }) => ({ inner: api.inner.state() }),
      connect: ({ api }) => api.inner.connect(),
    });
    const instance = createInstance(outer);
    instance.connect().root.on!.click!(undefined as never);
    expect(instance.connect().root.attrs['data-count']).toBe('2');
    expect(instance.getState()).toEqual({ inner: {} });
  });
});

describe('ctx.use', () => {
  const clickItem = (
    instance: ReturnType<typeof createInstance<typeof accordionItem>>,
  ) => instance.connect().trigger.on!.click!(undefined as never);

  it('composes state, parts and ids, mapping renamed parts', () => {
    const instance = createInstance(accordionItem, { id: 'item' });
    expect(instance.getState()).toEqual({
      isOpen: false,
      isDisabled: false,
      toggles: 0,
      isItem: true,
    });
    const { trigger, body } = instance.connect();
    expect(trigger.attrs['aria-controls']).toBe('item-body');
    expect(trigger.attrs['data-element']).toBe('Trigger');
    // Marked as the composing component's own part, by its own name.
    expect(body.attrs).toMatchObject({
      id: 'item-body',
      hidden: '',
      'data-element': 'Body',
    });
  });

  it('reads props from the composing component on every access', () => {
    const instance = createInstance(accordionItem);
    instance.setProps({ isDisabled: true });
    clickItem(instance);
    expect(instance.getState().toggles).toBe(0);
    instance.setProps({ isDisabled: false });
    clickItem(instance);
    expect(instance.getState()).toMatchObject({ isOpen: true, toggles: 1 });
  });

  it('reports through the callbacks it was given, controlled or not', () => {
    const onToggle = vi.fn();
    const onExpandedChange = vi.fn();
    const instance = createInstance(accordionItem, {
      props: { onToggle, onExpandedChange },
    });
    clickItem(instance);
    expect(onExpandedChange).toHaveBeenCalledWith(true, expect.anything());
    expect(onToggle).toHaveBeenCalledWith({ isOpen: true });
    expect(instance.getState().isOpen).toBe(true);

    instance.setProps({ isExpanded: false, onExpandedChange });
    clickItem(instance);
    expect(onExpandedChange).toHaveBeenLastCalledWith(true, expect.anything());
    expect(instance.getState().isOpen).toBe(false);
  });

  it('shares the store, so composed changes notify and refresh parts', () => {
    const instance = createInstance(accordionItem);
    const listener = vi.fn();
    instance.subscribe(listener);
    const before = instance.connect();
    clickItem(instance);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(instance.connect()).not.toBe(before);
    expect(instance.connect().body.attrs.hidden).toBeUndefined();
  });

  it('runs composed watchers and effects with the instance lifecycle', () => {
    const instance = createInstance(accordionItem);
    const log = instance.api.inner.api.log;
    instance.start();
    instance.setProps({ isDisabled: true });
    instance.sync();
    instance.stop();
    expect(log).toEqual(['start', 'disabled false → true', 'stop']);
  });

  it('looks up composed parts on the elements they render on', () => {
    const seen: unknown[] = [];
    const probe = defineBehavior({
      name: 'probe',
      parts: ['panel'],
      props: {},
      setup(ctx) {
        return { element: () => ctx.element('panel'), ids: ctx.ids };
      },
      expose: () => ({}),
      connect: () => ({ panel: { attrs: {} } }),
    });
    const host = defineBehavior({
      name: 'host',
      parts: ['body'],
      props: {},
      setup(ctx) {
        return ctx.use(probe, () => ({}), { parts: { panel: 'body' } });
      },
      expose: () => ({}),
      connect: () => ({ body: { attrs: {} } }),
    });
    const instance = createInstance(host, { id: 'h' });
    const element = {};
    instance.attach('body', element);
    seen.push(instance.api.api.element(), instance.api.api.ids.panel);
    expect(seen).toEqual([element, 'h-body']);
  });

  it('leaves out a composed part mapped to null', () => {
    const probe = defineBehavior({
      name: 'probe',
      parts: ['panel', 'note'],
      props: {},
      setup(ctx) {
        return { element: () => ctx.element('note'), ids: ctx.ids };
      },
      expose: () => ({}),
      connect: () => ({ panel: { attrs: {} }, note: { attrs: {} } }),
    });
    const host = defineBehavior({
      name: 'host',
      parts: ['body'],
      props: {},
      setup(ctx) {
        return ctx.use(probe, () => ({}), {
          parts: { panel: 'body', note: null },
        });
      },
      expose: () => ({}),
      connect: () => ({ body: { attrs: {} } }),
    });
    const instance = createInstance(host, { id: 'h' });
    instance.attach('body', {});
    expect(instance.api.api.element()).toBeNull();
    expect(instance.api.api.ids).toEqual({
      panel: 'h-body',
      note: 'h-probe-note',
    });
  });

  it('leaves out a composed part with nowhere to go, and lists it', () => {
    const host = defineBehavior({
      name: 'host',
      parts: ['trigger'],
      props: {},
      setup(ctx) {
        return ctx.use(disclosure, () => ({}));
      },
      expose: () => ({}),
      connect: ({ api }) => ({ trigger: api.connect().trigger }),
    });
    const instance = createInstance(host, { id: 'h' });
    instance.attach('trigger', {});
    // The trigger still points at the panel's own id, which nothing renders.
    expect(instance.connect().trigger.attrs['aria-controls']).toBe(
      'h-disclosure-panel',
    );
    expect(instance.leftOutParts).toEqual([
      { composer: 'host', composed: 'disclosure', part: 'panel' },
    ]);
  });

  it('lists no part mapped to null', () => {
    const host = defineBehavior({
      name: 'host',
      parts: ['trigger'],
      props: {},
      setup(ctx) {
        return ctx.use(disclosure, () => ({}), { parts: { panel: null } });
      },
      expose: () => ({}),
      connect: () => ({ trigger: { attrs: {} } }),
    });
    expect(createInstance(host).leftOutParts).toEqual([]);
  });

  it('refuses a mapping to a part the composer doesn’t have', () => {
    const host = defineBehavior({
      name: 'host',
      parts: ['trigger'],
      props: {},
      setup(ctx) {
        return ctx.use(disclosure, () => ({}), {
          // @ts-expect-error: the host has no body
          parts: { panel: 'body' },
        });
      },
      expose: () => ({}),
      connect: () => ({ trigger: { attrs: {} } }),
    });
    expect(() => createInstance(host)).toThrow(
      'host composes disclosure, whose "panel" part has no "body" part to render on.',
    );
  });

  describe('actions', () => {
    const panel = defineBehavior({
      name: 'panel',
      parts: ['root'],
      props: { isOpen: bindable(false) },
      actions: ['open'],
      setup(ctx) {
        return {
          open: () => {
            ctx.props.isOpen.set(true);
          },
          internal: () => 'internal',
        };
      },
      expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
      connect: () => ({ root: { attrs: {} } }),
    });

    it('returns the composed definition’s actions, typed, each run in a batch', () => {
      const host = defineBehavior({
        name: 'host',
        parts: ['root'],
        props: { isOpen: bindable(false) },
        setup(ctx) {
          const inner = ctx.use(panel, () => ({
            isOpen: ctx.props.isOpen.get(),
            onOpenChange: (isOpen: boolean) => ctx.props.isOpen.set(isOpen),
          }));
          return { inner };
        },
        expose: ({ api }) => api.inner.state(),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(host);
      const { actions } = instance.api.inner;
      expect(Object.keys(actions)).toEqual(['open']);
      expectTypeOf(actions).toEqualTypeOf<{ open: () => void }>();

      instance.start();
      const listener = vi.fn();
      instance.subscribe(listener);
      actions.open();
      expect(instance.getState().isOpen).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('rejects a composed action setup() does not return as a function', () => {
      const broken = defineBehavior({
        name: 'broken',
        parts: ['root'],
        props: {},
        actions: ['open'],
        setup: () => ({ open: 'not a function' }),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      const host = defineBehavior({
        name: 'host',
        parts: ['root'],
        props: {},
        setup: (ctx) => ({ inner: ctx.use(broken, () => ({})) }),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      expect(() => createInstance(host)).toThrow(
        'broken: action "open" is not a function setup() returns.',
      );
    });
  });

  describe('reset', () => {
    /** A control whose `api.reset()` resets its own value. */
    const control = defineBehavior({
      name: 'control',
      parts: ['root'],
      props: { value: bindable('') },
      setup(ctx) {
        return {
          set: (value: string) => ctx.props.value.set(value),
          reset: () => ctx.props.value.reset({ fallback: 'mounted' }),
        };
      },
      expose: ({ props }) => ({ value: props.value.get() }),
      connect: () => ({ root: { attrs: {} } }),
    });

    it('leaves a composed, controlled value to the composer', () => {
      const onValueChange = vi.fn();
      const host = defineBehavior({
        name: 'host',
        parts: ['root'],
        props: { value: bindable('') },
        setup(ctx) {
          const inner = ctx.use(control, () => ({
            value: ctx.props.value.get(),
            onValueChange: (value: string) => {
              onValueChange(value);
              ctx.props.value.set(value);
            },
          }));
          return { inner };
        },
        expose: ({ api }) => api.inner.state(),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(host, {
        props: { defaultValue: 'default' },
      });
      instance.api.inner.api.set('typed');
      onValueChange.mockClear();

      // The value now, with nothing reported: the composer resets its own.
      expect(instance.api.inner.api.reset()).toBe('typed');
      expect(onValueChange).not.toHaveBeenCalled();
      expect(instance.getState().value).toBe('typed');
    });

    it('resets a composed value the composer leaves uncontrolled', () => {
      const onValueChange = vi.fn();
      const host = defineBehavior({
        name: 'host',
        parts: ['root'],
        props: {},
        setup(ctx) {
          const inner = ctx.use(control, () => ({
            defaultValue: 'default',
            onValueChange,
          }));
          return { inner };
        },
        expose: ({ api }) => api.inner.state(),
        connect: () => ({ root: { attrs: {} } }),
      });
      const instance = createInstance(host);
      instance.api.inner.api.set('typed');
      onValueChange.mockClear();

      expect(instance.api.inner.api.reset()).toBe('default');
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
        'default',
      ]);
      expect(instance.getState().value).toBe('default');
    });
  });
});

describe('part ids', () => {
  /** A disclosure whose panel id can come from a prop, as Field's control. */
  const named = defineBehavior({
    name: 'named',
    parts: ['trigger', 'panel'],
    itemParts: ['row'],
    props: {
      panelId: prop<string | undefined>(undefined, {
        attribute: false,
        idOf: 'panel',
      }),
    },
    setup: () => ({}),
    expose: () => ({}),
    connect: ({ ids }) => ({
      trigger: { attrs: { id: ids.trigger, 'aria-controls': ids.panel } },
      panel: { attrs: { id: ids.panel } },
    }),
    connectItem: ({ ids }, _part, key) => ({
      attrs: { id: itemId(ids.panel, 'row', key) },
    }),
  });

  it('keeps the id the consumer gave a part, and references follow it', () => {
    const instance = createInstance(named, { id: 'n' });
    instance.adoptId('panel', 'details');
    expect(instance.ids.panel).toBe('details');
    const { trigger, panel } = instance.connect();
    expect(panel.attrs.id).toBe('details');
    expect(trigger.attrs['aria-controls']).toBe('details');

    instance.adoptId('panel', undefined);
    expect(instance.ids.panel).toBe('n-panel');
    expect(instance.connect().trigger.attrs['aria-controls']).toBe('n-panel');
  });

  it("takes an idOf prop's id where the element has none, after the consumer's", () => {
    const instance = createInstance(named, {
      id: 'n',
      props: { panelId: 'more' },
    });
    expect(instance.ids).toEqual({ trigger: 'n-trigger', panel: 'more' });
    instance.adoptId('panel', 'details');
    expect(instance.ids.panel).toBe('details');
    instance.adoptId('panel', undefined);

    // The id it has anyway is not the consumer's, so the prop keeps it.
    instance.adoptId('panel', 'more');
    instance.setProps({ panelId: 'extra' });
    expect(instance.ids.panel).toBe('extra');
    instance.setProps({});
    expect(instance.ids.panel).toBe('n-panel');
  });

  it('counts a new id as a change of state, started or not', () => {
    const instance = createInstance(named, { id: 'n' });
    const listener = vi.fn();
    instance.subscribe(listener);
    const parts = instance.connect();
    instance.adoptId('trigger', 'open');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(instance.connect()).not.toBe(parts);
    expect(instance.connect().trigger.attrs.id).toBe('open');

    instance.start();
    instance.adoptId('trigger', 'show');
    expect(listener).toHaveBeenCalledTimes(2);
    instance.adoptId('trigger', 'show');
    expect(listener).toHaveBeenCalledTimes(2);
    instance.stop();
  });

  it('writes item ids made from a part id again', () => {
    const instance = createInstance(named, { id: 'n' });
    const keys = vi.fn();
    instance.subscribeItems(keys);
    expect(instance.connectItem('row', 'a').attrs.id).toBe('n-panel-row-a');
    instance.adoptId('panel', 'details');
    expect(keys).toHaveBeenCalledWith(null);
    expect(instance.connectItem('row', 'a').attrs.id).toBe('details-row-a');
  });

  it("gives a composed definition the outer part's id, after its own idOf prop", () => {
    const outer = defineBehavior({
      name: 'outer',
      parts: ['button', 'body'],
      props: {},
      setup: (ctx) =>
        ctx.use(named, () => ({ panelId: 'inner-panel' }), {
          parts: { panel: 'body', trigger: 'button' },
        }),
      expose: () => ({}),
      connect: ({ api }) => {
        const { trigger, panel } = api.connect();
        return { button: trigger, body: panel };
      },
    });
    const instance = createInstance(outer, { id: 'o' });
    expect(instance.connect().button.attrs).toMatchObject({
      id: 'o-button',
      'aria-controls': 'inner-panel',
    });
    instance.adoptId('body', 'mine');
    instance.adoptId('button', 'go');
    expect(instance.connect().button.attrs).toMatchObject({
      id: 'go',
      'aria-controls': 'mine',
    });
  });

  it('gives each level of a nested composition the id of the element it renders on', () => {
    /** Writes its root's id, as TextInput on a field's input. */
    const box = defineBehavior({
      name: 'box',
      parts: ['root'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: ({ ids }) => ({ root: { attrs: { id: ids.root } } }),
    });
    /** Renders the box on its panel, whose id a prop sets, as NumberField. */
    const middle = defineBehavior({
      name: 'middle',
      parts: ['trigger', 'panel'],
      props: {
        panelId: prop<string | undefined>(undefined, { idOf: 'panel' }),
      },
      setup: (ctx) => ({
        box: ctx.use(box, () => ({}), { parts: { root: 'panel' } }),
      }),
      expose: () => ({}),
      connect: ({ ids, api }) => ({
        trigger: { attrs: { 'aria-controls': ids.panel } },
        panel: api.box.connect().root,
      }),
    });
    /** Passes the panel's id to the middle without an idOf prop of its own. */
    const outer = defineBehavior({
      name: 'outer',
      parts: ['trigger', 'panel'],
      props: {},
      setup: (ctx) => ({
        middle: ctx.use(middle, () => ({ panelId: 'details' })),
      }),
      expose: () => ({}),
      connect: ({ api }) => api.middle.connect(),
    });
    const instance = createInstance(outer, { id: 'o' });
    expect(instance.connect().panel.attrs.id).toBe('details');
    expect(instance.connect().trigger.attrs['aria-controls']).toBe('details');
    instance.adoptId('panel', 'mine');
    expect(instance.connect().panel.attrs.id).toBe('mine');
    expect(instance.connect().trigger.attrs['aria-controls']).toBe('mine');
  });

  it("lets an instance that reads another's ids see one adopted before either started", () => {
    const labelled = defineBehavior({
      name: 'labelled',
      parts: ['root'],
      props: {},
      owner: { definition: named, attribute: 'panel' },
      setup: (ctx) => ({ panelId: () => ctx.owner(named)?.instance.ids.panel }),
      expose: () => ({}),
      connect: ({ api }) => ({
        root: { attrs: { 'aria-controls': api.panelId() } },
      }),
    });
    const target = createInstance(named, { id: 'n' });
    const reader = createInstance(labelled, { props: { owner: target } });
    expect(reader.connect().root.attrs['aria-controls']).toBe('n-panel');

    // As in React: elements attach in the commit, before effects start.
    target.adoptId('panel', 'details');
    reader.start();
    expect(reader.connect().root.attrs['aria-controls']).toBe('details');

    // Started first, the reader hears of a later one.
    target.adoptId('panel', 'more');
    expect(reader.connect().root.attrs['aria-controls']).toBe('more');
    reader.stop();
  });

  it('refuses an idOf that names no part, a part twice, or a bindable', () => {
    const base = {
      name: 'broken',
      parts: ['root', 'panel'],
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} }, panel: { attrs: {} } }),
    } as const;
    const message = 'idOf takes a plain prop and a part no other prop names';
    expect(() =>
      defineBehavior({
        ...base,
        props: { a: prop<string | undefined>(undefined, { idOf: 'nothing' }) },
      }),
    ).toThrow(message);
    expect(() =>
      defineBehavior({
        ...base,
        props: {
          a: prop<string | undefined>(undefined, { idOf: 'panel' }),
          b: prop<string | undefined>(undefined, { idOf: 'panel' }),
        },
      }),
    ).toThrow(message);
    expect(() =>
      defineBehavior({
        ...base,
        props: { a: bindable<string>('', { idOf: 'panel' }) },
      }),
    ).toThrow(message);
  });
});

describe('owner', () => {
  const group = defineBehavior({
    name: 'group',
    parts: ['root'],
    props: { value: bindable<string[]>([]) },
    setup(ctx) {
      const add = (item: string) =>
        ctx.props.value.set([...ctx.props.value.get(), item]);
      return { add };
    },
    expose: ({ props }) => ({ value: props.value.get() }),
    connect: () => ({ root: { attrs: {} } }),
  });
  const item = defineBehavior({
    name: 'item',
    parts: ['root'],
    props: { value: prop('') },
    owner: { definition: group, attribute: 'group' },
    setup(ctx) {
      const owned = () => ctx.owner(group);
      const isSelected = () =>
        owned()?.state().value.includes(ctx.props.value()) ?? false;
      return { owned, isSelected };
    },
    expose: ({ api }) => ({ isSelected: api.isSelected() }),
    connect: ({ api }) => ({
      root: { attrs: { 'data-selected': api.isSelected() ? '' : undefined } },
    }),
  });

  it('marks the owner definition', () => {
    expect(isOwnerDefinition(group)).toBe(true);
    expect(isOwnerDefinition(item)).toBe(false);
  });

  it('types the owner prop and the handle', () => {
    const owner = createInstance(group);
    expectTypeOf(owner).toMatchTypeOf<
      NonNullable<PropsOf<typeof item>['owner']>
    >();
    expectTypeOf<PropsOf<typeof group>>().not.toHaveProperty('owner');
  });

  it('reads nothing until linked, then the owner', () => {
    const owner = createInstance(group, { props: { defaultValue: ['a'] } });
    const child = createInstance(item, { props: { value: 'a' } });
    expect(child.api.owned()).toBeUndefined();
    expect(child.getState().isSelected).toBe(false);

    child.link(owner);
    child.sync();
    expect(child.owner()).toBe(owner);
    expect(child.api.owned()?.instance).toBe(owner);
    expect(child.api.owned()).toBe(child.api.owned());
    expect(child.getState().isSelected).toBe(true);
  });

  it('follows the owner while started, and stops with the instance', () => {
    const owner = createInstance(group);
    const child = createInstance(item, { props: { value: 'b' } });
    child.link(owner);
    child.sync();
    child.start();
    const listener = vi.fn();
    child.subscribe(listener);

    owner.api.add('b');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(child.connect().root.attrs['data-selected']).toBe('');

    child.stop();
    owner.api.add('c');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('reads the owner’s new props before it syncs, as a render does', () => {
    const owner = createInstance(group, { props: { value: ['a'] } });
    const child = createInstance(item, { props: { value: 'a' } });
    child.link(owner);
    child.sync();
    child.start();
    expect(child.connect().root.attrs['data-selected']).toBe('');
    expect(child.getState().isSelected).toBe(true);

    // A parent's render sets the owner's props, then renders the child,
    // before either syncs.
    owner.setProps({ value: [] });
    expect(child.connect().root.attrs['data-selected']).toBeUndefined();
    expect(child.getState().isSelected).toBe(false);
    const cached = child.connect();
    expect(child.connect()).toBe(cached);
  });

  it('prefers the owner prop to the link, and unlinks', () => {
    const linked = createInstance(group);
    const explicit = createInstance(group, { props: { defaultValue: ['a'] } });
    const child = createInstance(item, { props: { value: 'a' } });
    child.start();
    child.link(linked);
    child.sync();
    expect(child.getState().isSelected).toBe(false);

    child.setProps({ value: 'a', owner: explicit });
    child.sync();
    expect(child.owner()).toBe(explicit);
    expect(child.getState().isSelected).toBe(true);
    const listener = vi.fn();
    child.subscribe(listener);
    linked.api.add('x');
    expect(listener).not.toHaveBeenCalled();
    explicit.api.add('y');
    expect(listener).toHaveBeenCalledTimes(1);

    child.setProps({ value: 'a' });
    child.link(undefined);
    child.sync();
    expect(child.owner()).toBeUndefined();
    expect(child.getState().isSelected).toBe(false);
  });

  it('returns nothing for another definition', () => {
    const other = defineBehavior({
      name: 'other',
      parts: ['root'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    const child = createInstance(item);
    child.link(createInstance(other) as never);
    expect(child.api.owned()).toBeUndefined();
  });
});

describe('links', () => {
  interface HintApi {
    text(): string;
    setText(text: string): void;
  }
  const hintLink: LinkKey<'hint', HintApi> = { name: 'hint' };
  const hint = defineBehavior({
    name: 'hint',
    parts: ['root'],
    props: { text: prop('') },
    provides: [hintLink],
    setup(ctx): HintApi {
      const override = ctx.state<string | undefined>(undefined);
      return {
        text: () => override.get() ?? ctx.props.text(),
        setText: override.set,
      };
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
  });
  const button = defineBehavior({
    name: 'button',
    parts: ['root'],
    props: {},
    links: [hintLink],
    setup(ctx) {
      const linked = () => ctx.link(hintLink);
      return { linked, text: () => linked()?.api.text() };
    },
    expose: ({ api }) => ({ text: api.text() }),
    connect: ({ api }) => ({
      root: { attrs: { title: api.text() } },
    }),
  });

  it('marks a definition that provides a link, and reserves the prop', () => {
    expect(isOwnerDefinition(hint)).toBe(true);
    expect(isOwnerDefinition(button)).toBe(false);
    expect(() =>
      defineBehavior({
        name: 'clash',
        parts: ['root'],
        props: { hint: prop('') },
        links: [hintLink],
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      }),
    ).toThrow(/"hint" is defined twice/);
  });

  it('types the link prop and the handle', () => {
    expectTypeOf(createInstance(hint)).toMatchTypeOf<
      NonNullable<PropsOf<typeof button>['hint']>
    >();
    expectTypeOf<PropsOf<typeof hint>>().not.toHaveProperty('hint');
    const child = createInstance(button);
    expectTypeOf(child.api.linked()?.api).toEqualTypeOf<HintApi | undefined>();
  });

  it('reads the link prop, else the adapter’s link, and follows it while started', () => {
    const linked = createInstance(hint, { props: { text: 'Linked' } });
    const explicit = createInstance(hint, { props: { text: 'Explicit' } });
    const child = createInstance(button);
    expect(child.getState().text).toBeUndefined();

    child.link(linked, hintLink);
    child.sync();
    child.start();
    expect(child.linked(hintLink)).toBe(linked);
    expect(child.owner()).toBeUndefined();
    expect(child.connect().root.attrs.title).toBe('Linked');
    const listener = vi.fn();
    child.subscribe(listener);
    linked.api.setText('Changed');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(child.getState().text).toBe('Changed');

    child.setProps({ hint: explicit });
    child.sync();
    expect(child.api.linked()?.instance).toBe(explicit);
    linked.api.setText('Ignored');
    expect(listener).toHaveBeenCalledTimes(2);
    explicit.api.setText('Followed');
    expect(listener).toHaveBeenCalledTimes(3);

    child.setProps({});
    child.link(undefined, hintLink);
    child.sync();
    expect(child.api.linked()).toBeUndefined();
    child.stop();
  });

  it('compares what a selector follows afresh after a new link or a restart', () => {
    const follower = defineBehavior({
      name: 'follower',
      parts: ['root'],
      props: {},
      links: [hintLink],
      setup: (ctx) => ({
        text: () => ctx.link(hintLink, (api) => api.text())?.api.text(),
      }),
      expose: ({ api }) => ({ text: api.text() }),
      connect: ({ api }) => ({ root: { attrs: { title: api.text() } } }),
    });
    const first = createInstance(hint, { props: { text: 'One' } });
    const second = createInstance(hint, { props: { text: 'Two' } });
    const child = createInstance(follower, { props: { hint: first } });
    child.start();
    expect(child.connect().root.attrs.title).toBe('One');
    first.api.setText('Same');
    expect(child.connect().root.attrs.title).toBe('Same');

    // Another instance selecting what the last one did is still a change.
    child.setProps({ hint: second });
    child.sync();
    expect(child.connect().root.attrs.title).toBe('Two');
    second.api.setText('Same');
    expect(child.connect().root.attrs.title).toBe('Same');

    // So is a change back to what it selected before a stop.
    second.api.setText('Before');
    child.stop();
    second.api.setText('While stopped');
    child.start();
    expect(child.connect().root.attrs.title).toBe('While stopped');
    second.api.setText('Before');
    expect(child.connect().root.attrs.title).toBe('Before');
    child.stop();
  });

  it('returns nothing for an instance that doesn’t provide the link', () => {
    const child = createInstance(button);
    child.setProps({ hint: createInstance(button) });
    child.sync();
    expect(child.api.linked()).toBeUndefined();
  });

  describe('in composed definitions', () => {
    /** Composes the button, passing its hint on when asked. */
    const card = (shouldPassOn: boolean) =>
      defineBehavior({
        name: 'card',
        parts: ['root'],
        props: {},
        links: [hintLink],
        setup(ctx) {
          const inner = ctx.use(
            button,
            () => ({}),
            shouldPassOn ? { links: [hintLink] } : {},
          );
          return { inner, own: () => ctx.link(hintLink) };
        },
        expose: () => ({}),
        connect: ({ api }) => api.inner.connect(),
      });

    it('reads none it isn’t passed', () => {
      const linked = createInstance(hint, { props: { text: 'Linked' } });
      const instance = createInstance(card(false), { props: { hint: linked } });
      expect(instance.api.inner.api.linked()).toBeUndefined();
      expect(instance.api.own()?.instance).toBe(linked);
    });

    it('passes a link on in every instance, not only the first', () => {
      const linked = createInstance(hint, { props: { text: 'Linked' } });
      const definition = card(true);
      createInstance(definition, { props: { hint: linked } });
      const second = createInstance(definition, { props: { hint: linked } });
      expect(second.api.inner.api.linked()?.instance).toBe(linked);
      expect(second.api.own()).toBeUndefined();
    });

    it('reads a link passed on, which the composer reads no more', () => {
      const linked = createInstance(hint, { props: { text: 'Linked' } });
      const instance = createInstance(card(true), { props: { hint: linked } });
      expect(instance.api.inner.api.linked()?.instance).toBe(linked);
      expect(instance.api.own()).toBeUndefined();

      // Followed through the composer while started.
      instance.start();
      const listener = vi.fn();
      instance.subscribe(listener);
      linked.api.setText('Changed');
      expect(listener).toHaveBeenCalledTimes(1);
      expect(instance.connect().root.attrs.title).toBe('Changed');
    });

    it('refuses a link the composer or the composed definition doesn’t take', () => {
      const plain = defineBehavior({
        name: 'plain',
        parts: ['root'],
        props: {},
        setup: (ctx) => ({
          inner: ctx.use(button, () => ({}), { links: [hintLink] }),
        }),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      expect(() => createInstance(plain)).toThrow(
        'plain passes the "hint" link to button, but only a link both take can be passed on.',
      );
      const box = defineBehavior({
        name: 'box',
        parts: ['root'],
        props: {},
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      const wrapper = defineBehavior({
        name: 'wrapper',
        parts: ['root'],
        props: {},
        links: [hintLink],
        setup: (ctx) => ({
          // @ts-expect-error: box takes no hint
          inner: ctx.use(box, () => ({}), { links: [hintLink] }),
        }),
        expose: () => ({}),
        connect: () => ({ root: { attrs: {} } }),
      });
      expect(() => createInstance(wrapper)).toThrow(
        'wrapper passes the "hint" link to box, but only a link both take can be passed on.',
      );
    });
  });
});

/** Rows keyed by item, one active, as a listbox's options are. */
const rows = defineBehavior({
  name: 'rows',
  parts: ['root'],
  itemParts: ['row', 'rowLabel'],
  props: { tone: prop('plain') },
  setup(ctx) {
    const active = ctx.state<string | null>(null);
    const computed: string[] = [];
    const activate = (key: string) => {
      const previous = active.get();
      active.set(key);
      ctx.invalidateItems(previous === null ? [key] : [previous, key]);
    };
    return {
      active: () => active.get(),
      activate,
      refresh: (keys?: string[]) => ctx.invalidateItems(keys),
      computed,
      label: (key: string) => ctx.itemElement('rowLabel', key),
    };
  },
  expose: ({ api }) => ({ active: api.active() }),
  connect: ({ ids }) => ({ root: { attrs: { id: ids.root } } }),
  connectItem({ props, api }, part, key) {
    api.computed.push(`${part}:${key}`);
    if (part === 'rowLabel') return { attrs: { id: itemId('r', part, key) } };
    return {
      attrs: {
        'data-active': api.active() === key ? '' : undefined,
        'data-tone': props.tone(),
        'aria-labelledby': api.label(key)
          ? itemId('r', 'rowLabel', key)
          : undefined,
      },
      on: { click: () => api.activate(key) },
    };
  },
});

describe('item parts', () => {
  it('types item parts, and refuses item parts without connectItem or named twice', () => {
    expectTypeOf<ItemPartOf<typeof rows>>().toEqualTypeOf<'row' | 'rowLabel'>();
    expectTypeOf<ItemPartOf<typeof disclosure>>().toEqualTypeOf<never>();
    const base = {
      name: 'broken',
      parts: ['root'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    } as const;
    expect(() => defineBehavior({ ...base, itemParts: ['row'] })).toThrow(
      'item parts need connectItem()',
    );
    expect(() =>
      defineBehavior({
        ...base,
        itemParts: ['root'],
        connectItem: () => ({ attrs: {} }),
      }),
    ).toThrow('"root" is both a part and an item part');
  });

  it('makes item ids that never collide or hold whitespace', () => {
    expect(itemId('list', 'option', 'apple')).toBe('list-option-apple');
    expect(itemId('list', 'option', 'a b')).toBe('list-option-a%20b');
    expect(itemId('list', 'option', 'a%20b')).toBe('list-option-a%2520b');
  });

  it('connects an item part with data-element, cached per part and key', () => {
    const instance = createInstance(rows);
    const row = instance.connectItem('row', 'a');
    expect(row.attrs).toMatchObject({
      'data-element': 'Row',
      'data-tone': 'plain',
    });
    expect(instance.connectItem('row', 'a')).toBe(row);
    expect(instance.connectItem('row', 'b')).not.toBe(row);
    expect(instance.api.computed).toEqual(['row:a', 'row:b']);
    expect(instance.connectItem('rowLabel', 'a').attrs).toMatchObject({
      'data-element': 'RowLabel',
    });
  });

  it('recomputes only the keys a definition invalidates', () => {
    const instance = createInstance(rows);
    const a = instance.connectItem('row', 'a');
    const b = instance.connectItem('row', 'b');
    const c = instance.connectItem('row', 'c');
    instance.api.computed.length = 0;

    a.on!.click!(undefined as never);
    expect(instance.connectItem('row', 'a')).not.toBe(a);
    expect(instance.connectItem('row', 'a').attrs['data-active']).toBe('');
    expect(instance.connectItem('row', 'b')).toBe(b);
    instance.connectItem('row', 'b').on!.click!(undefined as never);
    expect(instance.connectItem('row', 'a').attrs['data-active']).toBe(
      undefined,
    );
    expect(instance.connectItem('row', 'b').attrs['data-active']).toBe('');
    expect(instance.connectItem('row', 'c')).toBe(c);
    expect(instance.api.computed).toEqual(['row:a', 'row:a', 'row:b']);
  });

  it("hands an item's key to its handlers, one set for them all", () => {
    const shared = defineBehavior({
      name: 'shared',
      parts: ['root'],
      itemParts: ['row'],
      props: {},
      setup(ctx) {
        const active = ctx.state<string | null>(null);
        ctx.watch(active.get, () => ctx.invalidateItems());
        const clicks: unknown[] = [];
        const on = {
          click(event: never, key: string) {
            clicks.push([event, key]);
            active.set(key);
          },
        };
        return { active: active.get, on, clicks };
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
      connectItem: ({ api }, _part, key) => ({
        attrs: { 'data-active': api.active() === key ? '' : undefined },
        on: api.on,
      }),
    });
    // Composed, the outer definition passes on what it gets.
    const outer = defineBehavior({
      name: 'outer',
      parts: ['root'],
      itemParts: ['row'],
      props: {},
      setup: (ctx) => ({ inner: ctx.use(shared, () => ({})) }),
      expose: () => ({}),
      connect: ({ api }) => ({ root: api.inner.connect().root }),
      connectItem: ({ api }, part, key) => api.inner.connectItem(part, key),
    });
    for (const definition of [shared, outer]) {
      const instance = createInstance(definition);
      instance.start();
      const { clicks } =
        'inner' in instance.api ? instance.api.inner.api : instance.api;
      const a = instance.connectItem('row', 'a');
      const b = instance.connectItem('row', 'b');
      const event = {} as never;
      b.on!.click!(event);
      a.on!.click!(event);
      expect(clicks).toEqual([
        [event, 'b'],
        [event, 'a'],
      ]);
      // Written again, an item keeps its wrapped handlers.
      const next = instance.connectItem('row', 'a');
      expect(next.attrs['data-active']).toBe('');
      expect(next.on).toBe(a.on);
    }
  });

  it('hands the key that part props name to their handlers', () => {
    const list = defineBehavior({
      name: 'list',
      parts: ['root'],
      props: {},
      setup() {
        const clicks: string[] = [];
        const on = {
          click: (_event: never, key: string) => void clicks.push(key),
        };
        return { clicks, itemProps: (key: string) => ({ key, attrs: {}, on }) };
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    // An item of the list, with a part of its own and an item part.
    const item = defineBehavior({
      name: 'item',
      parts: ['root'],
      itemParts: ['row'],
      owner: { definition: list, attribute: 'list' },
      props: { value: prop('') },
      setup: (ctx) => ({ list: () => ctx.owner(list)!.api }),
      expose: () => ({}),
      connect: ({ props, api }) => ({
        root: api.list().itemProps(props.value()),
      }),
      connectItem: ({ api }) => api.list().itemProps('named'),
    });
    const owner = createInstance(list);
    const child = createInstance(item, { props: { value: 'a' } });
    child.link(owner as never);
    const event = {} as never;
    const { on, ...rest } = child.connect().root;
    expect(rest).toEqual({ attrs: { 'data-uni': 'item' } });
    on!.click!(event);
    child.setProps({ value: 'b' });
    child.connect().root.on!.click!(event);
    child.connectItem('row', 'own').on!.click!(event);
    expect(owner.api.clicks).toEqual(['a', 'b', 'named']);
  });

  it('recomputes every item when props change', () => {
    const instance = createInstance(rows, { props: { tone: 'plain' } });
    const a = instance.connectItem('row', 'a');
    instance.setProps({ tone: 'plain' });
    expect(instance.connectItem('row', 'a')).toBe(a);
    instance.setProps({ tone: 'loud' });
    expect(instance.connectItem('row', 'a').attrs['data-tone']).toBe('loud');
  });

  it('has the items of watchItems() written again, also for a change while it was stopped', () => {
    const seen: string[] = [];
    const list = defineBehavior({
      name: 'list',
      parts: ['root'],
      itemParts: ['row'],
      props: {},
      setup(ctx) {
        const hovered = ctx.state<string | null>(null);
        const isBusy = ctx.state(false);
        const other = ctx.state(0);
        ctx.watch(hovered.get, (key) => seen.push(`hovered ${key}`));
        ctx.watch(other.get, (value) => seen.push(`other ${value}`));
        ctx.watchItems(hovered.get, (next, previous) =>
          [next, previous].filter((key) => key !== null),
        );
        ctx.watchItems(isBusy.get);
        return { hovered, isBusy, other };
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
      connectItem: ({ api }, _part, key) => ({
        attrs: { 'data-hovered': api.hovered.get() === key ? '' : undefined },
      }),
    });
    const instance = createInstance(list);
    const { hovered, isBusy, other } = instance.api;
    const reported: (readonly string[] | null)[] = [];
    instance.subscribeItems((keys) => reported.push(keys));
    const isHovered = (key: string) =>
      instance.connectItem('row', key).attrs['data-hovered'] === '';
    /** What a restart has written, with `change` made while stopped. */
    const restart = (change?: () => void) => {
      reported.length = 0;
      seen.length = 0;
      instance.stop();
      change?.();
      instance.start();
      return [...reported];
    };

    // Set before the first start: nothing shows an older state.
    hovered.set('a');
    instance.start();
    expect(reported).toEqual([]);
    hovered.set('b');
    expect(reported).toEqual([['b', 'a']]);
    expect(isHovered('b')).toBe(true);
    isBusy.set(true);
    expect(reported).toEqual([['b', 'a'], null]);

    // Nothing changed, or nothing that items show.
    expect(restart()).toEqual([]);
    expect(restart(() => other.set(1))).toEqual([]);
    expect(restart(() => hovered.set(null))).toEqual([['b']]);
    expect(isHovered('b')).toBe(false);
    expect(restart(() => isBusy.set(false))).toEqual([null]);
    // A plain watcher reports changes as they happen, and these are over.
    expect(seen).toEqual([]);
    other.set(2);
    expect(seen).toEqual(['other 2']);
    instance.stop();
  });

  it('reports invalidated keys, and flushes without changing state', () => {
    const instance = createInstance(rows);
    const reported: (readonly string[] | null)[] = [];
    instance.subscribeItems((keys) => reported.push(keys));
    const listener = vi.fn();
    instance.subscribe(listener);
    const state = instance.getState();
    const connected = instance.connect();

    instance.start();
    instance.api.refresh(['a', 'b']);
    expect(reported).toEqual([['a', 'b']]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(instance.getState()).toBe(state);
    expect(instance.connect()).toBe(connected);
    instance.api.refresh([]);
    expect(listener).toHaveBeenCalledTimes(1);
    instance.api.refresh();
    expect(reported).toEqual([['a', 'b'], null]);

    instance.setProps({ tone: 'loud' });
    expect(reported.at(-1)).toBeNull();
    expect(reported).toHaveLength(3);
    instance.stop();
  });

  it('registers item elements, and rewrites the key an item part attaches to', () => {
    const instance = createInstance(rows);
    const reported: (readonly string[] | null)[] = [];
    instance.subscribeItems((keys) => reported.push(keys));
    const row = instance.connectItem('row', 'a');
    expect(row.attrs['aria-labelledby']).toBeUndefined();

    const label = {};
    instance.attachItem('rowLabel', 'a', label);
    expect(instance.itemElement('rowLabel', 'a')).toBe(label);
    expect(instance.itemElement('rowLabel', 'b')).toBeNull();
    expect(reported).toEqual([['a']]);
    expect(instance.connectItem('row', 'a').attrs['aria-labelledby']).toBe(
      'r-rowLabel-a',
    );

    instance.attachItem('rowLabel', 'a', label);
    expect(reported).toHaveLength(1);
    instance.attachItem('rowLabel', 'a', null);
    expect(instance.itemElement('rowLabel', 'a')).toBeNull();
    expect(instance.connectItem('row', 'a').attrs['aria-labelledby']).toBe(
      undefined,
    );
  });

  it('notifies for an attached item element only while started', () => {
    const instance = createInstance(rows);
    const listener = vi.fn();
    instance.subscribe(listener);
    instance.attachItem('row', 'a', {});
    expect(listener).not.toHaveBeenCalled();
    instance.start();
    instance.attachItem('row', 'b', {});
    expect(listener).toHaveBeenCalledTimes(1);
    instance.stop();
  });

  it('re-runs connect() and expose() when an item element attaches or detaches while started', () => {
    const expose = vi.fn(rows.expose);
    const instance = createInstance({ ...rows, expose });
    instance.start();
    const connected = instance.connect();
    instance.getState();
    expose.mockClear();
    instance.attachItem('row', 'a', {});
    const attached = instance.connect();
    expect(attached).not.toBe(connected);
    instance.getState();
    expect(expose).toHaveBeenCalledOnce();
    instance.attachItem('row', 'a', null);
    expect(instance.connect()).not.toBe(attached);
    instance.stop();
  });

  it('runs item effects for each element as it attaches, and cleans up as it detaches or the instance stops', () => {
    const log: string[] = [];
    const tracked = defineBehavior({
      name: 'tracked',
      parts: ['root'],
      itemParts: ['row'],
      props: {},
      setup(ctx) {
        ctx.itemEffect('row', (key, element) => {
          log.push(`on ${key} ${String(element)}`);
          return () => log.push(`off ${key} ${String(element)}`);
        });
        return {};
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
      connectItem: () => ({ attrs: {} }),
    });
    const instance = createInstance(tracked);
    instance.attachItem('row', 'a', 'A');
    expect(log).toEqual([]);
    instance.start();
    expect(log).toEqual(['on a A']);
    instance.attachItem('row', 'b', 'B');
    instance.attachItem('row', 'a', 'A2');
    instance.attachItem('row', 'b', null);
    expect(log).toEqual(['on a A', 'on b B', 'off a A', 'on a A2', 'off b B']);
    log.length = 0;
    instance.stop();
    expect(log).toEqual(['off a A2']);
    instance.attachItem('row', 'c', 'C');
    expect(log).toEqual(['off a A2']);
  });

  it('drops a key’s cached props once no part renders it', () => {
    const instance = createInstance(rows);
    instance.attachItem('row', 'a', {});
    const row = instance.connectItem('row', 'a');
    expect(instance.connectItem('row', 'a')).toBe(row);
    instance.attachItem('row', 'a', null);
    instance.api.computed.length = 0;
    instance.connectItem('row', 'a');
    expect(instance.api.computed).toEqual(['row:a']);
  });

  it('forwards connectItem through ctx.use', () => {
    const outer = defineBehavior({
      name: 'outer',
      parts: ['root'],
      itemParts: ['row', 'rowLabel'],
      props: {},
      setup: (ctx) => ({ inner: ctx.use(rows, () => ({ tone: 'quiet' })) }),
      expose: () => ({}),
      connect: ({ api }) => api.inner.connect(),
      connectItem: ({ api }, part, key) => api.inner.connectItem(part, key),
    });
    const instance = createInstance(outer);
    expect(instance.connectItem('row', 'a').attrs).toMatchObject({
      'data-element': 'Row',
      'data-tone': 'quiet',
    });
    expect(instance.connect().root.attrs['data-uni']).toBe('outer');
  });
});
