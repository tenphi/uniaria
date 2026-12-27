/**
 * What a person typed or ticked in the server's HTML before Vue hydrated it
 * (#518), as in React (`packages/react/src/early-input.browser.test.tsx`).
 */

import { releaseInput } from '@uniaria/testing/browser';
import type { App, VNode, VNodeChild } from 'vue';
import {
  createApp,
  createSSRApp,
  defineComponent,
  h,
  ref,
  vModelText,
  withDirectives,
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, describe, expect, it } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useColorArea } from './color-area';
import { useField } from './field';
import { useForm } from './form';
import { useNumberField } from './number-field';
import { useOneTimeCodeField } from './one-time-code-field';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useSlider } from './slider';
import { useTextField } from './text-field';

let app: App | undefined;

const pageLanguage = document.documentElement.lang;
afterEach(async () => {
  document.documentElement.lang = pageLanguage;
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

/** The server's HTML, which `before` uses as a person does, then hydrated. */
async function hydrate(
  setup: () => () => VNodeChild,
  before: (input: HTMLInputElement) => void,
): Promise<HTMLInputElement> {
  const Root = defineComponent({ setup });
  const container = document.createElement('div');
  container.innerHTML = await renderToString(createSSRApp(Root));
  document.body.append(container);
  const input = container.querySelector<HTMLInputElement>('input, textarea')!;
  before(input);
  app = createSSRApp(Root);
  app.mount(container);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return input;
}

/** Types as before a script runs: nothing hears an event. */
const type = (text: string) => (input: HTMLInputElement) => {
  input.focus();
  input.setRangeText(text, 0, input.value.length, 'end');
};

it.each(['input', 'textarea'])(
  'keeps the text typed into an %s, and reports it once',
  async (tag) => {
    const changes: string[] = [];
    const input = await hydrate(() => {
      const { parts } = useTextField({
        defaultValue: 'Ann',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Name'),
          h(tag, parts.input),
        ]);
    }, type('Anna'));
    expect(input.value).toBe('Anna');
    expect(changes).toEqual(['Anna']);
  },
);

it('commits a number typed and left', async () => {
  const changes: (number | null)[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useNumberField({
        locale: 'en-US',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Amount'),
          h('input', parts.input),
        ]);
    },
    (field) => {
      type('1234')(field);
      field.blur();
    },
  );
  expect(input.value).toBe('1,234');
  expect(changes).toEqual([1234]);
});

it('keeps a tick', async () => {
  const changes: boolean[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useCheckbox({
        onSelectedChange: (isSelected) => changes.push(isSelected),
      });
      return () =>
        h('label', parts.root, [
          h('input', parts.input),
          h('span', parts.label, 'Terms'),
        ]);
    },
    (field) => field.click(),
  );
  expect(input.checked).toBe(true);
  expect(changes).toEqual([true]);
});

it.each([
  ['keeps a slider that was moved', 10, 1244.5, 1],
  ['leaves one nobody moved, past the native 100', 0, 1234.5, 0],
])('%s', async (_name, steps, expected, times) => {
  const changes: unknown[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useSlider({
        defaultValue: 1234.5,
        maxValue: 2000,
        step: 0.5,
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('span', parts.label, 'Price'),
          h('div', parts.track, [
            h('div', parts.thumb, [h('input', parts.input)]),
          ]),
        ]);
    },
    (range) => {
      if (steps > 0) range.stepUp(steps * 2);
    },
  );
  expect(Number(input.value)).toBe(expected);
  expect(changes).toEqual(Array.from({ length: times }, () => expected));
});

const boxes = () => [...document.querySelectorAll('input')];

it("keeps a radio picked after the default's", async () => {
  const changes: unknown[] = [];
  const Plan = defineComponent({
    props: { value: { type: String, required: true } },
    setup(props) {
      const { parts } = useRadio({ value: props.value });
      return () =>
        h('label', parts.root, [
          h('input', parts.input),
          h('span', parts.label, props.value),
        ]);
    },
  });
  await hydrate(
    () => {
      const { parts } = useRadioGroup({
        defaultValue: 'free',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('span', parts.label, 'Plan'),
          ...['free', 'team', 'pro'].map((value) => h(Plan, { value })),
        ]);
    },
    () => boxes()[2]!.click(),
  );
  expect(boxes().map((radio) => radio.checked)).toEqual([false, false, true]);
  expect(changes).toEqual(['pro']);
});

