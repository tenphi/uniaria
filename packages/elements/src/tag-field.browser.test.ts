/**
 * `<uni-tag-field>` with its tags rendered by the page from `tagschange`,
 * as its docs page does (TagField spec, Adapter surface): the element
 * never creates a tag, and finds each row the page adds by its `data-key`.
 * The conformance suite writes its tags in the template; these add and
 * remove them as the values change.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import './form';
import type { UniFormElement } from './form';
import './tag-field';
import type { UniTagFieldElement } from './tag-field';
import type { TagFieldTag } from '@uniaria/core/tag-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function renderTag(tag: TagFieldTag): HTMLElement {
  const part = (name: string, tagName = 'div') => {
    const element = document.createElement(tagName);
    element.dataset.element = name;
    element.dataset.key = tag.key;
    return element;
  };
  const row = part('Tag');
  const cell = part('TagCell');
  const remove = part('TagRemove', 'button');
  remove.textContent = '×';
  cell.append(tag.textValue, remove);
  row.append(cell);
  return row;
}

/** The docs page's renderer: keeps the rows that stay, adds the new ones. */
function renderTags(field: UniTagFieldElement, tags: readonly TagFieldTag[]) {
  const list = field.querySelector('[data-element="TagList"]')!;
  const keys = new Set(tags.map((tag) => tag.key));
  for (const row of [...list.children] as HTMLElement[]) {
    if (!keys.has(row.dataset.key!)) row.remove();
  }
  for (const tag of tags) {
    const selector = `[data-element="Tag"][data-key="${CSS.escape(tag.key)}"]`;
    if (!list.querySelector(selector)) list.append(renderTag(tag));
  }
}

function render(defaultValue: readonly string[]): UniTagFieldElement {
  const form = document.createElement('form');
  form.innerHTML = `
    <uni-tag-field>
      <div data-uni="tag-field">
        <label data-element="Label">Recipients</label>
        <div data-element="Wrapper"><input data-element="Input" /></div>
        <div data-element="TagList"></div>
        <select data-element="HiddenSelect" name="recipients"></select>
      </div>
    </uni-tag-field>`;
  document.body.append(form);
  const field = form.querySelector('uni-tag-field')!;
  field.addEventListener('tagschange', (event) =>
    renderTags(field, (event as CustomEvent<readonly TagFieldTag[]>).detail),
  );
  field.defaultValue = defaultValue;
  renderTags(field, field.instance.getState().tags);
  return field;
}

const input = (field: UniTagFieldElement) =>
  field.querySelector<HTMLInputElement>('[data-element="Input"]')!;

const row = (field: UniTagFieldElement, key: string) =>
  field.querySelector<HTMLElement>(`[data-element="Tag"][data-key="${key}"]`)!;

const cell = (field: UniTagFieldElement, key: string) =>
  row(field, key).querySelector<HTMLElement>('[data-element="TagCell"]')!;

const rowKeys = (field: UniTagFieldElement) =>
  [...field.querySelectorAll<HTMLElement>('[data-element="Tag"]')].map(
    (each) => each.dataset.key,
  );

const submitted = (field: UniTagFieldElement) =>
  new FormData(field.closest('form')!).getAll('recipients');

