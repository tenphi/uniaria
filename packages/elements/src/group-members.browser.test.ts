/**
 * What joining and leaving a group changes for the others in it, now that a
 * group tells its members only when it has to (#612). `mount-cost` in the core
 * counts the work.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { server } from 'vitest/browser';

import './checkbox';
import './checkbox-group';
import './form';
import './radio';
import './radio-group';

type Host = HTMLElement & Record<string, unknown>;

const page = document.createElement('form');

afterEach(async () => {
  await releaseInput();
  page.remove();
  page.replaceChildren();
});

const show = (html: string): Host => {
  page.innerHTML = html;
  document.body.append(page);
  return page.firstElementChild as Host;
};
/** Part work and a group's news wait for a microtask, never for a frame. */
const news = () => new Promise((resolve) => setTimeout(resolve));

const radio = (value: string, attributes = '') =>
  `<uni-radio value="${value}"><input data-element="Input" type="radio" ${attributes} /></uni-radio>`;
const checkbox = (value: string, attributes = '') =>
  `<uni-checkbox ${value}><input data-element="Input" type="checkbox" ${attributes} /></uni-checkbox>`;
/** A group in a form, whose name isn't in the radios' markup. */
const PLAN = (radios: string) =>
  `<uni-radio-group name="plan">${radios}</uni-radio-group>`;
const inputs = () => [...page.querySelectorAll('input')];
const checked = () => inputs().map((input) => input.checked);
/** What the form around the group sends. */
const sent = () => new FormData(page).getAll('plan');

describe('a radio that joins checked in its markup', () => {
  it.each(['', 'name="plan"'])(
    'takes nothing from the radio of the group’s value (%s)',
    async (name) => {
      const group = show(
        `<uni-radio-group name="plan">${radio('a')}${radio('b')}</uni-radio-group>`,
      );
      group.value = 'a';
      await news();
      expect(checked()).toEqual([true, false]);

      group.insertAdjacentHTML('beforeend', radio('c', `checked ${name}`));
      await news();
      expect(checked()).toEqual([true, false, false]);
      expect(group.value).toBe('a');
    },
  );

  it('nor as the radios get another name', async () => {
    const group = show(
      `<uni-radio-group>${radio('a')}${radio('b')}</uni-radio-group>`,
    );
    group.value = 'a';
    await news();
    group.insertAdjacentHTML('beforeend', radio('c', 'checked'));
    group.name = 'plan';
    await news();
    expect(checked()).toEqual([true, false, false]);
    expect(inputs().map((input) => input.name)).toEqual([
      'plan',
      'plan',
      'plan',
    ]);
  });

  it('nor in an input that takes the place of another', async () => {
    const group = show(PLAN(radio('a') + radio('b') + radio('c')));
    await pointer.click(inputs()[0]!);
    expect(sent()).toEqual(['a']);
    // A server renders the row again.
    group.children[1]!.innerHTML =
      '<label data-uni="radio"><input data-element="Input" type="radio" checked /> b</label>';
    await news();
    expect(group.value).toBe('a');
    expect(checked()).toEqual([true, false, false]);
    expect(sent()).toEqual(['a']);
  });

  it('nor one checked by a script before it joins', async () => {
    const group = show(PLAN(radio('a') + radio('b')));
    group.value = 'a';
    await news();
    const host = group.children[1]!;
    host.replaceChildren();
    await news();
    const input = document.createElement('input');
    input.type = 'radio';
    input.dataset.element = 'Input';
    input.checked = true;
    host.append(input);
    await news();
    expect(checked()).toEqual([true, false]);
    expect(sent()).toEqual(['a']);
  });
});

it('of two radios with one value, the other is checked once the checked one leaves', async () => {
  const group = show(PLAN(radio('a') + radio('b') + radio('a')));
  group.value = 'a';
  await news();
  expect(sent()).toEqual(['a']);
  for (const leaving of [2, 0]) {
    const before = group.children[leaving]!;
    before.remove();
    await news();
    expect(checked().filter(Boolean)).toHaveLength(1);
    expect(sent()).toEqual(['a']);
    group.append(before);
    await news();
    expect(sent()).toEqual(['a']);
  }
});

