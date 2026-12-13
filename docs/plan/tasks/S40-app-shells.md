# S40: App shells

## Goal

Build the settings view, the tab app shell and the sidebar split app shell from the finished bars, stacks and lists.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-22 | `glass-settings-view` | Settings (pattern) | iOS grouped lists or macOS pane switcher |
| C5-23 | `glass-tab-app-shell` | Layout (tab app recipe) | Tab bar app with per-tab stacks |
| C5-24 | `glass-split-app-shell` | Layout (sidebar split recipe) | Sidebar, content, detail, inspector |

- Creates the App shell base (B5) shared by C5-23 and C5-24.
- All three are composites with no native element; they compose existing components only.
- Uses G17 (size class, safe area) to switch layout. No form association. No custom events.

## Out of scope

- Building bars, stacks, lists, sidebars or split views (S13, S32 to S37).
- Window chrome (S51) and visionOS ornaments (S57).

## Depends on

- S13
- S33
- S34
- S32
- S36
- S37

Components used from earlier tasks: `glass-list` C3-01 (S13), `glass-toolbar` C5-01 and `glass-window-toolbar` C5-03 (S32), `glass-nav-stack` C5-06 (S33), `glass-tab-bar` C5-07 (S34), `glass-split-view` C5-13 (S36), `glass-sidebar` C5-11 (S37).

## Decisions that apply

- P1: config resolution order component, area, global, default.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- P16: look-only variants stay attributes.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: router by events only; pointer-driven gestures (nav stack back swipe).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Tab shell keeps one stack per tab and restores it on tab switch.
- [ ] Split shell collapses from columns to a stack by size class.
- [ ] Settings view shows the iOS and macOS forms per platform setting.

## Suggested names

- Branch: `feat/s40-app-shells`
- PR title: `S40: App shells`
- Thread title: `S40 App shells`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