it('asks the owner of a group once for all ticks', async () => {
  const changes: unknown[] = [];
  const Color = defineComponent({
    props: { value: { type: String, required: true } },
    setup(props) {
      const { parts } = useCheckbox({ value: props.value });
      return () =>
        h('label', parts.root, [
          h('input', parts.input),
          h('span', parts.label, props.value),
        ]);
    },
  });
  await hydrate(
    () => {
      const value = ref<readonly string[]>(['red']);
      const { parts } = useCheckboxGroup(() => ({
        value: value.value,
        onValueChange: (next: readonly string[]) => {
          changes.push(next);
          value.value = next;
        },
      }));
      return () =>
        h('div', parts.root, [
          h('span', parts.label, 'Colors'),
          ...['red', 'blue', 'green'].map((key) => h(Color, { value: key })),
        ]);
    },
    () => {
      for (const box of boxes()) box.click();
    },
  );
  expect(boxes().map((box) => box.checked)).toEqual([false, true, true]);
  expect(changes).toEqual([['blue', 'green']]);
});

describe('a native control in a Field', () => {
  const changes: unknown[] = [];
  const Country =
    (own: Record<string, unknown> = {}, tag = 'select') =>
    (): (() => VNode) => {
      changes.length = 0;
      const { parts } = useField({
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Country'),
          h(
            tag,
            { ...parts.control, ...own },
            tag === 'select'
              ? ['de', 'fr'].map((key) => h('option', { value: key }, key))
              : undefined,
          ),
          h('input', { hidden: true }),
        ]);
    };

  it('reports what a person picked', async () => {
    await hydrate(Country(), () => {
      document.querySelector('select')!.value = 'fr';
    });
    expect(document.querySelector('select')!.value).toBe('fr');
    expect(changes).toEqual(['fr']);
  });

  it.each([
    ['select', 'fr'],
    ['input', 'Ann'],
    ['textarea', 'Ann'],
  ])('reports no value that the page gave a %s', async (tag, value) => {
    await hydrate(Country({ value }, tag), () => undefined);
    expect(changes).toEqual([]);
    app!.unmount();
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    app = createApp(defineComponent({ setup: Country({ value }, tag) }));
    app.mount(container);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      container.querySelector<HTMLInputElement>('[data-element="Control"]')!
        .value,
    ).toBe(value);
    expect(changes).toEqual([]);
  });

  it('reports nothing in a second app, whose ids are the same', async () => {
    const second = createApp(
      defineComponent({ setup: Country({ value: 'fr' }) }),
    );
    await hydrate(Country(), () => undefined);
    const container = document.createElement('div');
    document.body.append(container);
    second.mount(container);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const ids = [...document.querySelectorAll('[data-element="Control"]')].map(
      (control) => control.id,
    );
    expect(ids[0]).toBe(ids[1]);
    expect(changes).toEqual([]);
    second.unmount();
  });

  it('reports a v-model of the page’s own that differs from the server’s', async () => {
    let isServer = true;
    const input = await hydrate(
      () => {
        const render = Country({}, 'input')();
        const text = isServer ? 'Ann' : 'Ben';
        return () => {
          const field = render();
          const [, control] = field.children as [VNode, VNode];
          control.props!['onUpdate:modelValue'] = () => undefined;
          withDirectives(control, [[vModelText, text]]);
          return field;
        };
      },
      () => (isServer = false),
    );
    expect(input.value).toBe('Ben');
    expect(changes).toEqual(['Ben']);
  });
});

