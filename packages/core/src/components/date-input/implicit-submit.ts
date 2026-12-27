/**
 * Enter in a form without a submit button. A browser submits such a form
 * only while it has one text input (HTML, Implicit submission), and a date
 * has three, where `<input type="date">` is one. So a form whose other
 * inputs wouldn't stop it is submitted here (UI SDK does the same).
 */

/** Inputs that keep Enter from submitting when there are more than one. */
export const BLOCKING =
  'input:not([type]), input:is([type="text" i], [type="search" i], [type="tel" i], [type="url" i], [type="email" i], [type="password" i], [type="date" i], [type="month" i], [type="week" i], [type="time" i], [type="datetime-local" i], [type="number" i])';

export const SUBMIT =
  'button:not([type="button" i], [type="reset" i]), input:is([type="submit" i], [type="image" i])';

/** Submits the form after `event`, Enter in one of `segments`, if need be. */
export function submitImplicitly(
  event: KeyboardEvent,
  segments: readonly HTMLInputElement[],
): void {
  const input = event.target as HTMLInputElement;
  const { form } = input;
  if (!form || event.defaultPrevented) return;
  const controls = Array.from(form.elements);
  // The browser presses it, or does nothing while it is disabled.
  if (controls.some((control) => control.matches(SUBMIT))) return;
  const blocking = controls.filter((control) => control.matches(BLOCKING));
  const others = blocking.filter(
    (control) => !segments.includes(control as HTMLInputElement),
  );
  if (blocking.length > 1 && others.length === 0) form.requestSubmit();
}
