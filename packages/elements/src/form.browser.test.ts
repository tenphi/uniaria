import { afterEach, describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';

import './calendar';
import './checkbox';
import './checkbox-group';
import './field';
import type { UniFieldElement } from './field';
import './form';
import './number-field';
import type { UniFormElement } from './form';
import './radio';
import './radio-group';
import type { UniRadioGroupElement } from './radio-group';
import './tag-field';
import './text-field';

afterEach(() => {
  document.body.replaceChildren();
});

const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const settle = async () => {
  await frames();
  await tick();
};

/** Parses `html` into a detached container, so tests can change it first. */
function parse(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

const formIn = (container: Element) =>
  container.querySelector<UniFormElement>('uni-form')!;
const stateOf = (container: Element) => formIn(container).instance.getState();
const inputNamed = (container: Element, name: string) =>
  container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

const HELD = `
  <uni-form><form data-uni="form" novalidate>
    <uni-text-field>
      <div data-uni="text-field">
        <label data-element="Label">Email</label>
        <input data-element="Input" name="email" value="" />
      </div>
    </uni-text-field>
    <uni-checkbox>
      <label data-uni="checkbox">
        <input data-element="Input" type="checkbox" name="terms" />
        <span data-element="Label">Terms</span>
      </label>
    </uni-checkbox>
    <uni-field>
      <label data-element="Label">Note</label>
      <input data-element="Control" name="note" value="" />
    </uni-field>
  </form></uni-form>`;

/** What the user entered before the elements upgraded. */
function holdValues(container: Element) {
  inputNamed(container, 'email').value = 'typed@x.com';
  inputNamed(container, 'terms').checked = true;
  inputNamed(container, 'note').value = 'typed note';
}

describe('values held before a field binds', () => {
  it('are the user’s change over the form’s defaults', async () => {
    const container = parse(HELD);
    formIn(container).defaultValues = { email: '', terms: false, note: '' };
    holdValues(container);
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({
      email: 'typed@x.com',
      terms: true,
      note: 'typed note',
    });
    expect(state.isDirty).toBe(true);
  });

  it('are the user’s change over the control’s own default', async () => {
    const container = parse(HELD);
    holdValues(container);
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({
      email: 'typed@x.com',
      terms: true,
      note: 'typed note',
    });
    // The composed fields' controls had defaults of their own.
    expect(state.defaultValues).toMatchObject({ email: '', terms: false });
    expect(state.isDirty).toBe(true);
  });
});

describe('a value typed before the form', () => {
  it('is the user’s change once the form is found', async () => {
    const container = parse(`
      <uni-form id="signup"></uni-form>
      <uni-text-field form="signup">
        <div data-uni="text-field">
          <label data-element="Label">Email</label>
          <input data-element="Input" name="email" />
        </div>
      </uni-text-field>`);
    const form = formIn(container);
    form.remove();
    document.body.append(container);
    await settle();
    inputNamed(container, 'email').focus();
    await userEvent.keyboard('typed');
    form.innerHTML = '<form data-uni="form" id="signup" novalidate></form>';
    container.prepend(form);
    await settle();
    expect(stateOf(container).values).toEqual({ email: 'typed' });
    expect(stateOf(container).isDirty).toBe(true);
    expect(inputNamed(container, 'email').value).toBe('typed');
  });
});

describe('a native control in a Field', () => {
  it('gives the form its markup’s value as the default', async () => {
    const container = parse(`
      <uni-form><form data-uni="form" novalidate>
        <uni-field>
          <label data-element="Label">Note</label>
          <input data-element="Control" name="note" value="hello" />
        </uni-field>
      </form></uni-form>`);
    document.body.append(container);
    await settle();
    expect(stateOf(container).values).toEqual({ note: 'hello' });
    expect(stateOf(container).defaultValues).toEqual({ note: 'hello' });
    expect(inputNamed(container, 'note').value).toBe('hello');
  });
});

const NUMBER = (value: string) => `
  <uni-form><form data-uni="form" novalidate>
    <uni-number-field>
      <div data-uni="number-field">
        <label data-element="Label">Quantity</label>
        <div data-element="Wrapper"><input data-element="Input" value="${value}" /></div>
        <input data-element="HiddenInput" type="hidden" name="quantity" />
      </div>
    </uni-number-field>
  </form></uni-form>`;

describe('a NumberField in a form', () => {
  const visible = (container: Element) =>
    container.querySelector<HTMLInputElement>('[data-element="Input"]')!;

  it('gives the form its markup’s number as the default', async () => {
    const container = parse(NUMBER('42'));
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({ quantity: 42 });
    expect(state.defaultValues).toEqual({ quantity: 42 });
    expect(state.isDirty).toBe(false);
    expect(visible(container).value).toBe('42');
  });

  it('takes digits typed before upgrade as the user’s change', async () => {
    const container = parse(NUMBER(''));
    visible(container).value = '7';
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({ quantity: 7 });
    expect(state.defaultValues).toEqual({ quantity: null });
    expect(state.isDirty).toBe(true);
    expect(visible(container).value).toBe('7');
  });
});

const SELECT = `
  <uni-form><form data-uni="form" novalidate>
    <uni-field>
      <label data-element="Label">Country</label>
      <select data-element="Control" name="country">
        <option value="us">US</option>
        <option value="fr">France</option>
      </select>
    </uni-field>
  </form></uni-form>`;

describe('a native select in a Field', () => {
  it('keeps the form’s default as it binds', async () => {
    const container = parse(SELECT);
    formIn(container).defaultValues = { country: 'fr' };
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({ country: 'fr' });
    expect(state.isDirty).toBe(false);
    expect(state.isTouched).toBe(false);
    expect(container.querySelector('select')!.value).toBe('fr');
  });

  it('is pristine without a default', async () => {
    const container = parse(SELECT);
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.isTouched).toBe(false);
    expect(state.canReset).toBe(false);
    expect(container.querySelector('select')!.value).toBe('us');
  });
});

const GROUPS = `
  <uni-form><form data-uni="form" novalidate>
    <uni-radio-group name="plan">
      <div data-uni="radio-group">
        <span data-element="Label">Plan</span>
        <uni-radio value="free"><label data-uni="radio"><input data-element="Input" type="radio" /><span data-element="Label">Free</span></label></uni-radio>
        <uni-radio value="pro"><label data-uni="radio"><input data-element="Input" type="radio" checked /><span data-element="Label">Pro</span></label></uni-radio>
      </div>
    </uni-radio-group>
    <uni-checkbox-group name="tags">
      <div data-uni="checkbox-group">
        <span data-element="Label">Tags</span>
        <uni-checkbox value="red"><label data-uni="checkbox"><input data-element="Input" type="checkbox" checked /><span data-element="Label">Red</span></label></uni-checkbox>
        <uni-checkbox value="blue"><label data-uni="checkbox"><input data-element="Input" type="checkbox" /><span data-element="Label">Blue</span></label></uni-checkbox>
        <uni-checkbox value="green"><label data-uni="checkbox"><input data-element="Input" type="checkbox" checked /><span data-element="Label">Green</span></label></uni-checkbox>
      </div>
    </uni-checkbox-group>
  </form></uni-form>`;

const checkedOf = (container: Element) =>
  [...container.querySelectorAll('input')].map((input) => input.checked);

describe('groups with checked markup in a form', () => {
  it('give the form their defaults', async () => {
    const container = parse(GROUPS);
    document.body.append(container);
    await settle();
    const state = stateOf(container);
    expect(state.values).toEqual({ plan: 'pro', tags: ['red', 'green'] });
    expect(state.defaultValues).toEqual({
      plan: 'pro',
      tags: ['red', 'green'],
    });
    expect(state.isDirty).toBe(false);
    expect(checkedOf(container)).toEqual([false, true, true, false, true]);
  });

  it('come back on reset', async () => {
    const container = parse(GROUPS);
    document.body.append(container);
    await settle();
    const form = formIn(container);
    form.setValue('plan', 'free');
    form.setValue('tags', []);
    await settle();
    expect(checkedOf(container)).toEqual([true, false, false, false, false]);
    form.reset();
    await settle();
    expect(stateOf(container).values).toEqual({
      plan: 'pro',
      tags: ['red', 'green'],
    });
    expect(checkedOf(container)).toEqual([false, true, true, false, true]);
  });

  it('yield to the form’s own defaults', async () => {
    const container = parse(GROUPS);
    formIn(container).defaultValues = { plan: 'free', tags: ['blue'] };
    document.body.append(container);
    await settle();
    expect(stateOf(container).values).toEqual({
      plan: 'free',
      tags: ['blue'],
    });
    expect(checkedOf(container)).toEqual([true, false, false, true, false]);
  });
});

describe('a group’s default over checked markup', () => {
  it('checks its radio outside a form too', async () => {
    const radios =
      parse(GROUPS).querySelector<UniRadioGroupElement>('uni-radio-group')!;
    radios.defaultValue = 'free';
    document.body.append(radios);
    await settle();
    expect(
      [...radios.querySelectorAll('input')].map((input) => input.checked),
    ).toEqual([true, false]);
  });
});

const ALONE = `
  <uni-form><form data-uni="form" novalidate>
    <div id="slot">
      <uni-field>
        <label data-element="Label">Email</label>
        <input data-element="Control" name="email" />
      </uni-field>
    </div>
  </form></uni-form>`;

describe('a field that binds again', () => {
  it('keeps a value set while it was away', async () => {
    const container = parse(ALONE);
    document.body.append(container);
    await settle();
    const field = container.querySelector<UniFieldElement>('uni-field')!;
    inputNamed(container, 'email').focus();
    await userEvent.keyboard('typed');
    await tick();
    field.remove();
    formIn(container).setValue('email', 'program');
    await tick();
    container.querySelector('#slot')!.append(field);
    await settle();
    expect(stateOf(container).values.email).toBe('program');
    expect(inputNamed(container, 'email').value).toBe('program');
  });

  it('keeps a reset made while it was away', async () => {
    const container = parse(ALONE);
    formIn(container).defaultValues = { email: 'default' };
    document.body.append(container);
    await settle();
    const field = container.querySelector<UniFieldElement>('uni-field')!;
    inputNamed(container, 'email').select();
    await userEvent.keyboard('typed');
    await tick();
    field.remove();
    formIn(container).reset();
    await tick();
    container.querySelector('#slot')!.append(field);
    await settle();
    expect(stateOf(container).values.email).toBe('default');
    expect(stateOf(container).isDirty).toBe(false);
  });

  it('takes the value of its new name', async () => {
    const container = parse(ALONE);
    formIn(container).defaultValues = { email: 'x', other: 'y' };
    document.body.append(container);
    await settle();
    container.querySelector<UniFieldElement>('uni-field')!.name = 'other';
    await settle();
    expect(stateOf(container).values).toEqual({ email: 'x', other: 'y' });
    expect(container.querySelector('input')!.value).toBe('y');
  });
});

const MOVED = `
  <div id="a">
    <uni-form><form data-uni="form" novalidate>
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">Email</label>
          <input data-element="Input" name="email" />
        </div>
      </uni-text-field>
    </form></uni-form>
  </div>
  <div id="b"></div>`;

describe('a form that restarts', () => {
  it('keeps defaults from setDefaultValues()', async () => {
    const container = parse(MOVED);
    document.body.append(container);
    await settle();
    formIn(container).setDefaultValues({ email: 'loaded@x.com' });
    await tick();
    container.querySelector('#b')!.append(formIn(container));
    await settle();
    expect(stateOf(container).values.email).toBe('loaded@x.com');
    expect(inputNamed(container, 'email').value).toBe('loaded@x.com');
  });

  it('keeps defaults from reset({ values })', async () => {
    const container = parse(MOVED);
    document.body.append(container);
    await settle();
    formIn(container).reset({ values: { email: 'new@x.com' } });
    await tick();
    container.querySelector('#b')!.append(formIn(container));
    await settle();
    expect(stateOf(container).values.email).toBe('new@x.com');
  });
});

describe('constraints', () => {
  it('accept a list in an email input with multiple', async () => {
    const container = parse(`
      <uni-form><form data-uni="form" novalidate>
        <uni-text-field>
          <div data-uni="text-field">
            <label data-element="Label">To</label>
            <input data-element="Input" name="to" type="email" multiple />
          </div>
        </uni-text-field>
      </form></uni-form>`);
    document.body.append(container);
    await settle();
    inputNamed(container, 'to').focus();
    await userEvent.keyboard('a@x.com,b@x.com');
    const result = await formIn(container).validate();
    expect(result.isValid).toBe(true);
  });
});

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
};

