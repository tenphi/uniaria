import { afterEach, describe, expect, it } from 'vitest';

import { opensElsewhere } from './link';

afterEach(() => {
  document.body.replaceChildren();
});

function element(html: string): Element {
  document.body.innerHTML = html;
  return document.body.firstElementChild!;
}

describe('opensElsewhere', () => {
  it('is true for a link pressed with a modifier key', () => {
    const link = element('<a href="/docs">Docs</a>');
    expect(opensElsewhere({}, link)).toBe(false);
    for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
      expect(opensElsewhere({ [key]: true }, link), key).toBe(true);
    }
  });

  it('is true for a download, and for a target other than _self', () => {
    expect(opensElsewhere({}, element('<a href="/a" download>A</a>'))).toBe(
      true,
    );
    expect(
      opensElsewhere({}, element('<a href="/a" target="_blank">A</a>')),
    ).toBe(true);
    expect(
      opensElsewhere({}, element('<a href="/a" target="_self">A</a>')),
    ).toBe(false);
    expect(opensElsewhere({}, element('<a href="/a" target="">A</a>'))).toBe(
      false,
    );
  });

  it('is false for anything but a link with an href', () => {
    expect(opensElsewhere({ ctrlKey: true }, element('<a>A</a>'))).toBe(false);
    expect(
      opensElsewhere({ ctrlKey: true }, element('<button>A</button>')),
    ).toBe(false);
  });
});
