---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

Drawer rests at snap points: `snapPoints: ['50%', 'full']`, or `snap-points="50% full"` on `<uni-drawer>`. A drag and a flick go to the nearest one. The handle is a slider then, with arrow keys, Home, End and a tap, so a drag is never the only way; name it with `aria-label`. Focus that lands below the screen makes the drawer larger, and `--drawer-hidden-size` says how much is there. `snapPoint` and `onSnapPointChange` control it, and `getSnapPointText` puts the size into your own words.