it('checks a field that had focus before its control was found, once it is left', async () => {
  const container = parse(`
    <uni-form><form data-uni="form" novalidate>
      <uni-field required>
        <label data-element="Label">Note</label>
        <input name="note" />
      </uni-field>
    </form></uni-form>`);
  document.body.append(container);
  const input = inputNamed(container, 'note');
  // As `autofocus` does, or a person quicker than the page's scripts.
  input.focus();
  input.dataset.element = 'Control';
  await settle();
  expect(stateOf(container).fields.note?.errors).toEqual([]);
  input.blur();
  await expect
    .poll(() => stateOf(container).fields.note?.errors)
    .toHaveLength(1);
});

it('shows on the items of a field what its form says', async () => {
  const container = parse(`
    <uni-form><form data-uni="form" novalidate>
      <uni-tag-field name="people">
        <div data-uni="tag-field">
          <label data-element="Label">People</label>
          <div data-element="TagList">
            <span data-element="Tag" data-key="ada">ada
              <button data-element="TagRemove" data-key="ada">×</button>
            </span>
          </div>
          <input data-element="Input" />
        </div>
      </uni-tag-field>
      <uni-calendar name="day">
        <div data-uni="calendar" aria-label="Day">
          <table data-element="Grid" data-key="0"></table>
        </div>
      </uni-calendar>
    </form></uni-form>`);
  document.body.append(container);
  const form = formIn(container);
  const tag = container.querySelector('[data-element="Tag"]')!;
  const remove = container.querySelector<HTMLElement>(
    '[data-element="TagRemove"]',
  )!;
  const grid = container.querySelector('[data-element="Grid"]')!;
  form.instance.actions.setValue('people', ['ada']);
  await expect.poll(() => tag.hasAttribute('data-removable')).toBe(true);
  expect(remove.hidden).toBe(false);

  form.isReadOnly = true;
  await expect.poll(() => tag.hasAttribute('data-readonly')).toBe(true);
  expect(tag.hasAttribute('data-removable')).toBe(false);
  expect(remove.hidden).toBe(true);

  form.instance.actions.setFieldErrors('day', ['Taken']);
  await expect.poll(() => grid.hasAttribute('data-invalid')).toBe(true);
});