it('Tab reaches the radios while the selected one is disabled, and only it once it is not', async () => {
  const group = show(PLAN(radio('a') + radio('b') + radio('c')));
  group.value = 'b';
  await news();
  const stops = () => inputs().map((input) => input.tabIndex);
  const selected = group.children[1] as Host;
  selected.isDisabled = true;
  await news();
  expect(stops()).toEqual([0, 0, 0]);
  // WebKit's own Tab passes a radio group by while its checked radio is
  // disabled, whatever the others' `tabindex`, in plain HTML too.
  if (server.browser !== 'webkit') {
    const [first] = inputs();
    const before = document.createElement('input');
    page.prepend(before);
    before.focus();
    await keyboard.press('Tab');
    expect(document.activeElement).toBe(first);
    before.remove();
  }
  selected.isDisabled = false;
  await news();
  expect(stops()).toEqual([-1, 0, -1]);
  // One that keeps its focus while disabled is reached.
  selected.isFocusableWhenDisabled = true;
  selected.isDisabled = true;
  await news();
  expect(stops()).toEqual([-1, 0, -1]);
});

it.each(['joins', 'leaves'])(
  'a script presses the parent in the task in which a checkbox %s',
  async (what) => {
    const group = show(
      `<uni-checkbox-group>${checkbox('parent')}${checkbox('value="a"')}${checkbox('value="b"')}</uni-checkbox-group>`,
    );
    const last = group.lastElementChild!;
    if (what === 'joins') last.remove();
    group.defaultValue = ['a'];
    await news();
    if (what === 'joins') group.append(last);
    else last.remove();
    inputs()[0]!.click();
    await news();
    // As if the group had told the parent: not all, so all, and the reverse.
    const isAll = what === 'joins';
    expect(group.value).toEqual(isAll ? ['a', 'b'] : []);
    expect([inputs()[0]!.checked, inputs()[0]!.indeterminate]).toEqual([
      isAll,
      false,
    ]);
  },
);

// What the spec and RadioGroup's page say of Safari. Once this fails, WebKit has
// changed: then the test above can press Tab there too.
it.runIf(server.browser === 'webkit')(
  'WebKit’s Tab passes plain radios by while the checked one is disabled',
  async () => {
    show(
      `<input />${['a', 'b', 'c']
        .map(
          (value) =>
            `<input type="radio" name="plain" value="${value}" ${value === 'b' ? 'checked disabled' : ''} />`,
        )
        .join('')}<input />`,
    );
    const [before, , , , after] = inputs();
    before!.focus();
    await keyboard.press('Tab');
    expect(document.activeElement).toBe(after);
  },
);

it('Tab reaches the radios once the selected one is gone, and only it when it is back', async () => {
  const group = show(
    `<uni-radio-group>${radio('a')}${radio('b')}${radio('c')}</uni-radio-group>`,
  );
  group.value = 'b';
  await news();
  const stops = () => inputs().map((input) => input.tabIndex);
  expect(stops()).toEqual([-1, 0, -1]);

  const selected = group.children[1]!;
  selected.remove();
  await news();
  expect(stops()).toEqual([0, 0]);

  group.append(selected);
  await news();
  expect(stops()).toEqual([-1, -1, 0]);
});

it('a parent checkbox counts the checkboxes that join, leave and lock', async () => {
  const group = show(
    `<uni-checkbox-group>${checkbox('parent')}${checkbox('value="a"')}</uni-checkbox-group>`,
  );
  group.value = ['a'];
  await news();
  const parent = () => [inputs()[0]!.checked, inputs()[0]!.indeterminate];
  expect(parent()).toEqual([true, false]);

  group.insertAdjacentHTML('beforeend', checkbox('value="b"'));
  await news();
  expect(parent()).toEqual([false, true]);

  const added = group.lastElementChild as Host;
  // One checkbox's change is told at once.
  added.isDisabled = true;
  expect(parent()).toEqual([true, false]);

  added.isDisabled = false;
  expect(parent()).toEqual([false, true]);

  added.remove();
  await news();
  expect(parent()).toEqual([true, false]);
});

