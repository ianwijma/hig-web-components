# G9: SVG renderer

## Goal

Build the SVG lens glass renderer (T2) for Chromium. It detects support by engine and steps down on WebKit and Firefox.

## Scope

- SVG lens renderer registered with the G8a renderer registry.
- Chromium only.
- Engine check by engine, not `CSS.supports` (hig/12 bug 4).
- Reports "not supported" on WebKit and Firefox and steps down to CSS.

## Out of scope

- Surface core and CSS renderer (G8a).
- WebGL renderer (G10).
- Auto-pick and watchdog (G11).

## Depends on

- G8a

## Decisions that apply

- Q30: every glass component supports all three methods; the app developer picks.
- P4: default glass render mode is CSS.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- Q29: no copied code.

## Unconfirmed items it builds on

None.

## Done when

The SVG renderer is built in, like css (owner decision): the registry returns `svgRenderer` for the name `svg` when no renderer of that name is registered. There is no app-side registration and no public `registerRenderer` export. A registered `svg` renderer still replaces it.

- [x] Renders in Chromium. `tests/glass/glass.test.ts` (chromium): `renderer="svg"` without registration gives `activeRenderer === 'svg'`, a `<filter>` with a PNG displacement map in the surface's shadow root, and a screenshot of a stripe backdrop that differs from css and from the same lens with `scale` 0 (refraction visible). Shadow-root `url(#id)` question: a filter inside the surface's own shadow root, referenced by `backdrop-filter: url(#id)` from the same shadow root, does displace pixels in Chromium, so no shared light-DOM svg is needed (also a comment in `renderer-svg.ts`).
- [x] Map size and CSP. The map and filter use the surface's layout size (`offsetWidth`/`offsetHeight`), so press scale and scaled ancestors do not shrink them. The map is a `data:` PNG: the SVG renderer needs `img-src data:` when the page sets a CSP; without it, svg surfaces show the CSS look (a map is applied only after it loaded) and a warning is logged once. The map is drawn at one pixel per CSS px, so a pixel ratio change does not redraw it. Maps are cached by size (16 most recent) and a resize redraws after it settles (150 ms). Browser tests (chromium) cover each.
- [x] Reports "not supported" on WebKit and Firefox. `svgRenderer.probe` checks the engine first (`detectEngine()` in `glass/engine.ts`), then `CSS.supports` (hig/12 bug 4). Browser test (firefox, webkit): `renderer="svg"` gives `activeRenderer === 'css'`. `tests/glass/registry.test.ts`: the built-in svg is unavailable outside Blink.
- [x] Steps down to the CSS renderer without wrong pixels. Browser test (firefox, webkit): after `renderer="svg"` the layer HTML, classes, inline style, backdrop filter and the screenshot equal the css surface, with no svg, filter or canvas node left. Chromium: svg back to css restores the same layer and screenshot.
- [x] Switching to or from SVG mid-animation keeps state. Browser test (chromium) with the real `svgRenderer`: a JS spring and a Web Animation on the surface continue through css to svg to css (x never goes back, velocity stays above 0, same node, child and attributes).
- [x] Side-effect-free import (D: Q24). Browser test: importing adds no `customElements.define`, no frame, no `svg`, `filter` or `canvas` node and does not detect the engine (detection runs on the first `svg` request); `tests/interaction/tree-shake.test.ts`: a bundle that imports nothing glass has no svg lens code.

## Suggested names

- Branch: `feat/g09-svg-renderer`
- PR title: `G9: SVG renderer`
- Thread title: `G9 SVG renderer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Decisions](../../decisions.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
- [hig/11 glass method compatibility](../../hig/11-glass-method-compatibility.md)
- [hig/12 benchmark results](../../hig/12-benchmark-results.md)