async function type(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

it('binds the rows the page renders from tagschange, and submits the values', async () => {
  const field = render(['Ana']);
  await expect.poll(() => row(field, 'Ana').getAttribute('role')).toBe('row');
  expect(submitted(field)).toEqual(['Ana']);

  input(field).focus();
  await type('Bo');
  await keyboard.press('Enter');
  await expect.poll(() => rowKeys(field)).toEqual(['Ana', 'Bo']);
  await expect.poll(() => row(field, 'Bo').getAttribute('role')).toBe('row');
  expect(row(field, 'Bo').getAttribute('aria-label')).toBe('Bo');
  expect(input(field).value).toBe('');
  expect(field.value).toEqual(['Ana', 'Bo']);
  expect(submitted(field)).toEqual(['Ana', 'Bo']);
});

it('moves focus on as the page takes a removed row out', async () => {
  const field = render(['Ana', 'Bo']);
  const changes: unknown[] = [];
  field.addEventListener('valuechange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  input(field).focus();
  await keyboard.press('Backspace');
  await expect.poll(() => document.activeElement).toBe(row(field, 'Bo'));
  await keyboard.press('Delete');
  await expect.poll(() => rowKeys(field)).toEqual(['Ana']);
  await expect.poll(() => document.activeElement).toBe(row(field, 'Ana'));
  await keyboard.press('Delete');
  await expect.poll(() => rowKeys(field)).toEqual([]);
  await expect.poll(() => document.activeElement).toBe(input(field));
  expect(
    field.querySelector('[data-element="TagList"]')!.hasAttribute('hidden'),
  ).toBe(true);
  expect(changes).toEqual([['Ana'], []]);
  expect(submitted(field)).toEqual([]);
});

it('clear() keeps the locked values', async () => {
  const field = render(['Ana', 'Root', 'Bo']);
  field.disabledKeys = ['Root'];
  await expect
    .poll(() => row(field, 'Root').getAttribute('aria-disabled'))
    .toBe('true');
  field.clear();
  await expect.poll(() => rowKeys(field)).toEqual(['Root']);
  expect(field.value).toEqual(['Root']);
});

/** The field's markup with `tags` written in, as a server renders it. */
const FIELD = (tags: readonly string[], root = true) => {
  const rows = tags
    .map(
      (key) =>
        renderTag({ key, textValue: key, isDisabled: false, error: null })
          .outerHTML,
    )
    .join('');
  const parts = `
    <label data-element="Label">Recipients</label>
    <div data-element="Wrapper"><input data-element="Input" /></div>
    <div data-element="TagList">${rows}</div>
    <select data-element="HiddenSelect" name="recipients"></select>`;
  return `<uni-tag-field>${root ? `<div data-uni="tag-field">${parts}</div>` : parts}</uni-tag-field>`;
};

/** Mounts `html` and renders each field's tags from `tagschange`. */
function mount(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  for (const field of container.querySelectorAll('uni-tag-field')) {
    field.addEventListener('tagschange', (event) =>
      renderTags(field, (event as CustomEvent<readonly TagFieldTag[]>).detail),
    );
  }
  document.body.append(container);
  return container;
}

/** A field given `defaultValue`, with or without a root around its parts. */
function mountWith(defaultValue: readonly string[], root = true) {
  const field = mount(FIELD([], root)).querySelector('uni-tag-field')!;
  field.defaultValue = defaultValue;
  renderTags(field, field.instance.getState().tags);
  return field;
}

/** A field in a `<uni-form>` with a button after it, to Tab to. */
function mountInForm(formAttributes = '') {
  const container = mount(
    `<uni-form ${formAttributes}><form data-uni="form" novalidate>
      ${FIELD([])}
      <button type="button">After</button>
    </form></uni-form>`,
  );
  const form = container.querySelector<UniFormElement>('uni-form')!;
  const field = container.querySelector('uni-tag-field')!;
  form.handleSubmit = async () => undefined;
  return { form, field };
}

const focusChanges = (field: UniTagFieldElement) => {
  const changes: boolean[] = [];
  field.addEventListener('focuschange', (event) =>
    changes.push((event as CustomEvent<boolean>).detail),
  );
  return changes;
};

describe('focus leaving', () => {
  it('adds the text before a form that checks on blur checks the field', async () => {
    const { field } = mountInForm('validation-trigger="blur"');
    const seen: unknown[] = [];
    field.validate = (value) => {
      seen.push(value);
      return Array.isArray(value) && value.includes('Bo') ? 'Bo is away' : null;
    };
    input(field).focus();
    await type('Bo');
    await keyboard.press('Tab');
    await expect.poll(() => field.value).toEqual(['Bo']);
    await expect.poll(() => field.instance.getState().isInvalid).toBe(true);
    expect(seen[0]).toEqual(['Bo']);
  });

  it('to the window adds nothing while a tag holds focus', async () => {
    const field = mountWith(['Ana']);
    const changes = focusChanges(field);
    await expect.poll(() => row(field, 'Ana').getAttribute('role')).toBe('row');
    input(field).focus();
    await type('Bo');
    await pointer.click(cell(field, 'Ana'));
    await expect.poll(() => document.activeElement).toBe(row(field, 'Ana'));
    // The window losing focus: a focusout with nowhere to go, the tag still
    // the document's focus.
    row(field, 'Ana').dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: null }),
    );
    await expect.poll(() => changes).toEqual([true, false]);
    expect(field.value).toEqual(['Ana']);
    expect(input(field).value).toBe('Bo');
  });

  it('to a tag with Tab adds nothing when shouldCommitOnBlur is false', async () => {
    const field = mountWith(['Ana']);
    field.shouldCommitOnBlur = false;
    await expect.poll(() => row(field, 'Ana').getAttribute('role')).toBe('row');
    input(field).focus();
    await type('Bo');
    await keyboard.press('Tab');
    await expect.poll(() => document.activeElement).toBe(row(field, 'Ana'));
    expect(field.value).toEqual(['Ana']);
    expect(input(field).value).toBe('Bo');
  });

  it('with only a value already there leaves the field empty and valid', async () => {
    const field = mountWith(['Ana']);
    const after = document.createElement('button');
    after.textContent = 'After';
    document.body.append(after);
    input(field).focus();
    await type('Ana');
    await pointer.click(after);
    await expect.poll(() => document.activeElement).toBe(after);
    await expect.poll(() => input(field).value).toBe('');
    expect(field.value).toEqual(['Ana']);
    expect(field.instance.getState().rejection).toBe(null);
    expect(field.instance.getState().isInvalid).toBe(false);
    expect(input(field).hasAttribute('aria-invalid')).toBe(false);
  });

  it('to a tag stays inside the field without a root around the tags', async () => {
    const field = mountWith(['Ana'], false);
    const changes = focusChanges(field);
    await expect.poll(() => row(field, 'Ana').getAttribute('role')).toBe('row');
    input(field).focus();
    await type('Bo');
    await pointer.click(cell(field, 'Ana'));
    await expect.poll(() => document.activeElement).toBe(row(field, 'Ana'));
    expect(changes).toEqual([true]);
    expect(field.value).toEqual(['Ana']);
    expect(input(field).value).toBe('Bo');
  });
});

