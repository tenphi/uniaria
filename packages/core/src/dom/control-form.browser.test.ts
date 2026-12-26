/** `followForm()`: the events of whichever form a control has (#666). */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { followForm } from './control-form';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const element = <T extends HTMLElement>(html: string) => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.firstElementChild as T;
};
const formOf = (id: string) => element<HTMLFormElement>(`<form id="${id}">`);
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

/** Follows a control's form, and logs what it hears. */
function follow(control: HTMLElement, log: string[] = [], name = '') {
  const note = (event: Event) => log.push(name + event.type);
  const stop = followForm(control, {
    reset: note,
    submit: note,
    formdata: note,
  });
  stops.push(stop);
  return { log, stop };
}

/** Everything a form can send. */
function sendAll(form: HTMLFormElement) {
  form.addEventListener('submit', (event) => event.preventDefault(), {
    once: true,
  });
  form.requestSubmit();
  new FormData(form);
  form.reset();
}

it('hears the form it has at that moment, and no other', () => {
  const input = element<HTMLInputElement>('<input form="b">');
  const a = formOf('a');
  document.body.append(a, input);
  const { log } = follow(input);
  sendAll(a);
  expect(log).toEqual([]);
  const b = formOf('b');
  document.body.append(b);
  sendAll(b);
  expect(log).toEqual(['submit', 'formdata', 'reset']);
  input.setAttribute('form', 'a');
  sendAll(b);
  expect(log).toHaveLength(3);
  sendAll(a);
  expect(log).toHaveLength(6);
});

it('hears a form in its shadow root', () => {
  const root = document.body
    .appendChild(document.createElement('div'))
    .attachShadow({ mode: 'open' });
  const input = element<HTMLInputElement>('<input form="a">');
  root.append(input);
  const { log } = follow(input);
  const form = formOf('a');
  root.append(form);
  sendAll(form);
  expect(log).toEqual(['submit', 'formdata', 'reset']);
});

it.each([
  ['around it', '<form id="a"><input></form>', false],
  ['elsewhere on the page', '<input form="a">', true],
])(
  'rendered apart and put in the page later, hears a form %s once',
  (_, html, isElsewhere) => {
    const box = document.createElement('div');
    box.innerHTML = html;
    const { log } = follow(box.querySelector('input')!);
    document.body.append(box);
    if (isElsewhere) document.body.append(formOf('a'));
    sendAll(document.querySelector('form')!);
    expect(log).toEqual(['submit', 'formdata', 'reset']);
  },
);

const PLACES: Record<string, () => Node> = {
  'the same place': () => document.body,
  'a shadow root': () =>
    document.body
      .appendChild(document.createElement('div'))
      .attachShadow({ mode: 'open' }),
  'another document': () =>
    document.body.appendChild(document.createElement('iframe')).contentDocument!
      .body,
};

describe.each(Object.entries(PLACES))('moved to %s', (_, placeOf) => {
  it('with its form, hears it on', () => {
    const form = element<HTMLFormElement>('<form><input></form>');
    document.body.append(form);
    const { log } = follow(form.querySelector('input')!);
    placeOf().appendChild(form);
    sendAll(form);
    expect(log).toEqual(['submit', 'formdata', 'reset']);
  });

  it('with a form that came later, hears it on if it was clicked before', () => {
    const box = document.createElement('div');
    const input = element<HTMLInputElement>('<input type="checkbox" form="a">');
    box.append(input);
    document.body.append(box);
    const { log } = follow(input);
    const form = formOf('a');
    box.append(form);
    input.click();
    placeOf().appendChild(box);
    sendAll(form);
    expect(log).toEqual(['submit', 'formdata', 'reset']);
  });

  it.each(['focused', 'clicked'])(
    'with a form that came later, hears it once %s there',
    (how) => {
      const box = document.createElement('div');
      const input = element<HTMLInputElement>('<input type="checkbox">');
      input.setAttribute('form', 'a');
      box.append(input);
      document.body.append(box);
      const { log } = follow(input);
      const form = formOf('a');
      box.append(form);
      placeOf().appendChild(box);
      if (how === 'clicked') input.click();
      else input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      sendAll(form);
      expect(log).toEqual(['submit', 'formdata', 'reset']);
    },
  );
});

