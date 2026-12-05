import { afterEach, describe, expect, it } from 'vitest';

import { isRtl, localeOf } from './locale';

afterEach(() => {
  document.body.replaceChildren();
});

describe('localeOf', () => {
  it('reads the nearest lang, canonicalized', () => {
    document.body.innerHTML =
      '<div lang="de-de"><p lang="fr"><span id="inner"></span></p><span id="outer"></span></div>';
    expect(localeOf(document.getElementById('inner')!)).toBe('fr');
    expect(localeOf(document.getElementById('outer')!)).toBe('de-DE');
  });

  it("falls back to the browser's language without a valid lang", () => {
    document.body.innerHTML = '<div lang="not a tag"><span></span></div>';
    const browser = Intl.getCanonicalLocales(navigator.language)[0];
    expect(localeOf(document.querySelector('span')!)).toBe(browser);
  });
});

describe('isRtl', () => {
  it('follows dir on an ancestor and CSS alike', () => {
    document.body.innerHTML =
      '<div dir="rtl"><span id="a"></span><span id="b" style="direction: ltr"></span></div><span id="c"></span>';
    expect(isRtl(document.getElementById('a'))).toBe(true);
    expect(isRtl(document.getElementById('b'))).toBe(false);
    expect(isRtl(document.getElementById('c'))).toBe(false);
    expect(isRtl(null)).toBe(false);
  });
});