it('a parent checkbox is right in the frame in which one joins or leaves, and nothing is reported', async () => {
  const group = show(
    `<uni-checkbox-group>${checkbox('parent')}${checkbox('value="a"')}</uni-checkbox-group>`,
  );
  group.value = ['a'];
  await news();
  const changes: unknown[] = [];
  group.addEventListener('valuechange', (event) => changes.push(event));
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const parent = () => [inputs()[0]!.checked, inputs()[0]!.indeterminate];

  await frame();
  group.insertAdjacentHTML('beforeend', checkbox('value="b"'));
  await frame();
  expect(parent()).toEqual([false, true]);
  group.lastElementChild!.remove();
  await frame();
  expect(parent()).toEqual([true, false]);
  expect(changes).toEqual([]);
  expect(group.value).toEqual(['a']);
});

it('checkboxes checked in their markup are the group’s value, and stay checked', async () => {
  const group = show(
    `<uni-checkbox-group>${['a', 'b', 'c']
      .map((value) => checkbox(`value="${value}"`, 'checked'))
      .join('')}</uni-checkbox-group>`,
  );
  // At once too: a page's script reads the value right after its imports.
  for (const wait of [undefined, news]) {
    await wait?.();
    expect(checked()).toEqual([true, true, true]);
    expect(group.value).toEqual(['a', 'b', 'c']);
  }
});

describe('a radio that learns something late', () => {
  const stops = () => inputs().map((input) => input.tabIndex);

  it('its value, after it connected: it is selected, and the only tab stop', async () => {
    const group = show(
      `<uni-radio-group name="plan">${radio('a')}</uni-radio-group>`,
    );
    group.value = 'late';
    await news();
    expect(stops()).toEqual([0]);

    group.insertAdjacentHTML(
      'beforeend',
      radio('late').replace(' value="late"', ''),
    );
    await news();
    expect(checked()).toEqual([false, false]);

    const added = group.lastElementChild!;
    added.setAttribute('value', 'late');
    await news();
    expect(checked()).toEqual([false, true]);
    expect(stops()).toEqual([-1, 0]);

    // And as it takes another value, Tab reaches both again.
    added.setAttribute('value', 'other');
    await news();
    expect(checked()).toEqual([false, false]);
    expect(stops()).toEqual([0, 0]);
  });

  it('its input, after it connected', async () => {
    const group = show(
      `<uni-radio-group name="plan">${radio('a')}<uni-radio value="b"></uni-radio></uni-radio-group>`,
    );
    group.value = 'b';
    await news();
    group.lastElementChild!.innerHTML =
      '<input data-element="Input" type="radio" />';
    await news();
    expect(checked()).toEqual([false, true]);
    expect(stops()).toEqual([-1, 0]);
    expect(inputs().map((input) => input.name)).toEqual(['plan', 'plan']);
  });

  it('the group’s name and disabled state, and its own', async () => {
    const group = show(
      `<uni-radio-group>${radio('a')}${radio('b')}</uni-radio-group>`,
    );
    group.value = 'a';
    await news();
    group.setAttribute('name', 'plan');
    group.lastElementChild!.setAttribute('disabled', '');
    await news();
    expect(inputs().map((input) => input.name)).toEqual(['plan', 'plan']);
    expect(inputs().map((input) => input.disabled)).toEqual([false, true]);
    expect(checked()).toEqual([true, false]);
    group.setAttribute('disabled', '');
    await news();
    expect(inputs().map((input) => input.disabled)).toEqual([true, true]);
  });

  it('its place: moved, the value and the tab stop go with it', async () => {
    const group = show(
      `<uni-radio-group>${radio('a')}${radio('b')}${radio('c')}</uni-radio-group>`,
    );
    group.value = 'a';
    await news();
    group.append(group.firstElementChild!);
    await news();
    expect(checked()).toEqual([false, false, true]);
    expect(stops()).toEqual([-1, -1, 0]);
    group.prepend(group.children[1]!);
    await news();
    expect(checked()).toEqual([false, false, true]);
    expect(stops()).toEqual([-1, -1, 0]);
  });

  it('the value that a form gives the group, and as a radio joins after it', async () => {
    const form = show(
      `<uni-form><form data-uni="form"><uni-radio-group name="plan">${radio('a')}</uni-radio-group></form></uni-form>`,
    );
    form.defaultValues = { plan: 'b' };
    await news();
    const group = page.querySelector('uni-radio-group')!;
    group.insertAdjacentHTML('beforeend', radio('b'));
    await news();
    expect(checked()).toEqual([false, true]);
    expect(stops()).toEqual([-1, 0]);
  });
});