it('hears a reset once every listener had its say, before the browser resets', () => {
  const form = element<HTMLFormElement>('<form><input value="a"></form>');
  document.body.append(form);
  const input = form.querySelector('input')!;
  input.value = 'b';
  const log: string[] = [];
  stops.push(
    followForm(input, { reset: () => log.push(`field ${input.value}`) }),
  );
  const onWindow = () => log.push('window');
  addEventListener('reset', onWindow);
  form.reset();
  removeEventListener('reset', onWindow);
  expect([...log, input.value]).toEqual(['window', 'field b', 'a']);
});

it('hears no reset that a listener prevents, however late', () => {
  const form = element<HTMLFormElement>('<form><input></form>');
  document.body.append(form);
  const { log } = follow(form.querySelector('input')!);
  const prevent = (event: Event) => event.preventDefault();
  addEventListener('reset', prevent);
  form.reset();
  removeEventListener('reset', prevent);
  expect(log).toEqual([]);
});

it('hears one that a listener stops at the form, in the next task', async () => {
  const form = element<HTMLFormElement>('<form><input></form>');
  document.body.append(form);
  const { log } = follow(form.querySelector('input')!);
  form.addEventListener('reset', (event) => event.stopImmediatePropagation());
  form.reset();
  await nextTask();
  expect(log).toEqual(['reset']);
});

it('stopped, it hears nothing more, a reset on its way neither', async () => {
  const form = element<HTMLFormElement>('<form><input></form>');
  document.body.append(form);
  const { log, stop } = follow(form.querySelector('input')!);
  form.addEventListener('reset', (event) => event.stopPropagation(), {
    once: true,
  });
  form.reset();
  stop();
  await nextTask();
  // Nor does it look for its form again.
  form.querySelector('input')!.click();
  form
    .querySelector('input')!
    .dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  sendAll(form);
  expect(log).toEqual([]);
});

it('a page has the same three listeners for any number of controls', () => {
  const add = vi.spyOn(document, 'addEventListener');
  const remove = vi.spyOn(document, 'removeEventListener');
  const form = element<HTMLFormElement>(`<form>${'<input>'.repeat(50)}</form>`);
  document.body.append(form);
  const all = [...form.querySelectorAll('input')].map((each) => follow(each));
  expect(add.mock.calls.map(([type]) => type)).toEqual([
    'reset',
    'submit',
    'formdata',
  ]);
  form.reset();
  expect(all.every(({ log }) => log.length === 1)).toBe(true);
  for (const { stop } of all) {
    expect(remove).not.toHaveBeenCalled();
    stop();
  }
  expect(remove).toHaveBeenCalledTimes(3);
});

it("one control's error keeps the event from no other", () => {
  const form = element<HTMLFormElement>('<form><input><input></form>');
  document.body.append(form);
  const [first, second] = form.querySelectorAll('input');
  const errors: string[] = [];
  const onError = (event: ErrorEvent) => {
    errors.push(event.message);
    event.preventDefault();
  };
  addEventListener('error', onError);
  const fail = () => {
    throw new Error('no');
  };
  stops.push(followForm(first!, { reset: fail, submit: fail, formdata: fail }));
  const { log } = follow(second!);
  sendAll(form);
  removeEventListener('error', onError);
  expect(log).toEqual(['submit', 'formdata', 'reset']);
  expect(errors).toHaveLength(3);
});

/** Whole numbers below `end`, the same in each run. */
function numbers(seed: number) {
  let at = seed * 7919;
  return (end: number) => (at = (at * 48271) % 2147483647) % end;
}

