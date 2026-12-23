import type { Styles } from '@tenphi/tasty';

import { buttonLookStyles } from '../components/button';
import { toggleButtonLookStyles } from '../components/toggle-button';

/** States of the page, not of any element: they stay as they are. */
const MEDIA = new Set(['@uni-forced-colors', '@uni-reduced-motion']);

/**
 * A root's styles for a part that is a component of its own: every state
 * a key tests becomes the part's own (`@own()`), media aside. A part is
 * never in an item's extras, so that state's keys go.
 */
function asOwnPart(styles: Styles): Styles {
  return Object.fromEntries(
    Object.entries(styles).map(([name, value]) => {
      if (typeof value !== 'object' || value === null) return [name, value];
      return [
        name,
        Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => !key.includes('@uni-extra'))
            .map(([key, at]) => [
              key.replace(/@?[a-z][\w-]*(?:=[\w-]+)?/g, (term) =>
                MEDIA.has(term) ? term : `@own(${term})`,
              ),
              at,
            ]),
        ),
      ];
    }),
  ) as Styles;
}

/**
 * A part that is a button, which UniAria writes Button's state attributes
 * on: Button's look from its own state, `data-variant` included
 * (`../components/button.ts`). A toast's action.
 */
export const partButtonStyles: Styles = asOwnPart(buttonLookStyles);

/**
 * A part that is a button which stays pressed: ToggleButton's look, from its
 * own state (`../components/toggle-button.ts`). A date picker's preset.
 */
export const partToggleStyles: Styles = asOwnPart(toggleButtonLookStyles);

/**
 * An overlay's close part, Dialog's and Popover's: a Button at the end of
 * the overlay's column.
 */
export const closeStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
  ...partButtonStyles,
  alignSelf: 'end',
};
