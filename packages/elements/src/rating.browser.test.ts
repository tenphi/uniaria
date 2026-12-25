/**
 * `<uni-rating>` where its conformance scenarios can't go: a Form, a star
 * picked before the element started, and what one that goes away leaves behind.
 */

import { createAgent } from '@uniaria/core/agent';
import { createHistory } from '@uniaria/core/history';
import { rating } from '@uniaria/core/rating';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { comeBack } from '../../core/src/dom/restored.fixture';

import './form';
import type { UniFormElement } from './form';
import './rating';
import type { UniRatingElement } from './rating';

const stars = (keys: (star: number) => number[] = (star) => [star]) =>
  [1, 2, 3, 4, 5]
    .map(
      (star) =>
        `<span data-element="Star" data-key="${star}" style="position: relative">${keys(
          star,
        )
          .map(
            (key) =>
              `<input data-element="Input" data-key="${key}" type="radio">`,
          )
          .join('')}</span>`,
    )
    .join('');
const markup = (attributes = '', inner = stars()) => `
  <uni-rating name="quality" ${attributes}>
    <div data-uni="rating">
      <span data-element="Label">Quality</span>
      ${inner}
      <button data-element="Clear" type="button">×</button>
      <p data-element="Error"><span data-element="ErrorText"></span></p>
    </div>
  </uni-rating>`;

const hostOf = () => document.querySelector<UniRatingElement>('uni-rating')!;
const radios = () => [
  ...document.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
];
const checked = () =>
  radios()
    .filter((radio) => radio.checked)
    .map((radio) => radio.value);
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.replaceChildren();
});

describe('in a Form', () => {
  const inForm = (values: object, attributes = '') => {
    document.body.innerHTML = `<uni-form><form data-uni="form">${markup(
      attributes,
    )}</form></uni-form>`;
    const form = document.querySelector<UniFormElement>('uni-form')!;
    Object.assign(form, { defaultValues: values });
    return form;
  };

  it('keeps an average until a star is picked', async () => {
    const form = inForm({ quality: 4.2 });
    await wait();
    expect(form.instance.getState().values).toEqual({ quality: 4.2 });
    expect(checked()).toEqual(['4']);
    expect(form.instance.getState().isDirty).toBe(false);
    radios()[2]!.click();
    expect(form.instance.getState().values).toEqual({ quality: 3 });
    expect(checked()).toEqual(['3']);
  });

  it('lets no required rating through that is none, 0 included', async () => {
    for (const quality of [undefined, null, 0]) {
      const form = inForm({ quality }, 'required');
      await wait();
      expect((await form.validate()).isValid, String(quality)).toBe(false);
      radios()[0]!.click();
      expect((await form.validate()).isValid, String(quality)).toBe(true);
    }
  });
});

describe('before the element starts', () => {
  it('a star someone picked is the rating, and is reported', async () => {
    const template = document.createElement('template');
    template.innerHTML = markup();
    const host =
      template.content.querySelector<UniRatingElement>('uni-rating')!;
    const picked = host.querySelectorAll('input')[3]!;
    picked.checked = true;
    const events: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      events.push((event as CustomEvent).detail),
    );
    document.body.append(host);
    await wait();
    expect(checked()).toEqual(['4']);
    expect(hostOf().instance.getState().value).toBe(4);
    expect(events).toEqual([4]);
  });
});

describe('after Back', () => {
  it.each([
    [
      '',
      markup(
        'step="0.5"',
        stars((star) => [star - 0.5, star]),
      ),
      '3.5',
    ],
    [
      ' in a Form',
      `<uni-form><form>${markup('default-value="2"')}</form></uni-form>`,
      '4',
    ],
  ])(
    'a star put back%s is the rating, reported once',
    async (_where, html, key) => {
      const restore = comeBack();
      document.body.innerHTML = html;
      const events: unknown[] = [];
      const host = hostOf();
      host.addEventListener('valuechange', (event) => events.push(event));
      await wait(50);
      const picked = radios().find((radio) => radio.value === key)!;
      await restore(() => (picked.checked = true));
      await wait(50);
      expect(checked()).toEqual([key]);
      expect(hostOf().instance.getState().value).toBe(Number(key));
      expect(events).toHaveLength(1);
      vi.restoreAllMocks();
    },
  );

  it('a value the page sets meanwhile stays', async () => {
    const restore = comeBack();
    document.body.innerHTML = markup('default-value="1"');
    await wait(50);
    await restore(
      () => (radios()[4]!.checked = true),
      () => (hostOf().value = 2),
    );
    await wait(50);
    expect(checked()).toEqual(['2']);
    vi.restoreAllMocks();
  });
});