describe('in a Form', () => {
  const changes: unknown[] = [];
  const onValueChange = (value: unknown) => changes.push(value);
  type Setup = () => () => VNode;
  const typeAndLeave = (text: string) => (input: HTMLInputElement) => {
    type(text)(input);
    input.blur();
  };

  it.each<[string, Setup, (input: HTMLInputElement) => void, unknown]>([
    [
      'a text',
      () => {
        const { parts } = useTextField({ name: 'field', onValueChange });
        return () => h('div', parts.root, [h('input', parts.input)]);
      },
      type('Ann'),
      'Ann',
    ],
    [
      'a code',
      () => {
        const { parts } = useOneTimeCodeField({ name: 'field', onValueChange });
        return () => h('div', parts.root, [h('input', parts.input)]);
      },
      type('123456'),
      '123456',
    ],
    [
      'a tick',
      () => {
        const { parts } = useCheckbox({
          name: 'field',
          onSelectedChange: onValueChange,
        });
        return () => h('label', parts.root, [h('input', parts.input)]);
      },
      (input) => input.click(),
      true,
    ],
    [
      'a number',
      () => {
        const { parts } = useNumberField({
          name: 'field',
          locale: 'en-US',
          onValueChange,
        });
        return () => h('div', parts.root, [h('input', parts.input)]);
      },
      typeAndLeave('1234'),
      1234,
    ],
    [
      'a native text',
      () => {
        const { parts } = useField({ name: 'field', onValueChange });
        return () =>
          h('div', parts.root, [
            h('label', parts.label, 'Native'),
            h('input', parts.control),
          ]);
      },
      type('Ann'),
      'Ann',
    ],
  ])('%s is reported once (#623)', async (_name, setup, before, value) => {
    changes.length = 0;
    let form!: ReturnType<typeof useForm>;
    const Field = defineComponent({ setup });
    await hydrate(() => {
      form = useForm({ validationTrigger: 'change' });
      return () => h('form', form.parts.root, [h(Field)]);
    }, before);
    expect(changes).toEqual([value]);
    const { values, fields } = form.instance.getState();
    expect(values).toEqual({ field: value });
    expect(fields.field).toMatchObject({ isTouched: true, status: 'valid' });
  });
});

it.each<[string, string, Record<string, unknown>, string, string, number]>([
  ['a page in English', 'en', {}, '1234', '1,234', 1234],
  ['a default', 'en-US', { defaultValue: 5 }, '1234', '1,234', 1234],
  ['a page in German', 'de', {}, '0,5', '0,5', 0.5],
])(
  'a number that has focus stays in a Form, and is taken on blur: %s (#623)',
  async (_name, language, own, typed, shown, value) => {
    document.documentElement.lang = language;
    const changes: unknown[] = [];
    let form!: ReturnType<typeof useForm>;
    const Field = defineComponent({
      setup() {
        const { parts } = useNumberField({
          name: 'field',
          ...own,
          onValueChange: (next) => changes.push(next),
        });
        return () => h('div', parts.root, [h('input', parts.input)]);
      },
    });
    const input = await hydrate(() => {
      form = useForm();
      return () => h('form', form.parts.root, [h(Field)]);
    }, type(typed));
    expect(input.value).toBe(typed);
    input.blur();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(input.value).toBe(shown);
    expect(form.instance.getState().values).toEqual({ field: value });
    expect(changes).toEqual([value]);
  },
);

it('a radio picked beside the owner’s, each in its own Field, stays (#623)', async () => {
  const held = ref('a');
  const changes: string[] = [];
  const Radio = defineComponent({
    props: { plan: { type: String, required: true } },
    setup: ({ plan }) => {
      const { parts } = useField(() => ({
        value: held.value === plan,
        onValueChange: (isOn) => {
          changes.push(`${plan} ${isOn}`);
          if (isOn) held.value = plan;
        },
      }));
      return () =>
        h('label', parts.label, [
          h('input', {
            ...parts.control,
            type: 'radio',
            name: 'plan',
            value: plan,
          }),
        ]);
    },
  });
  const radios = () => [...document.querySelectorAll('input')];
  await hydrate(
    () => () =>
      h(
        'div',
        ['a', 'b', 'c'].map((plan) => h(Radio, { plan })),
      ),
    () => radios()[1]!.click(),
  );
  expect(radios().map((radio) => radio.checked)).toEqual([false, true, false]);
  expect(changes).toEqual(['b true']);
});

it.each([
  ['the saturation', [70, null], [70, 75]],
  ['the brightness', [null, 40], [60, 40]],
  ['both', [70, 40], [70, 40]],
  ['nothing', [null, null], [60, 75]],
])('a color area keeps %s, and reports it once', async (_, moves, shown) => {
  const changes: unknown[] = [];
  await hydrate(
    () => {
      const { parts } = useColorArea({
        defaultValue: '#7a4dbf',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('div', parts.thumb, [
            h('input', parts.xInput),
            h('input', parts.yInput),
          ]),
        ]);
    },
    () => {
      document.querySelectorAll('input').forEach((input, at) => {
        if (moves[at] !== null) input.value = String(moves[at]);
      });
    },
  );
  const inputs = [...document.querySelectorAll('input')];
  expect(inputs.map((input) => Number(input.value))).toEqual(shown);
  expect(changes).toHaveLength(moves.some((to) => to !== null) ? 1 : 0);
});
