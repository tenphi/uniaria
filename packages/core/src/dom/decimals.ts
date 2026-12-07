/*
 * Portions adapted from UI SDK (packages/core/src/foundation/number/steps.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * How many decimals a step has, exponent form included, so a value on it
 * rounds away float error without losing the step: `createArea`'s steps,
 * Slider's value text and `addDecimal` (Slider's keys, NumberField's
 * steppers) read it. Here rather than in a component, since
 * `dom/` can't import components.
 */

/** How many decimals a number shows: `1e-7` has 7, `2.5e-8` has 9. */
export function decimalsOf(value: number): number {
  const text = String(value).toLowerCase();
  const exponent = text.indexOf('e-');
  if (exponent >= 0) {
    const mantissa = text.slice(0, exponent).split('.')[1]?.length ?? 0;
    return mantissa + Number(text.slice(exponent + 2));
  }
  return text.split('.')[1]?.length ?? 0;
}
