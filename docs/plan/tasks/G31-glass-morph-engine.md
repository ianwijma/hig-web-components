# G31: Glass morph engine

## Goal

Build a morph engine: a glass shape morphs from its source control into an overlay, and back on close. This is the Liquid Glass behaviour where glass buttons morph into the menus and popovers they present ([hig/02 section 2.5](../../hig/02-motion.md), WWDC25 #323 and #356). Apple publishes no timings, so the spring is our own.

## Scope

- Engine in the motion and glass layer: source rectangle and radius to overlay rectangle and radius, and back.
- The `morph` motion map key (registry A3), with the `motion-morph` setting.
- All three renderers (CSS, SVG, WebGL); a live renderer switch keeps the state.
- Reduce Motion turns the morph into a fade (D: Q12). `motion="none"` or `motion-morph="none"` leaves no morph.
- Interruptible: closing while opening reverses from where it is.
- Hook the engine into its consumers:
  - Menus (S10): replaces the enter and exit fallback of S10-i when there is a source.
  - Pull-down and pop-up buttons (S19): done line "morphs from its source".
  - Quick actions preview lift (S46-q).
- Later users: popovers (S09) and alerts (S12) that morph out of the button that presents them.

## Out of scope

- Other look changes in the consumers than hooking the engine.
- Merging of neighbouring shapes (built in S01).

## Depends on

- G7
- G8a
- G15a
- S01 (effect group morph, `components/effect-group/effect-group.ts`)

## Decisions that apply

- Q12: Reduce Motion turns movement into a fade.
- Q10, Q11: own spring solver, motion tokens from one source.
- S10-i: menus have no morph yet and use enter and exit.
- S46-q: the preview lift of quick actions waits for a morph engine.
- Owner, S19-3: no grow-from-source in S19; the morph engine is its own task.
- Q29: no copied code.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Spring and duration of the morph (hig/02: unverified, needs device measurement).
- What the source control looks like while the overlay is open.

## Done when

- [ ] A menu opened from a button morphs from that button and back.
- [ ] Pull-down and pop-up buttons meet "morphs from its source".
- [ ] The morph can be interrupted.
- [ ] Reduce Motion gives a fade, and `motion-morph="none"` gives no morph.
- [ ] CSS, SVG and WebGL renderers work, including a live switch.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g31-glass-morph-engine`
- PR title: `G31: Glass morph engine`
- Thread title: `G31 Glass morph engine`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Decisions](../../decisions.md)
- [hig/02 motion](../../hig/02-motion.md)