describe('a submit button outside the form', () => {
  it('holds the blur’s check while pressed, so its click submits', async () => {
    const container = parse(`
      <uni-form><form data-uni="form" id="signup" novalidate>
        <uni-text-field required>
          <div data-uni="text-field">
            <label data-element="Label">Email</label>
            <input data-element="Input" name="email" />
            <p data-element="Error"><span data-element="ErrorText"></span></p>
          </div>
        </uni-text-field>
      </form></uni-form>
      <button id="send" type="submit" form="signup">Send</button>`);
    document.body.append(container);
    await settle();
    let submits = 0;
    container.querySelector('form')!.addEventListener('submit', () => {
      submits++;
    });
    inputNamed(container, 'email').focus();
    await mouse.uniPointerDown('#send', 'left');
    await tick();
    expect(stateOf(container).fields.email?.errors).toEqual([]);
    await mouse.uniPointerUp('left');
    await settle();
    expect(submits).toBe(1);
  });
});

describe('a control the browser bars from validation', () => {
  it('isn’t checked when natively disabled or read-only', async () => {
    const container = parse(`
      <uni-form><form data-uni="form" novalidate>
        <uni-field required>
          <label data-element="Label">Code</label>
          <input data-element="Control" name="code" disabled />
        </uni-field>
        <uni-field required>
          <label data-element="Label">Note</label>
          <input data-element="Control" name="note" readonly />
        </uni-field>
        <fieldset disabled>
          <uni-text-field required>
            <div data-uni="text-field">
              <label data-element="Label">Email</label>
              <input data-element="Input" name="email" />
            </div>
          </uni-text-field>
        </fieldset>
      </form></uni-form>`);
    document.body.append(container);
    await settle();
    const result = await formIn(container).validate();
    expect(result.isValid).toBe(true);
  });

  it('is checked once enabled', async () => {
    const container = parse(`
      <uni-form><form data-uni="form" novalidate>
        <fieldset disabled>
          <uni-text-field required>
            <div data-uni="text-field">
              <label data-element="Label">Email</label>
              <input data-element="Input" name="email" />
            </div>
          </uni-text-field>
        </fieldset>
      </form></uni-form>`);
    document.body.append(container);
    await settle();
    container.querySelector('fieldset')!.disabled = false;
    const result = await formIn(container).validate();
    expect(result.isValid).toBe(false);
  });
});