it('hears what the browser resets, whatever became of the forms', async () => {
  for (let seed = 1; seed <= 150; seed++) {
    const next = numbers(seed);
    const box = document.createElement('div');
    const isInShadow = seed % 3 === 0;
    const root = isInShadow ? box.attachShadow({ mode: 'open' }) : box;
    document.body.append(box);
    const forms = [formOf('a'), formOf('b'), formOf('')];
    const input = element<HTMLInputElement>('<input value="first">');
    const log: string[] = [];
    const steps: string[] = [];
    const places = [root, ...Object.values(PLACES).map((placeOf) => placeOf())];
    const pick = () => forms[next(forms.length)]!;
    root.append(input);
    const { stop } = follow(input, log);
    for (let step = 0; step < 25; step++) {
      const form = pick();
      const name = ['a', 'b', 'c', ''][next(4)]!;
      switch (next(9)) {
        case 0:
          steps.push('a form comes, or goes to another place');
          root.insertBefore(form, root.childNodes[next(2)] ?? null);
          break;
        case 1:
          steps.push('a form goes');
          if (!form.contains(input)) form.remove();
          break;
        case 2:
          steps.push(`a form is called "${name}"`);
          form.id = name;
          break;
        case 3:
          steps.push(`the input names "${name}"`);
          if (name) input.setAttribute('form', name);
          else input.removeAttribute('form');
          break;
        case 4:
          steps.push('the input goes into a form');
          if (form.isConnected) form.append(input);
          else root.append(input);
          break;
        case 5: {
          steps.push('a form moves to another root with all it has');
          places[next(places.length)]!.appendChild(form);
          break;
        }
        default: {
          steps.push('a person goes to the input, and a reset');
          input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
          input.value = 'changed';
          log.length = 0;
          const isStopped = next(4) === 0;
          const onReset = (event: Event) => event.stopPropagation();
          if (isStopped) form.addEventListener('reset', onReset);
          form.reset();
          if (isStopped) await nextTask();
          form.removeEventListener('reset', onReset);
          expect(log.length, steps.join(', ')).toBe(
            input.value === 'first' ? 1 : 0,
          );
        }
      }
    }
    stop();
    document.body.replaceChildren();
  }
});

describe('a group of controls', () => {
  /** A group with inputs, each with the `form` attribute given. */
  const groupOf = (...forms: readonly string[]) => {
    const group = document.createElement('div');
    for (const form of forms) {
      const input = document.createElement('input');
      if (form) input.setAttribute('form', form);
      group.append(input);
    }
    const log: string[] = [];
    const note = (event: Event) => log.push(event.type);
    return {
      group,
      log,
      start: () =>
        stops.push(
          followForm(
            group,
            { reset: note, submit: note, formdata: note },
            () => [...group.querySelectorAll('input')],
          ),
        ),
    };
  };

  it('hears each form that one of them has, once', () => {
    const { group, log, start } = groupOf('a', 'a', 'b');
    const [a, b, around] = [formOf('a'), formOf('b'), formOf('c')];
    around.append(group);
    document.body.append(around, a, b);
    start();
    sendAll(a);
    expect(log).toEqual(['submit', 'formdata', 'reset']);
    sendAll(b);
    expect(log).toHaveLength(6);
    sendAll(around);
    expect(log).toHaveLength(6);
  });

  it('starts without a search for its controls', () => {
    const controls = vi.fn(() => []);
    const form = formOf('a');
    const group = form.appendChild(document.createElement('div'));
    document.body.append(form);
    stops.push(followForm(group, {}, controls));
    expect(controls).not.toHaveBeenCalled();
  });

  it.each(Object.entries(PLACES))(
    'without any it has the form around it, also moved to %s',
    (_, placeOf) => {
      const { group, log, start } = groupOf();
      const form = formOf('a');
      form.append(group);
      document.body.append(form);
      start();
      placeOf().appendChild(form);
      sendAll(form);
      expect(log).toEqual(['submit', 'formdata', 'reset']);
    },
  );
});
