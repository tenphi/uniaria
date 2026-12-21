/**
 * `#dev` resolves to `./dev` or, under the `production` condition, to
 * `./dev.production` (#446): both export the same names, and the production
 * one is off as literals a bundler folds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import pkg from '../../package.json' with { type: 'json' };
import * as development from './dev';
import * as production from './dev.production';

describe('#dev', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports the same names in both modules', () => {
    expect(Object.keys(production).sort()).toEqual(
      Object.keys(development).sort(),
    );
  });

  it('runs development checks outside production', () => {
    const consoleWarn = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    expect(development.isDevelopmentMode).toBe(true);
    expect(development.isDevelopment()).toBe(true);
    development.warn('check');
    expect(consoleWarn).toHaveBeenCalledWith('[uniaria] check');
  });

  it('is off in the production module', () => {
    const consoleWarn = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    expect(production.isDevelopmentMode).toBe(false);
    expect(production.isDevelopment()).toBe(false);
    production.warn('check');
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it('maps both modules in package.json', () => {
    expect(pkg.imports['#dev']).toEqual({
      'uniaria-source': './src/dom/dev.ts',
      types: './dist/dom/dev.d.ts',
      production: './dist/dom/dev.production.js',
      default: './dist/dom/dev.js',
    });
  });
});