describe('an input that comes after its element', () => {
  /** Members without inputs, in a group that runs. */
  const empty = (kind: 'radio' | 'checkbox', attributes = '') =>
    show(
      `<uni-${kind}-group name="plan" ${attributes}><div data-uni="${kind}-group">${[
        'a',
        'b',
        'c',
      ]
        .map((value) => `<uni-${kind} value="${value}"></uni-${kind}>`)
        .join('')}</div></uni-${kind}-group>`,
    );
  const fill = (group: Host, value: string, attributes = '') => {
    const host = group.querySelector(`[value="${value}"]`)!;
    const type = host.localName === 'uni-radio' ? 'radio' : 'checkbox';
    host.innerHTML = `<input data-element="Input" type="${type}" ${attributes} />`;
  };

  it('gives a radio group its default', async () => {
    const group = empty('radio');
    const changes: unknown[] = [];
    group.addEventListener('valuechange', (event) => changes.push(event));
    await news();
    fill(group, 'a');
    fill(group, 'b', 'checked');
    await news();
    expect(group.value).toBe('b');
    expect(sent()).toEqual(['b']);
    // A second one doesn't take it over, as at the start.
    fill(group, 'c', 'checked');
    await news();
    expect(group.value).toBe('b');
    expect(checked()).toEqual([false, true, false]);
    expect(changes).toEqual([]);
    // It is the default: a reset goes back to it.
    await pointer.click(inputs()[0]!);
    expect(sent()).toEqual(['a']);
    page.reset();
    await news();
    expect(sent()).toEqual(['b']);
  });

  it('gives a checkbox group each of them', async () => {
    const group = empty('checkbox');
    await news();
    fill(group, 'a', 'checked');
    await news();
    fill(group, 'b');
    fill(group, 'c', 'checked');
    await news();
    expect(group.value).toEqual(['a', 'c']);
    expect(checked()).toEqual([true, false, true]);
    expect(sent()).toEqual(['a', 'c']);
  });

  it.each(['radio', 'checkbox'] as const)(
    'changes no %s group that has a value',
    async (kind) => {
      const group = empty(kind);
      group.defaultValue = kind === 'radio' ? 'a' : ['a'];
      await news();
      fill(group, 'a');
      fill(group, 'b', 'checked');
      await news();
      expect(checked()).toEqual([true, false]);
      expect(sent()).toEqual(['a']);
    },
  );

  it.each(['radio', 'checkbox'] as const)(
    'changes no %s group in which somebody has chosen',
    async (kind) => {
      const group = empty(kind);
      await news();
      fill(group, 'a');
      await news();
      await pointer.click(inputs()[0]!);
      fill(group, 'b', 'checked');
      await news();
      expect(checked()).toEqual([true, false]);
      expect(sent()).toEqual(['a']);
    },
  );

  it('a checkbox group that somebody has emptied stays empty', async () => {
    const group = empty('checkbox');
    await news();
    fill(group, 'a');
    await news();
    await pointer.click(inputs()[0]!);
    await pointer.click(inputs()[0]!);
    fill(group, 'b', 'checked');
    await news();
    expect(sent()).toEqual([]);
  });
});

it('a checkbox alone takes the checked of an input that comes later', async () => {
  show('<uni-checkbox></uni-checkbox>');
  await news();
  page.firstElementChild!.innerHTML =
    '<input data-element="Input" type="checkbox" name="plan" value="yes" checked />';
  await news();
  expect(checked()).toEqual([true]);
  expect(sent()).toEqual(['yes']);
});
