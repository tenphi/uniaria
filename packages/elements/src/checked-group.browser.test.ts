/**
 * A CheckboxGroup that takes the checkboxes checked in its markup (#633)
 * tells who follows it a microtask later. What acts in the same task, as
 * code and tests do, still finds the group and its form as the page shows
 * them. In a form the value is the form's, which hears of them later too.
 */

import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';
import type { UniCheckboxGroupElement } from './checkbox-group';
import './form';
import type { UniFormElement } from './form';

afterEach(() => document.body.replaceChildren());

const box = (value: string, attributes = '', host = '') =>
  `<uni-checkbox value="${value}" ${host}><input type="checkbox" id="${value}" ${attributes} data-element="Input" aria-label="${value}" /></uni-checkbox>`;
const group = (content: string) =>
  `<uni-checkbox-group name="plans"><div data-uni="checkbox-group" aria-label="Plans">${content}</div></uni-checkbox-group>`;
const inForm = (content: string) =>
  `<uni-form><form data-uni="form">${group(content)}</form></uni-form>`;
const PLANS = box('a', 'checked') + box('b', 'checked') + box('c');

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const input = (id: string) => document.getElementById(id) as HTMLInputElement;

function mount(html: string) {
  document.body.innerHTML = html;
  const host =
    document.querySelector<UniCheckboxGroupElement>('uni-checkbox-group')!;
  const form = document.querySelector<UniFormElement>('uni-form');
  return {
    host,
    form,
    /** What the group says, the form holds, and the page shows. */
    now: () => ({
      group: host.instance.getState().value,
      form: form?.instance.getState().values.plans,
      page: [...host.querySelectorAll('input')]
        .filter((each) => each.checked)
        .map((each) => each.id),
    }),
  };
}

describe.each([
  ['on its own', group],
  ['in a form', inForm],
] as const)('%s', (_name, wrap) => {
  const all = (value: readonly string[], page = value) => ({
    group: value,
    form: wrap === inForm ? value : undefined,
    page,
  });

  it('holds them all, at once for the group', async () => {
    const { now } = mount(wrap(PLANS));
    expect(now().group).toEqual(['a', 'b']);
    expect(now().page).toEqual(['a', 'b']);
    await settle();
    expect(now()).toEqual(all(['a', 'b']));
  });

  it('another one ticked in the same task joins them', async () => {
    const { now } = mount(wrap(PLANS));
    input('c').click();
    await settle();
    expect(now()).toEqual(all(['a', 'b', 'c']));
  });

  it('one of them cleared in the same task goes', async () => {
    const { now } = mount(wrap(PLANS));
    input('b').click();
    await settle();
    expect(now()).toEqual(all(['a']));
  });

  it('a parent pressed in the same task takes the rest', async () => {
    const { now } = mount(wrap(box('all', '', 'parent') + PLANS));
    input('all').click();
    await settle();
    expect(now()).toEqual(all(['a', 'b', 'c'], ['all', 'a', 'b', 'c']));
  });

  it('one that joins checked counts as another is ticked at once', async () => {
    const { now, host } = mount(wrap(box('a')));
    await settle();
    host.firstElementChild!.insertAdjacentHTML(
      'beforeend',
      box('b', 'checked'),
    );
    input('a').click();
    await settle();
    expect(now()).toEqual(all(['b', 'a'], ['a', 'b']));
  });

  it('a value the page sets in the same task stays', async () => {
    const { now, form, host } = mount(wrap(PLANS));
    if (form) form.setValue('plans', ['c']);
    else host.value = ['c'];
    await settle();
    expect(now()).toEqual(all(['c']));
  });
});

it('a submit in the same task sends them', async () => {
  const { now } = mount(inForm(PLANS));
  const form = document.querySelector('form')!;
  const sent: unknown[] = [];
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sent.push(new FormData(form).getAll('plans'));
  });
  form.requestSubmit();
  await settle();
  // The form asks its fields first, then submits: each has them.
  expect(sent.length).toBeGreaterThan(0);
  for (const each of sent) expect(each).toEqual(['a', 'b']);
  expect(now().form).toEqual(['a', 'b']);
});

/**
 * Nothing chosen is a value too: the markup's checks don't come back over it.
 * What the form holds, what shows and what a native submit sends.
 */
describe('a form that holds an empty list', () => {
  const said = () => {
    const form = document.querySelector<UniFormElement>('uni-form')!;
    return {
      held: form.instance.getState().values.plans,
      group: document
        .querySelector<UniCheckboxGroupElement>('uni-checkbox-group')!
        .instance.getState().value,
      shown: [...form.querySelectorAll('input')]
        .filter((each) => each.checked)
        .map((each) => each.id),
      sent: new FormData(form.querySelector('form')!).getAll('plans'),
    };
  };
  const NOTHING = { held: [], group: [], shown: [], sent: [] };

  /** A form without the group, which comes later. */
  function mountForm() {
    document.body.innerHTML =
      '<uni-form><form data-uni="form"><div id="step"></div></form></uni-form>';
    return document.querySelector<UniFormElement>('uni-form')!;
  }
  const step = (html: string) => {
    document.querySelector('#step')!.innerHTML = html;
  };

  it('by its defaults', async () => {
    mountForm().defaultValues = { plans: [] };
    step(group(PLANS));
    expect(said()).toEqual(NOTHING);
    await settle();
    expect(said()).toEqual(NOTHING);
  });

  it('set before the checkboxes are there, or right after', async () => {
    const form = mountForm();
    form.setValue('plans', []);
    step(group(PLANS));
    await settle();
    expect(said()).toEqual(NOTHING);
    step('');
    await settle();
    step(group(PLANS));
    form.setValue('plans', []);
    await settle();
    expect(said()).toEqual(NOTHING);
    // One more joins checked: the person's nothing stays.
    document
      .querySelector('[data-uni="checkbox-group"]')!
      .insertAdjacentHTML('beforeend', box('d', 'checked'));
    await settle();
    expect(said()).toEqual(NOTHING);
    input('c').click();
    await settle();
    expect(said()).toEqual({
      held: ['c'],
      group: ['c'],
      shown: ['c'],
      sent: ['c'],
    });
  });

  it('since the person unticked it all, and went on and back', async () => {
    mountForm();
    step(group(box('news', 'checked')));
    await settle();
    expect(said().sent).toEqual(['news']);
    input('news').click();
    await settle();
    step('<p>Step 2</p>');
    await settle();
    step(group(box('news', 'checked')));
    await settle();
    expect(said()).toEqual(NOTHING);
  });

  // The form's default wins when it has the key, `undefined` too (Form spec,
  // Defaults).
  it('has no value on purpose, by its defaults', async () => {
    mountForm().defaultValues = { plans: undefined };
    step(group(PLANS));
    await settle();
    expect(said()).toEqual({ ...NOTHING, held: undefined });
  });

  it('has no value on purpose, set after the mount', async () => {
    const form = mountForm();
    step(group(PLANS));
    await settle();
    expect(said().sent).toEqual(['a', 'b']);
    form.setValue('plans', undefined);
    await settle();
    expect(said()).toEqual({ ...NOTHING, held: undefined });
  });
});
