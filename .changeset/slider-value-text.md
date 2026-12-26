---
'@uniaria/core': minor
---

🎚️ **Slider: `getValueText` writes the value's text,** for screen readers and for the output: "264°, purple" in place of "264".

- **Escape during a drag** gives back the exact value, also one off its step.
- **A change taken back** (Escape, or End and then Home) reaches an owner that answers late. Before, the slider ended on the value the person took back. `createArea` does the same.
- **It mounts about 10% faster:** the sliders on a page share the number format they read a step's decimals from.

**`createArea`** has `isReadOnly`. A key moves only its own axis, and leaves the other one off its step if it was. Its inputs follow the value after a form's reset and after Back.
