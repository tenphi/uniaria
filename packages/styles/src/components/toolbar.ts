import type { Styles } from '@tenphi/tasty';

/**
 * Toolbar, after UI Kit's layout toolbar: its controls in a row 8 pixels
 * apart, centered across it; vertical, a column whose controls take its
 * width. A toolbar inside another, a group of it, lays out its own
 * controls the same way along its own orientation. The controls keep
 * their own looks and focus rings, and separators and groups are the
 * consumer's markup, so their looks are too (Toolbar spec, Styling
 * tokens).
 */
export const toolbarStyles = {
  display: 'flex',
  flow: { '': 'row', 'orientation=vertical': 'column' },
  alignItems: { '': 'center', 'orientation=vertical': 'stretch' },
  gap: '1x',
} satisfies Styles;