describe('a half that is none for a while', () => {
  it('unchecks no star as it is one again', async () => {
    document.body.innerHTML = `<form>${markup(
      'step="0.5"',
      stars((star) => [star - 0.5, star]),
    )}</form>`;
    await wait();
    const half = document.querySelector<HTMLInputElement>('[data-key="2.5"]')!;
    // Before the half in the page, so it is written first.
    const first = document.querySelector<HTMLInputElement>(
      'input[data-key="1"]',
    )!;
    half.click();
    hostOf().step = 1;
    await wait();
    first.click();
    hostOf().step = 0.5;
    await wait();
    const form = document.querySelector('form')!;
    expect(new FormData(form).getAll('quality')).toEqual(['1']);
  });
});

describe('a clear that the app cancelled', () => {
  it('says nothing at a later reset', async () => {
    document.body.innerHTML = `<form>${markup()}</form>`;
    await wait();
    radios()[2]!.click();
    radios()[2]!.focus();
    hostOf().addEventListener(
      'valuechange',
      (event) => event.preventDefault(),
      {
        once: true,
      },
    );
    radios()[2]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }),
    );
    await wait();
    expect(checked()).toEqual(['3']);
    document.querySelector('form')!.reset();
    await wait(300);
    expect(checked()).toEqual([]);
    expect(document.body.textContent).not.toContain('No rating');
  });
});

describe('in a browser that gives a pressed radio no focus', () => {
  it('a press focuses the star and still picks it', async () => {
    document.body.innerHTML = markup('default-value="4"');
    await wait();
    const input = radios()[1]!;
    // As Safari does: nothing moves focus before the button is up.
    for (const type of ['mousedown', 'mouseup']) {
      input.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    }
    input.click();
    expect(document.activeElement).toBe(input);
    expect(checked()).toEqual(['2']);
    expect(hostOf().instance.getState().value).toBe(2);
  });
});

