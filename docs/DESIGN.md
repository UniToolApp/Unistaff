# Design

UniStaff uses the same UI components and visual system as UniOMR. Reuse what is listed here before adding a new style.

**Colour.** White sheets on a pale sage desk, bottle green for actions, gold only for "you are here" in the navigation and for count badges. Every accent (green, blue, orange, graphite) has its own neutrals and bar colours in `app/src/index.css`; components use tokens (`bg-surface`, `text-muted`, `bg-accent`), never hex values.

**Type.** Alexandria 600 (`font-display`) for the page title and the brand, IBM Plex Sans Arabic for the rest. Seven sizes: `text-2xs` 11, `xs` 12.5, `sm` 13.5, `base` 15, `lg` 17, `xl` 20, `2xl` 23. No `text-[13px]`.

**Components** (`app/src/components/ui`)

| Need | Use |
| --- | --- |
| Action | `Button`: one `primary` per view, then `secondary`, `subtle`, `ghost`, `danger` |
| Pick one of a few | `Segmented`: the chosen option's bubble is shaded |
| On/off, many of many | `Switch`, `Checkbox` |
| Key figures | `StatBar` with `StatCell`: one bar split by hairlines, not separate cards |
| Records | `DataTable`: drag a heading to move it, drag its edge to resize, double-click the edge to fit, right-click to show or hide columns |
| Nothing to show | `EmptyState`; while loading `SkeletonRows` (`bare` inside a card) |
| Questions, results | `useConfirm`, `useToast`, `Celebrate` for big operations |

**Navigation** (`components/shell/Sidebar.tsx`). Top bar, side bar or a macOS-style dock. In the dock every page has its own tile colour (`TILE`); add one with each new page.

**Motion.** Short and with a purpose; everything stops with `data-motion="reduce"`.

**Text size** is a CSS `zoom` on `<html>`: use `--vh`/`--vw` instead of `vh`/`vw`, and divide pointer coordinates by `uiZoom()`. Messages that must be seen over a dialog use `useTopLayer`.
