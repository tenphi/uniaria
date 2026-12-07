import type { Styles } from '@tenphi/tasty';

/**
 * DisclosureGroup, as UI Kit's: its disclosures in a column with no gap,
 * each one's trigger a row of its own (`./disclosure.ts`).
 */
export const disclosureGroupStyles = {
  display: 'flex',
  flow: 'column',
  inlineSize: 'min 0',
} satisfies Styles;
