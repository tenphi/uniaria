/**
 * FileField in Vue: its HTML before the page is interactive, and what a choice
 * renders.
 */

import { getFileKey } from '@uniaria/core/file-field';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { App } from 'vue';
import {
  createApp,
  createSSRApp,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  ref,
} from 'vue';
import { renderToString } from 'vue/server-renderer';

import { useFileField } from './file-field';
import { useForm } from './form';

const file = (name: string) =>
  new File([name], name, { type: 'text/plain', lastModified: 1 });

let renders = 0;
const again = ref(0);
const Files = defineComponent(() => {
  const field = useFileField({
    name: 'files',
    allowsMultiple: true,
    accept: '.txt',
    isRequired: true,
  });
  const { parts } = field;
  return () => {
    void again.value;
    renders++;
    return h('div', parts.root, [
      h('label', parts.label, 'Attachments'),
      h('label', parts.trigger, ['Choose files', h('input', parts.input)]),
      h('span', parts.value, 'No file chosen'),
      h('button', parts.clear, 'Clear'),
      h('p', parts.error, [h('span', parts.errorText)]),
    ]);
  };
});

let app: App | undefined;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  container.remove();
  vi.restoreAllMocks();
});

const part = (name: string) =>
  container.querySelector<HTMLElement>(`[data-element="${name}"]`)!;

function put(input: HTMLInputElement, ...files: readonly File[]): void {
  const data = new DataTransfer();
  for (const each of files) data.items.add(each);
  input.files = data.files;
}

it("the server's HTML works, and a choice renders nothing", async () => {
  const warn = vi.spyOn(console, 'warn');
  container.innerHTML = await renderToString(createSSRApp(Files));
  const input = container.querySelector('input')!;
  const over = input.getBoundingClientRect();
  const under = part('Trigger').getBoundingClientRect();
  expect([over.x, over.y, over.width]).toEqual([under.x, under.y, under.width]);
  // Over an unstyled label of 20 pixels, WebKit makes it 21 high.
  expect(over.height - under.height).toBeGreaterThanOrEqual(0);
  expect(over.height - under.height).toBeLessThanOrEqual(1);
  expect(getComputedStyle(input).opacity).toBe('0');
  expect([input.type, input.name, input.accept, input.multiple]).toEqual([
    'file',
    'files',
    '.txt',
    true,
  ]);
  expect(part('Value').textContent).toBe('No file chosen');
  expect(part('Clear').hidden).toBe(true);

  // Chosen before hydration.
  put(input, file('a.txt'));
  app = createSSRApp(Files);
  app.mount(container);
  await nextTick();
  expect(container.querySelector('input')).toBe(input);
  expect(part('Value').textContent).toBe('a.txt');
  expect(input.files!.length).toBe(1);

  // Rendering again leaves UniAria's text.
  again.value++;
  await nextTick();
  expect(part('Value').textContent).toBe('a.txt');

  const before = renders;
  put(input, file('b.txt'), file('c.exe'));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
  expect(part('Value').textContent).toBe('2 files');
  expect(part('ErrorText').textContent).toBe('"c.exe" is not an accepted type');
  expect(part('Clear').hidden).toBe(false);
  expect(renders).toBe(before);
  expect(warn).not.toHaveBeenCalled();
});

it.each([
  ['an address', 'https://example.com/a.png'],
  ['a draft read from JSON', {}],
])('%s as a form’s default leaves the page standing', async (_name, value) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const onFocusChange = vi.fn();
  const Avatar = defineComponent(() => {
    const { parts } = useFileField({ name: 'avatar', onFocusChange });
    return () =>
      h('div', parts.root, [
        h('label', parts.label, 'Avatar'),
        h('label', parts.trigger, h('input', parts.input)),
        h('span', parts.value),
      ]);
  });
  let values!: () => Readonly<Record<string, unknown>>;
  app = createApp(
    defineComponent(() => {
      const form = useForm({ defaultValues: { avatar: value } });
      values = () => form.instance.getState().values;
      return () => h('form', form.parts.root, h(Avatar));
    }),
  );
  app.mount(container);
  await nextTick();
  expect(part('Value').textContent).toBe('No file chosen');
  expect(warn.mock.calls.join()).toContain('no File');
  const input = container.querySelector('input')!;
  input.focus();
  input.blur();
  expect(onFocusChange.mock.calls.map(([isFocused]) => isFocused)).toEqual([
    true,
    false,
  ]);
  put(input, file('b.png'));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  expect((values().avatar as File).name).toBe('b.png');
});

it('a list that was hidden shows what its form changed meanwhile', async () => {
  const files = [file('a.txt'), file('b.txt')];
  const isShown = ref(true);
  const List = defineComponent(() => {
    const field = useFileField({ name: 'files', allowsMultiple: true });
    return () =>
      h('div', field.parts.root, [
        h('label', field.parts.trigger, h('input', field.parts.input)),
        ...files.map((each) =>
          h('button', field.getItemProps('remove', getFileKey(each))),
        ),
      ]);
  });
  let setValue!: (value: readonly File[]) => void;
  let setDisabled!: (isDisabled: boolean) => void;
  app = createApp(
    defineComponent(() => {
      const isDisabled = ref(false);
      const form = useForm(() => ({ isDisabled: isDisabled.value }));
      setValue = (value) => form.actions.setValue('files', value);
      setDisabled = (value) => (isDisabled.value = value);
      return () =>
        h(
          'form',
          form.parts.root,
          h(KeepAlive, () => (isShown.value ? h(List) : null)),
        );
    }),
  );
  app.mount(container);
  await nextTick();
  const buttons = [...container.querySelectorAll('button')];
  const seen = () =>
    buttons.map((each) => [each.getAttribute('aria-label'), each.disabled]);
  const whileHidden = async (change: () => void) => {
    isShown.value = false;
    await nextTick();
    change();
    await nextTick();
    isShown.value = true;
    await nextTick();
  };
  setValue([files[0]!]);
  await nextTick();
  expect(seen()).toEqual([
    ['Remove a.txt', false],
    ['Remove', false],
  ]);
  await whileHidden(() => setValue(files));
  expect(seen()).toEqual([
    ['Remove a.txt', false],
    ['Remove b.txt', false],
  ]);
  await whileHidden(() => setDisabled(true));
  expect(seen().map(([, isDisabled]) => isDisabled)).toEqual([true, true]);
});