describe('in a form', () => {
  it('a refusal stops failing a submit once the field is disabled', async () => {
    const { form, field } = mountInForm();
    field.validateTag = (tag) => tag.includes('@') || 'Enter an email';
    input(field).focus();
    await type('bo');
    await keyboard.press('Enter');
    await expect.poll(() => field.instance.getState().rejection).not.toBe(null);
    expect((await form.submit()).status).toBe('invalid');

    field.isDisabled = true;
    expect((await form.submit()).status).toBe('submitted');
  });

  it('says a required field is empty as a text field does', async () => {
    const { form, field } = mountInForm();
    field.isRequired = true;
    const text = document.createElement('input');
    text.required = true;
    const result = await form.submit();
    expect(result.status).toBe('invalid');
    expect(result.errors?.recipients).toEqual([text.validationMessage]);
  });
});

describe('tags in the markup', () => {
  it('are the default value when none is set', async () => {
    const field = mount(`<form>${FIELD(['Ana', 'Bo'])}</form>`).querySelector(
      'uni-tag-field',
    )!;
    await expect.poll(() => field.value).toEqual(['Ana', 'Bo']);
    expect(field.defaultValue).toEqual(['Ana', 'Bo']);
    expect(submitted(field)).toEqual(['Ana', 'Bo']);
    await expect.poll(() => row(field, 'Bo').getAttribute('role')).toBe('row');
  });

  it('are followed while the value is still that default, and back on reset', async () => {
    const field = mount(`<form>${FIELD(['Ana'])}</form>`).querySelector(
      'uni-tag-field',
    )!;
    await expect.poll(() => field.value).toEqual(['Ana']);
    // The page adds a row without a change: the default follows.
    field.querySelector('[data-element="TagList"]')!.append(
      renderTag({
        key: 'Bo',
        textValue: 'Bo',
        isDisabled: false,
        error: null,
      }),
    );
    await expect.poll(() => field.value).toEqual(['Ana', 'Bo']);
    expect(field.defaultValue).toEqual(['Ana', 'Bo']);

    // Once the user changes the value, the rows follow it instead.
    input(field).focus();
    await type('Cy');
    await keyboard.press('Enter');
    await expect.poll(() => rowKeys(field)).toEqual(['Ana', 'Bo', 'Cy']);
    expect(field.defaultValue).toEqual(['Ana', 'Bo']);

    field.closest('form')!.reset();
    await expect.poll(() => field.value).toEqual(['Ana', 'Bo']);
    await expect.poll(() => rowKeys(field)).toEqual(['Ana', 'Bo']);
  });

  it('never make an empty list the default', async () => {
    const container = mount(FIELD([]) + FIELD(['Ana']));
    const [empty, emptied] = container.querySelectorAll('uni-tag-field');
    await expect.poll(() => emptied!.value).toEqual(['Ana']);
    expect(empty!.defaultValue).toBe(undefined);
    expect(empty!.value).toEqual([]);

    // The page takes the rows out without a change: nothing is adopted.
    emptied!.querySelector('[data-element="TagList"]')!.replaceChildren();
    await expect.poll(() => emptied!.value).toEqual([]);
    expect(emptied!.defaultValue).toBe(undefined);
  });

  it('give way to a defaultValue or value the page sets', async () => {
    const container = mount(FIELD(['Ana']) + FIELD(['Ana']));
    const [byDefault, byValue] = container.querySelectorAll('uni-tag-field');
    await expect.poll(() => byDefault!.value).toEqual(['Ana']);
    await expect.poll(() => byValue!.value).toEqual(['Ana']);

    byDefault!.defaultValue = ['Cy'];
    byValue!.value = ['Dee'];
    await expect.poll(() => byDefault!.value).toEqual(['Cy']);
    await expect.poll(() => rowKeys(byDefault!)).toEqual(['Cy']);
    await expect.poll(() => rowKeys(byValue!)).toEqual(['Dee']);
    expect(byDefault!.defaultValue).toEqual(['Cy']);
    expect(byValue!.value).toEqual(['Dee']);
  });
});

