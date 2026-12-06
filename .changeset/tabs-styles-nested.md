---
'@uniaria/styles': patch
---

Tabs nested in a panel of tabs of the other orientation keep their own layout. Each part read the outer root's `orientation`, so horizontal tabs inside vertical ones laid out as a column with the line at their side. The parts now read their own orientation, and the line under the tab shown takes its place from the tab, as Splitter's handle does.