describe('a mouse', () => {
  const fire = (target: Element, type: string, init: MouseEventInit = {}) =>
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, ...init }),
    );

  it('released over a star it was not pressed on moves no focus', async () => {
    document.body.innerHTML = `<input id="review">${markup('default-value="4"')}`;
    await wait();
    const review = document.querySelector<HTMLInputElement>('#review')!;
    review.focus();
    const [first, second, third] = radios();
    // Text being selected, let go over a star.
    fire(review, 'mousedown');
    fire(third!, 'mouseup');
    expect(document.activeElement).toBe(review);
    // From one star to another.
    fire(first!, 'mousedown');
    fire(second!, 'mouseup');
    expect(document.activeElement).toBe(review);
    // Let go outside, then text again.
    fire(first!, 'mousedown');
    fire(document.body, 'mouseup');
    fire(review, 'mousedown');
    fire(first!, 'mouseup');
    expect(document.activeElement).toBe(review);
    // The page keeps the press from moving focus.
    hostOf().addEventListener('mousedown', (event) => event.preventDefault());
    fire(first!, 'mousedown');
    fire(first!, 'mouseup');
    expect(document.activeElement).toBe(review);
  });

  it.each([
    ['whole', '', undefined],
    ['half', 'step="0.5"', (star: number) => [star - 0.5, star]],
  ])('picks a %s star in its corners too', async (_name, attributes, keys) => {
    document.body.innerHTML = `<style>[data-element="Star"] {
      display: inline-block; width: 40px; height: 40px }</style>${markup(
        attributes,
        stars(keys),
      )}`;
    await wait();
    for (const radio of radios()) {
      const { left, top, right, bottom } = radio.getBoundingClientRect();
      for (const x of [left + 1, right - 1]) {
        for (const y of [top + 1, bottom - 1]) {
          expect(document.elementFromPoint(x, y)).toBe(radio);
        }
      }
    }
  });

  describe.each(['ltr', 'rtl'] as const)('in a page from %s', (dir) => {
    const isRtl = dir === 'rtl';
    /** Each radio of the first star: from its start, its top, and its size. */
    const boxes = async (style: string, keys?: (star: number) => number[]) => {
      document.body.innerHTML = `<style>[data-element="Star"] {
        display: inline-block; width: 40px; height: 40px }</style>
        <div dir="${dir}">${markup(
          keys && 'step="0.5"',
          stars(keys).replaceAll('<input', `<input style="${style}"`),
        )}</div>`;
      await wait();
      const star = document.querySelector('[data-element="Star"]')!;
      const own = star.getBoundingClientRect();
      return [...star.querySelectorAll('input')].map((radio) => {
        const box = radio.getBoundingClientRect();
        return [
          isRtl ? own.right - box.right : box.left - own.left,
          box.top - own.top,
          box.width,
          box.height,
        ].map(Math.round);
      });
    };

    it.each([
      ['', [0, 0, 40, 40]],
      [isRtl ? 'right: 4px' : 'left: 4px', [4, 0, 40, 40]],
      ['inset-inline-start: 4px', [4, 0, 40, 40]],
      ['inset: -4px', [-4, -4, 40, 40]],
      ['width: 44px; height: 44px', [0, 0, 44, 44]],
      ['inline-size: 44px; block-size: 44px', [0, 0, 44, 44]],
      ['margin-top: 3px', [0, 3, 40, 40]],
    ])('a radio takes the style "%s"', async (style, expected) => {
      expect(await boxes(style)).toEqual([expected]);
    });

    it.each([
      ['', 0, 0],
      ['left: 0', 0, 0],
      ['right: 0', 0, 0],
      ['inset: 0', 0, 0],
      ['inset-inline-start: 0', 0, 0],
      ['inset: -4px', -4, -4],
      ['height: 40px', 0, 0],
    ])('each half keeps its side with "%s"', async (style, start, top) => {
      expect(await boxes(style, (star) => [star - 0.5, star])).toEqual([
        [start, top, 20, 40],
        [start + 20, top, 20, 40],
      ]);
    });
  });

  it('reaches what lies over the stars', async () => {
    // A sticky header, which comes first in the page.
    document.body.innerHTML = `<style>[data-element="Star"] {
        display: inline-block; width: 40px; height: 40px }</style><div id="bar"
      style="position: fixed; inset: 0; z-index: 1"></div>${markup()}`;
    await wait();
    const { left, top, width, height } = radios()[0]!.getBoundingClientRect();
    expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(
      document.querySelector('#bar'),
    );
  });

  const point = (
    target: Element,
    type: string,
    pointerType: string,
    relatedTarget: Element | null = null,
  ) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: type === 'pointerover',
        pointerType,
        relatedTarget,
      }),
    );
  const preview = () => hostOf().instance.getState().previewValue;

  it('that rests on a star previews nothing after a tap elsewhere', async () => {
    document.body.innerHTML = `${markup()}<button id="other">Other</button>`;
    await wait();
    point(radios()[2]!, 'pointerenter', 'mouse');
    await wait();
    expect(preview()).toBe(3);
    point(document.querySelector('#other')!, 'pointerover', 'mouse');
    expect(preview()).toBe(3);
    point(document.querySelector('#other')!, 'pointerover', 'touch');
    expect(preview()).toBeNull();
  });

  it('that goes to a disabled radio, or out, ends the preview', async () => {
    document.body.innerHTML = markup();
    await wait();
    const [first, second] = radios();
    point(first!, 'pointerenter', 'mouse');
    point(first!, 'pointerleave', 'mouse', second);
    expect(preview()).toBe(1);
    point(second!, 'pointerenter', 'mouse');
    expect(preview()).toBe(2);
    point(second!, 'pointerleave', 'mouse', document.body);
    expect(preview()).toBeNull();
  });
});

describe('the tab stop', () => {
  const stops = () =>
    radios()
      .filter((radio) => radio.tabIndex === 0)
      .map((radio) => radio.dataset.key);

  it('is only the star in focus while nothing is rated', async () => {
    document.body.innerHTML = markup('default-value="3"');
    await wait();
    expect(stops()).toEqual(['3']);
    radios()[2]!.focus();
    radios()[2]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }),
    );
    await wait();
    expect(checked()).toEqual([]);
    expect(stops()).toEqual(['3']);
    radios()[2]!.blur();
    await wait();
    expect(stops()).toEqual(['1', '2', '3', '4', '5']);
  });

  /** Firefox tells nothing of a radio in focus that gets hidden or disabled. */
  const untold = async (change: () => void) => {
    const swallow = (event: Event) => event.stopImmediatePropagation();
    for (const type of ['blur', 'focusout']) {
      window.addEventListener(type, swallow, true);
    }
    change();
    await wait(50);
    for (const type of ['blur', 'focusout']) {
      window.removeEventListener(type, swallow, true);
    }
  };

  it('is every star again once the one in focus is none', async () => {
    document.body.innerHTML = markup();
    await wait();
    radios()[4]!.focus();
    await wait();
    expect(stops()).toEqual(['5']);
    await untold(() => (hostOf().maxValue = 3));
    expect(stops().slice(0, 3)).toEqual(['1', '2', '3']);
    expect(document.querySelector('[data-focused]')).toBeNull();
  });

  it('is every star again once the page takes the one in focus away', async () => {
    document.body.innerHTML = markup();
    await wait();
    radios()[4]!.focus();
    await wait();
    await untold(() => radios()[4]!.remove());
    expect(stops()).toEqual(['1', '2', '3', '4']);
  });

  it.each(['isReadOnly', 'isDisabled'] as const)(
    'no star has the focus once %s is set',
    async (name) => {
      document.body.innerHTML = markup();
      await wait();
      radios()[1]!.focus();
      await wait();
      await untold(() => (hostOf()[name] = true));
      for (const mark of ['data-focused', 'data-focus-within']) {
        expect(document.querySelector(`[${mark}]`)).toBeNull();
      }
      expect(hostOf().instance.getState().isFocusWithin).toBe(false);
    },
  );
});

