# G10: WebGL renderer

## Goal

Build the WebGL glass renderer in core. One shared canvas, declared backdrop by default, silent CSS fallback and context loss handling.

## Scope

- WebGL renderer in core (D: Q5), registered with the G8a registry.
- One shared canvas.
- Declared backdrop by default; html-in-canvas opt-in (D: Q6 leaves the source to the developer).
- Backdrop declared by JS `setGlassBackdrop(source)` (image, video, canvas, ImageBitmap, gradient) and by a `<glass-backdrop>` element that calls the same API (D: G10-a). No `ls-` prefix.
- `webglBackdrop` and `webglMaxSurfaces` settings.
- Cap of 16 WebGL surfaces counts only surfaces in view. Out-of-view surfaces release WebGL and do not count. Extra in-view surfaces silently use CSS, and are promoted back to WebGL when a slot frees (D: G10-b).
- Glass over glass: both surfaces stay on WebGL. The top one does not refract the one below. No CSS fallback for overlap (D: G10-c).
- Scoped backdrops (D: G10-d). `setGlassBackdrop(source | null, options?: { element?: Element })`. With `element`, the backdrop applies to glass surfaces that are descendants of that element; the nearest ancestor scope wins (walk up from the surface host, crossing shadow roots). Without `element`, it is the page-level default for surfaces with no ancestor scope. `setGlassBackdrop(null, { element })` removes only that scope; `setGlassBackdrop(null)` clears only the page default. `<glass-backdrop>` uses its own element as the scope. The mapping is structural, so load order never changes the winner. A scope whose image is still loading has no texture yet, and its surfaces use CSS until it loads. One GL texture per active scope, mapped to the scope element's rect (the viewport for the page default). `getGlassBackdrop(element?)` returns the backdrop that applies to that element.
- html-in-canvas opt-in now (D: G10-e). With `webglBackdrop="html-in-canvas"` and the browser API present, the nearest `<glass-backdrop>` provides live DOM from its `live` slot (awaiting owner confirmation), laid out inside a `<canvas content="drawable">` with the child marked `drawable`. On each `paint` event the DOM is snapshotted with `captureElementImage` and uploaded with `texElementSubImage2D`, so the texture is re-uploaded when it repaints. Feature-detected; without the API, surfaces use CSS.
- Context loss handling.

## Out of scope

- Surface core and CSS renderer (G8a).
- SVG renderer (G9).
- Auto-pick and watchdog (G11).

## Depends on

- G8a

## Decisions that apply

- Q5: WebGL glass is built into core.
- Q6: the developer chooses what WebGL refracts.
- Q30: every glass component supports all three methods.
- P4: default glass render mode is CSS.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

- G10-a: backdrop API `setGlassBackdrop(source)` and `<glass-backdrop>`.
- G10-b: the cap counts only surfaces in view.
- G10-c: glass over glass stays on WebGL.
- G10-d: scoped backdrops, nearest ancestor scope wins, page default otherwise.
- G10-e: html-in-canvas opt-in is built now, feature-detected, CSS when missing.

## Unconfirmed items it builds on

None. Q8 and glass over glass are decided (G10-b, G10-c).

## Done when

- [ ] A declared-backdrop scene renders on desktop, Android and iPhone, set with `setGlassBackdrop(source)` or `<glass-backdrop>`.
- [ ] The cap counts only in-view surfaces: out-of-view surfaces do not count, extra in-view surfaces use CSS without wrong pixels, and a freed slot promotes the next waiting surface.
- [ ] Two overlapping glass surfaces both stay on WebGL without wrong pixels.
- [ ] Two `<glass-backdrop>` scopes side by side each drive their own surfaces; removing one keeps the other; load order does not change the winner.
- [ ] `webglBackdrop="html-in-canvas"` uses the live DOM when the API exists and falls back to CSS when it does not.
- [ ] Context loss falls back without wrong pixels.
- [ ] Switching to or from WebGL mid-animation keeps state.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g10-webgl-renderer`
- PR title: `G10: WebGL renderer`
- Thread title: `G10 WebGL renderer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/07 WebGL effects](../../hig/07-webgl-effects.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
- [hig/12 benchmark results](../../hig/12-benchmark-results.md)
