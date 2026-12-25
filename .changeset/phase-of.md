---
'@uniaria/testing': minor
---

`defineConformance` takes options as its third argument. `phaseOf` names the component whose phase decides when the scenarios run, for a suite that mounts one component to test another in it: `defineConformance('form', define, { phaseOf: 'file-field' })`.