describe('an agent', () => {
  const act = async (value: unknown) => {
    const result = await createAgent().act({
      steps: [{ ref: 'Quality', action: 'setValue', args: [value] }],
    });
    return JSON.stringify(result);
  };

  it('sets a number, also as text, and hears what is none', async () => {
    document.body.innerHTML = markup();
    await wait();
    await act('4');
    expect(checked()).toEqual(['4']);
    for (const given of [7, 2.5, '', 'four', 0]) {
      expect(await act(given)).toContain('from 1 to 5 in steps of 1');
      expect(checked()).toEqual(['4']);
    }
  });

  it('can undo a first rating without a clear button', async () => {
    document.body.innerHTML = markup().replace(/<button.*button>/, '');
    await wait();
    const agent = createAgent();
    const history = createHistory(agent);
    await agent.act({
      steps: [{ ref: 'Quality', action: 'setValue', args: [4] }],
    });
    expect(checked()).toEqual(['4']);
    expect(await history.seek(0)).toEqual([]);
    expect(checked()).toEqual([]);
    history.destroy();
  });
});

describe('a star that is none', () => {
  it('is hidden, and so is its radio', async () => {
    document.body.innerHTML = markup('max-value="3"');
    await wait();
    const isShown = (element: Element) => !element.hasAttribute('hidden');
    const shown = () => [
      [...document.querySelectorAll('[data-element="Star"]')].filter(isShown)
        .length,
      radios().filter(isShown).length,
    ];
    expect(shown()).toEqual([3, 3]);
    expect(radios()[4]!.type).toBe('radio');
    expect(radios()[4]!.disabled).toBe(true);
    hostOf().maxValue = 5;
    await wait();
    expect(shown()).toEqual([5, 5]);
    expect(radios()[4]!.disabled).toBe(false);
  });
});

describe('a star checked in the markup', () => {
  const marked = (key: number, attributes = '') =>
    markup(attributes).replace(
      `data-key="${key}" type="radio"`,
      `data-key="${key}" type="radio" checked`,
    );

  it('is the default, for a reset too, and is not reported', async () => {
    const events: unknown[] = [];
    document.body.addEventListener('valuechange', (event) => {
      events.push((event as CustomEvent).detail);
    });
    document.body.innerHTML = `<form>${marked(3)}</form>`;
    await wait();
    expect(checked()).toEqual(['3']);
    expect(hostOf().instance.getState().value).toBe(3);
    expect(events).toEqual([]);
    radios()[4]!.click();
    expect(checked()).toEqual(['5']);
    document.querySelector('form')!.reset();
    await wait();
    expect(checked()).toEqual(['3']);
    expect(events).toEqual([5, 3]);
  });

  it('gives way to default-value', async () => {
    document.body.innerHTML = marked(3, 'default-value="2"');
    await wait();
    expect(checked()).toEqual(['2']);
  });

  it('is a default of a Form', async () => {
    document.body.innerHTML = `<uni-form><form data-uni="form">${marked(3)}</form></uni-form>`;
    await wait();
    expect(checked()).toEqual(['3']);
    const form = document.querySelector<UniFormElement>('uni-form')!;
    expect(form.instance.getState().values.quality).toBe(3);
    expect(form.instance.getState().isDirty).toBe(false);
  });

  it('stays the default where somebody picked another one before', async () => {
    const template = document.createElement('template');
    template.innerHTML = `<form>${marked(3)}</form>`;
    template.content.querySelectorAll('input')[1]!.checked = true;
    document.body.append(template.content);
    await wait();
    expect(checked()).toEqual(['2']);
    document.querySelector('form')!.reset();
    await wait();
    expect(checked()).toEqual(['3']);
  });
});