describe('suggestions', () => {
  /** A field whose options are in its markup, as its docs page has them. */
  function mountSuggesting() {
    const container = mount(`<form><uni-tag-field has-suggestions>
      <div data-uni="tag-field">
        <label data-element="Label">Labels</label>
        <div data-element="Wrapper">
          <div data-element="TagList"></div>
          <input data-element="Input" />
        </div>
        <div data-element="Popover">
          <div data-element="List">
            <div data-element="Option" data-key="ana">Ana</div>
            <div data-element="Option" data-key="bo">Bo</div>
            <div data-element="Option" data-key="cara">Cara</div>
          </div>
        </div>
        <select data-element="HiddenSelect" name="recipients"></select>
      </div>
    </uni-tag-field></form>`);
    return container.querySelector('uni-tag-field')!;
  }

  const option = (field: UniTagFieldElement, key: string) =>
    field.querySelector<HTMLElement>(
      `[data-element="Option"][data-key="${key}"]`,
    )!;

  /** What the polite region holds, a message a node. */
  const polite = () =>
    [
      ...(document.querySelector(
        '[data-uni-live-announcer] [aria-live="polite"]',
      )?.children ?? []),
    ].map((node) => node.textContent);

  /** Long enough for the option count, said a task later, to come in. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

  it('says a filtered pick after the option count, which leaves it there', async () => {
    const field = mountSuggesting();
    input(field).focus();
    await type('a');
    await expect.poll(() => polite()).toEqual(['2 options available']);
    await pointer.click(option(field, 'ana'));
    await expect.poll(() => field.value).toEqual(['ana']);
    await expect.poll(() => polite()).toContain('Added Ana');
    await settle();
    expect(polite().at(-1)).toBe('Added Ana');
  });

  it('says an option Enter adds, after the option count', async () => {
    const field = mountSuggesting();
    input(field).focus();
    await type('ca');
    await keyboard.press('Enter');
    await expect.poll(() => field.value).toEqual(['cara']);
    await expect.poll(() => polite()).toContain('Added Cara');
    await settle();
    expect(polite().at(-1)).toBe('Added Cara');
  });
});

describe('development warnings', () => {
  it('warns once about a list part that arrives without hasSuggestions', async () => {
    const warnings = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const count = () =>
      warnings.mock.calls.filter(([message]) =>
        String(message).includes('without hasSuggestions'),
      ).length;
    /** A popover with a list, appended to the field's root. */
    const addList = (field: UniTagFieldElement) => {
      const popover = document.createElement('div');
      popover.dataset.element = 'Popover';
      const list = document.createElement('div');
      list.dataset.element = 'List';
      popover.append(list);
      field.querySelector('[data-uni="tag-field"]')!.append(popover);
      return popover;
    };
    const task = () => new Promise((resolve) => setTimeout(resolve));
    try {
      const field = render([]);
      await task();
      expect(count()).toBe(0);
      const popover = addList(field);
      await expect.poll(count).toBe(1);
      popover.remove();
      await task();
      addList(field);
      await task();
      expect(count()).toBe(1);
    } finally {
      warnings.mockRestore();
    }
  });
});

