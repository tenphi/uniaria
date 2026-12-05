import { afterEach, describe, expect, it, vi } from 'vitest';

import { isRtl, localeOf, watchLanguage } from './locale';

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

  it("takes a shadow root's language from its host", () => {
    document.body.innerHTML = '<div lang="ja"><span></span></div>';
    const host = document.querySelector('span')!;
    const inner = document.createElement('b');
    host.attachShadow({ mode: 'open' }).append(inner);
    expect(localeOf(inner)).toBe('ja');
  });
});

describe('watchLanguage', () => {
  it('reports lang changes until stopped, sharing one observer', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = watchLanguage(document, first);
    const stopSecond = watchLanguage(document, second);
    document.body.innerHTML = '<div><span></span></div>';
    document.querySelector('div')!.lang = 'fr';
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    expect(second).toHaveBeenCalled();
    stopFirst();
    first.mockClear();
    document.querySelector('div')!.lang = 'de';
    await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(2));
    expect(first).not.toHaveBeenCalled();
    stopSecond();
  });

  it('reports the browser language changing', () => {
    const callback = vi.fn();
    const stop = watchLanguage(document, callback);
    window.dispatchEvent(new Event('languagechange'));
    expect(callback).toHaveBeenCalledTimes(1);
    stop();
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