describe('a name of the page', () => {
  it('is on the root again after read-only', async () => {
    document.body.innerHTML = markup('default-value="4"').replace(
      'data-uni="rating"',
      'data-uni="rating" aria-label="Quality of the food"',
    );
    await wait();
    const root = document.querySelector('[data-uni="rating"]')!;
    for (let times = 0; times < 2; times++) {
      hostOf().isReadOnly = true;
      await wait();
      expect(root.getAttribute('aria-label')).toBe('4 out of 5 stars');
      hostOf().isReadOnly = false;
      await wait();
      expect(root.getAttribute('aria-label')).toBe('Quality of the food');
    }
  });

  it('that the page changes later stays', async () => {
    document.body.innerHTML = markup('default-value="4"').replace(
      'data-uni="rating"',
      'data-uni="rating" aria-label="Food"',
    );
    await wait();
    const root = document.querySelector('[data-uni="rating"]')!;
    for (const [before, after] of [
      ['Food', 'Drinks'],
      ['Drinks', 'Service'],
    ]) {
      expect(root.getAttribute('aria-label')).toBe(before);
      hostOf().isReadOnly = true;
      await wait();
      // Not once it is another star's.
      hostOf().value = 3;
      await wait();
      expect(root.getAttribute('aria-label')).toBe('3 out of 5 stars');
      hostOf().isReadOnly = false;
      await wait();
      expect(root.getAttribute('aria-label')).toBe(before);
      root.setAttribute('aria-label', after!);
      radios()[1]!.focus();
      hostOf().value = 5;
      await wait();
      expect(root.getAttribute('aria-label')).toBe(after);
    }
  });

  it('is not the one an average has for a page without scripts', async () => {
    document.body.innerHTML = markup('default-value="4" readonly').replace(
      'data-uni="rating"',
      'data-uni="rating" aria-label="4 out of 5 stars"',
    );
    await wait();
    hostOf().isReadOnly = false;
    await wait();
    expect(
      document.querySelector('[data-uni="rating"]')!.hasAttribute('aria-label'),
    ).toBe(false);
  });
});

describe('mounting', () => {
  it('writes each radio a few times, however many there are', async () => {
    const connect = vi.spyOn(rating, 'connectItem');
    document.body.innerHTML = markup(
      'step="0.5"',
      stars((star) => [star - 0.5, star]),
    );
    await wait();
    const calls = connect.mock.calls.length;
    connect.mockRestore();
    // 10 radios and 5 stars.
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(15 * 5);
  });
});

describe('an element that goes away', () => {
  it('keeps the value it got meanwhile, whatever star was picked', async () => {
    document.body.innerHTML = markup();
    await wait();
    const host = hostOf();
    const events: unknown[] = [];
    host.addEventListener('valuechange', (event) => {
      events.push((event as CustomEvent).detail);
    });
    radios()[3]!.click();
    host.remove();
    await wait();
    host.value = 2;
    document.body.append(host);
    await wait();
    expect(checked()).toEqual(['2']);
    expect(events).toEqual([4]);
  });

  it('is the same once it is back', async () => {
    document.body.innerHTML = markup('default-value="2"');
    const host = hostOf();
    for (let times = 0; times < 2; times++) {
      await wait();
      expect(radios()[0]!.style.opacity).toBe('0');
      expect(checked()).toEqual(['2']);
      host.remove();
      await wait();
      document.body.append(host);
    }
  });

  it('holds a radio in a star the page gave no position, unless it has one', async () => {
    document.body.innerHTML = markup();
    const [first, second] = document.querySelectorAll<HTMLElement>(
      '[data-element="Star"]',
    );
    second!.remove();
    second!.style.position = 'absolute';
    first!.after(second!);
    await wait();
    expect(first!.style.position).toBe('relative');
    expect(radios()[0]!.offsetParent).toBe(first);
    expect(second!.style.position).toBe('absolute');
  });

  it('lays the radios again for another step', async () => {
    document.body.innerHTML = markup(
      'step="0.5"',
      stars((star) => [star - 0.5, star]),
    );
    await wait();
    const share = () => {
      const { width } = radios()[1]!.getBoundingClientRect();
      return (
        width / document.querySelector('[data-element="Star"]')!.clientWidth
      );
    };
    document
      .querySelectorAll<HTMLElement>('[data-element="Star"]')
      .forEach((star) => {
        star.style.cssText += 'display: inline-block; width: 40px';
      });
    expect(share()).toBe(0.5);
    hostOf().step = 1;
    await wait();
    expect(share()).toBe(1);
    // The half has no rating of its own now.
    expect(radios()[0]!.hidden).toBe(true);
    expect(radios()[0]!.disabled).toBe(true);
  });
});
