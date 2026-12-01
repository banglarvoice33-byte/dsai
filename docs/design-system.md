# DSAI Design System

## Existing implementation decision
The repository is a Vite/React application, not a pnpm monorepo. The reusable Radix/shadcn-style primitives currently live in `client/src/components/ui`. Keep them there until a real workspace/package boundary is introduced; creating `packages/ui` now would add a second component source and build plumbing without a consumer.

## Tokens
- Source: `client/src/styles/tokens.css`, imported by `client/src/index.css`.
- Semantic colors: surface, raised surface, primary/secondary text, border, primary, success, warning and danger.
- Radius: sm/md/lg/full.
- Spacing: 1–24 in 4px increments.
- Typography: size, weight and line-height scales.
- Elevation: level 1–3.
- Motion: fast/normal/slow and standard easing.
- Breakpoints: mobile/tablet/desktop.
- Theme: light and dark values are defined centrally; existing Tailwind semantic colors consume the current theme variables.

## Component inventory
Existing primitives include Button, Input, Card, Avatar, Dialog, Drawer/Sheet, DropdownMenu, Popover, Select, Tabs, Accordion, Sidebar, Tooltip, Toast/Sonner, Skeleton and related Radix wrappers. Verify individual accessibility and states before marking any component complete.

## Component contract
Each primitive should have typed props, documented variants/sizes/states, visible focus, keyboard support, accessible name/description, responsive behavior and theme-safe semantic tokens. Loading and destructive variants must be explicit, not inferred from color alone.

## Testing
- Token contract test: `client/src/styles/tokens.test.ts`.
- Existing scripts: `pnpm test`, `pnpm check`, `pnpm check:a11y`, `pnpm verify`.
- Storybook and visual regression infrastructure are not present in the inspected package manifest; do not claim these checks exist. Add them only with a verified CI/build integration plan.

## Known migration debt
The existing global stylesheet contains a large legacy public-site visual layer with many direct color/spacing literals. New components should use semantic tokens. Migrate legacy selectors incrementally with screenshot/visual regression evidence; do not mass-replace the 130KB stylesheet in one change.
