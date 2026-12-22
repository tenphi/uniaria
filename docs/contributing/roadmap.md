---
title: Roadmap
description: What UniAria is for, in order, and what comes next.
---

## What UniAria is for

In this order (owner, 2026-12-22):

1. **A complete library.** You build a component, in your app or on a
   [Cookbook](https://cookbook.tenphi.me) site, and the behavior you need is
   here: every common component, the building blocks they are made of, and
   motion.
2. **The quality of what is there.** The same behavior in React, Vue and
   plain HTML; no render for internal state; small bundles.
3. **Replacing React Aria in Cube UI Kit.** A goal, but a later one: it comes
   once the library covers what UI Kit needs.

So between two pieces of work, the one that covers a case nothing here covers
yet comes first.

## What comes next

In this order (owner, 2026-12-22). The owner approves a spec before work on
each one starts (see [Component workflow](./component-workflow.md)).

| Next                                                   | Why now                                                                                                                                                                                                                          | What it builds on                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Toast: stacks**                                      | The toasts and their swiping are here ([ToastRegion](../components/toast-region.mdx)); a pile that opens on hover is left. [Spec](https://github.com/tenphi/uniaria/blob/main/packages/core/src/components/toast-region/spec.md) | Measuring the toasts                                                   |
| **Motion**                                             | Every component that opens, moves or is thrown can use it, and nothing here covers it. [Spec](https://github.com/tenphi/uniaria/blob/main/packages/core/src/motion/spec.md)                                                      | `@uniaria/core/gesture`, presence                                      |
| **Calendar, DateInput, DatePicker**                    | Dates are the largest gap for a form                                                                                                                                                                                             | `gridMove`, NumberInput, Popover, `@internationalized/date` (approved) |
| **Command palette**                                    | Almost all composition                                                                                                                                                                                                           | Autocomplete, MenuList, Dialog                                         |
| **Drawer**                                             | Needs motion first, to feel right under a finger                                                                                                                                                                                 | Dialog, `createDrag`, motion                                           |
| **Progress, Meter, Pagination, one-time code, Rating** | Small, and each one is a case somebody builds by hand                                                                                                                                                                            | Field, RadioGroup, Button                                              |
| **FileInput, ColorPicker, Carousel**                   | Larger, and asked for less often                                                                                                                                                                                                 | Area, Slider, scroll snap                                              |

[Issue #362](https://github.com/tenphi/uniaria/issues/362) has the full list,
with what each component reuses.

## For Cookbook

A Cookbook site renders its components to HTML at build time, so a component
that reacts needs a custom element or a script:

- **Today:** the elements (`<uni-tabs>`, `<uni-popover>`) work on any page,
  `defineElement()` makes one from a behavior of your own, and
  `@uniaria/core/dom` has the blocks to write it with.
- **Missing:** a guide that goes from a Cookbook page to a working component
  of your own, styled with Tasty, and an example of one on this site, which
  is itself built with Cookbook.

## Always on

- **Speed for agents and CI.** Browser tests are split by measured time, and
  the split fails when it stops working (see
  [Testing](./testing.md)).
- **Gates that scale.** Render counts, idle cost, prop reads and bundle sizes
  each have a check with room for small changes, so a pull request meets one
  only when something jumped.
- **Known gaps.** Button is larger and slower to mount than React Aria's
  ([#457](https://github.com/tenphi/uniaria/issues/457)), and some components
  have no scenario for a real screen reader
  ([#458](https://github.com/tenphi/uniaria/issues/458)).