it('the clear button and the create option report why the values changed', async () => {
  document.body.innerHTML = `
    <uni-tag-field has-suggestions allows-custom-value clear-label="Remove all">
      <div data-uni="tag-field">
        <label data-element="Label">Recipients</label>
        <div data-element="Wrapper">
          <input data-element="Input" />
          <button data-element="Clear">×</button>
        </div>
        <div data-element="TagList"></div>
        <div data-element="Popover">
          <div data-element="List">
            <div data-element="Option" data-key="ana">Ana</div>
            <div data-element="Create"></div>
          </div>
        </div>
      </div>
    </uni-tag-field>`;
  const field = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
  const clear = field.querySelector<HTMLElement>('[data-element="Clear"]')!;
  const create = field.querySelector<HTMLElement>('[data-element="Create"]')!;
  field.createLabel = (text) => `Invite ${text}`;
  const reported: [string, unknown, string][] = [];
  for (const name of ['valuechange', 'inputchange']) {
    field.addEventListener(name, (event) => {
      const { detail, reason } = event as CustomEvent & { reason: string };
      reported.push([name, detail, reason]);
    });
  }
  input(field).focus();
  await type('Bo');
  await expect.poll(() => create.getAttribute('aria-label')).toBe('Invite Bo');
  await keyboard.press('ArrowDown');
  await keyboard.press('Enter');
  expect(field.value).toEqual(['Bo']);
  await type('x');
  expect(clear.getAttribute('aria-label')).toBe('Remove all');
  await pointer.click(clear);
  await expect.poll(() => field.value).toEqual([]);
  expect(reported.filter(([, , reason]) => reason !== 'input')).toEqual([
    ['valuechange', ['Bo'], 'commit'],
    ['inputchange', '', 'commit'],
    ['inputchange', '', 'clear'],
    ['valuechange', [], 'clear'],
  ]);
});

describe('text that an input method composes', () => {
  /** Composes `text` as a phone's keyboard does, which leaves it open. */
  function compose(element: HTMLInputElement, text: string) {
    element.focus();
    element.dispatchEvent(new CompositionEvent('compositionstart'));
    element.value = text;
    element.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        isComposing: true,
        inputType: 'insertCompositionText',
        data: text,
      }),
    );
  }

  it('leaves the input at once when a press adds or clears it', async () => {
    document.body.innerHTML = `
      <uni-tag-field has-suggestions allows-custom-value default-open>
        <div data-uni="tag-field">
          <label data-element="Label">Recipients</label>
          <div data-element="Wrapper">
            <input data-element="Input" />
            <button data-element="Clear">×</button>
          </div>
          <div data-element="TagList"></div>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="ana">Ana</div>
              <div data-element="Create">New</div>
            </div>
          </div>
        </div>
      </uni-tag-field>`;
    const field = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
    const part = (name: string) =>
      field.querySelector<HTMLElement>(`[data-element="${name}"]`)!;

    compose(input(field), 'an');
    await expect.poll(() => part('Create').hidden).toBe(false);
    part('Create').click();
    await expect.poll(() => field.value).toEqual(['an']);
    await expect.poll(() => input(field).value).toBe('');

    compose(input(field), 'an');
    part('Option').click();
    await expect.poll(() => field.value).toEqual(['an', 'ana']);
    await expect.poll(() => input(field).value).toBe('');

    compose(input(field), 'b');
    await expect.poll(() => part('Clear').hidden).toBe(false);
    part('Clear').click();
    await expect.poll(() => field.value).toEqual([]);
    await expect.poll(() => input(field).value).toBe('');
  });
});
