/**
 * Public API of `@uniaria/core/dates`: the date math Calendar and the date
 * fields use, for DatePicker's presets and for an app's own code (DatePicker
 * spec, Actions). Dates are ISO 8601 strings, as every date value here is.
 *
 * DOM-free. It holds only what those need: names, the first day of the week
 * and today stay inside the components, which know the language and the time
 * zone.
 */

export {
  addDays,
  addMonths,
  endOfMonth,
  isISODate,
  startOfMonth,
  startOfWeek,
} from '../collections/dates';
export type { ISODate } from '../collections/dates';
