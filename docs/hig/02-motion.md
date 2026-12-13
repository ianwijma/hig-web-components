# 02 - Motion and interaction feel

Scope: how Apple UI moves, the numbers behind it, and how to reproduce it on the web.
Priority from owner: animation fidelity.

**Status legend (fact-checked 2026-12-13, see "Verification log" at the end).** Every claim carries one of:
- **verified (URL)**: read in a primary source (Apple page JSON / WWDC transcript / MDN compat data / source code) or recomputed by script from a primary formula.
- **secondary (URL)**: community or third-party source, or a primary source that only implies it. Plausible, not proven for iOS 27 / macOS 27.
- **unverified, needs device measurement**: no source found. Treat as a placeholder, never as a spec. Confirm with 240 fps screen recordings on a real iOS 27 / macOS 27 device before freezing tokens.

Older `Src` labels (`A` / `M`) from the first draft are replaced by these. Where a row has no status, it is design analysis or a proposal (marked as such), not a factual claim.

Source notes: Apple HIG and API pages were read from `https://developer.apple.com/tutorials/data/...json` (the JSON behind the public pages). WWDC transcripts were read from the transcript embedded in the Apple video page itself (no mirror needed). Browser versions come from MDN `@mdn/browser-compat-data` 8.1.13 (the data behind MDN's tables), release dates from the same file, cross-checked with caniuse and MDN pages where noted.

---

## 1. What Apple says

### 1.1 HIG Motion page
Status: **verified** (<https://developer.apple.com/design/human-interface-guidelines/motion>, JSON re-read 2026-12-13; page last changed 2025-09-09, "Added guidance for Liquid Glass"). Every bullet below was checked against the text.

- Add motion purposefully; no motion for its own sake. (verified)
- Make motion optional: never the only way to communicate important information; supplement with haptics and audio. (verified)
- Feedback motion should be realistic and follow gestures and expectations. HIG example: a view revealed by sliding down from the top should not be dismissed by sliding to the side. (verified; wording corrected, the first draft said "dismisses to top")
- Feedback animation should be brief and precise. (verified)
- In apps, generally avoid motion on frequently occurring interactions; the system already animates standard elements. (verified)
- **Let people cancel motion.** "Don't make people wait for an animation to complete before they can do anything." (verified; "do not block input" is our paraphrase)
- System components may adjust motion for accessibility settings and input method. (verified)
- Liquid Glass: "responds to direct touch interaction with greater emphasis ... a more subdued effect when a person interacts using a trackpad." This is in the page introduction, not under a "Gestures" heading (corrected). So pointer type should scale the effect. (verified)
- The Motion page has no iOS/macOS-specific numbers: "No additional considerations for iOS, iPadOS, macOS, or tvOS". The only frame-rate statement is for games ("30 to 60 fps"); HIG gives no 120 Hz / ProMotion rule. (verified)

### 1.2 Reduce Motion (HIG Accessibility, Cognitive section)
Status: **verified** (<https://developer.apple.com/design/human-interface-guidelines/accessibility>, section "Cognitive", paragraph "Be cautious with fast-moving and blinking animations"). All five best-practice bullets match; "cut automatic and repetitive animation" is the HIG's "reducing automatic and repetitive animations, including zooming, scaling, and peripheral motion".

When Reduce Motion is on:
- Cut automatic and repetitive animation (zoom, scale, peripheral motion).
- **Tighten springs: less bounce.**
- Tie animation directly to the gesture.
- Do not animate depth (z-axis) changes.
- Replace x/y/z transitions with **fades** (cross-dissolve).
- Do not animate into/out of blurs.

### 1.3 WWDC principles (talks)
| Talk | Link | Takeaways (paraphrased) |
|---|---|---|
| Designing Fluid Interfaces (2018, #803) | <https://developer.apple.com/videos/play/wwdc2018/803/> | **verified (transcript on that page, read 2026-12-13):** respond instantly, avoid delays waiting to classify a gesture ("detect all possible gestures from the beginning", delay is "inevitable" only for e.g. double tap, which delays plain taps "by about half a second" in the Photos example). Always interruptible and redirectable. "Content and touch should move one-to-one." Rubber banding = "softly indicating boundaries"; without it the interface "would feel broken". Elastic behaviour modelled as a ball on a spring; designer-facing parameters are **damping (100% = no overshoot, 0% = oscillates forever) and response**; "we actually like to avoid using duration". Start with 100% damping; add bounce only when the driving gesture has momentum. Worked example (Music Now Playing): tap to open = 100% damping, swipe to dismiss = **80% damping**. Project the end position from velocity and `UIScrollView.DecelerationRate` ("projection"), then retarget there. Lightweight gestures / amplification: small movement gives a response. **Not found in the transcript (was in the first draft):** "velocity-preserving release" as a stated rule (only implied by redirection), "related things animate in the same spring family" (not stated), and any numeric deceleration rate, rubber-band constant or pan threshold (the projection code is on a slide, not in the transcript). |
| Animate with springs (2023, #10158) | <https://developer.apple.com/videos/play/wwdc2023/10158/> | **verified (transcript on that page):** two parameters, **duration and bounce**; bounce is a percentage, range -1.0 to 1.0 (negative = "flattened"/overdamped, 0 = smooth, 1.0 = undamped cosine). "The duration parameter is a **perceptual duration** ... chosen to be predictable", different from the **settling duration**, which "can be a bit unpredictable"; "you shouldn't wait for the settling duration for user-facing changes." On retarget a spring "uses the velocity it had when it was retargeted". Springs are now the default animation in SwiftUI. Built-in presets exist (values are not in the transcript, see 2.2). Guidance: pick duration first, then bounce; "when you're not sure, use a spring with bounce 0"; bounce ~15% = brisk tail, 30% = noticeable; be cautious above about 0.4; bounce makes sense "at the end of a gesture". The three conversion equations are on a slide only (transcript says "here are the three equations"); see 2.1 for how they were verified. |
| Enhance your UI animations and transitions (2024, #10145) | <https://developer.apple.com/videos/play/wwdc2024/10145/> | **secondary** (title and topics confirmed from the transcript; not studied in depth): iOS 18 zoom transition (tap a cell, it zooms to fill the screen), SwiftUI/UIKit adoption, spring animations with continuous gestures. No numbers used from it. |
| Meet Liquid Glass (2025, #219) | <https://developer.apple.com/videos/play/wwdc2025/219/> | **verified (transcript):** "Instead of fading, Liquid Glass objects **materialize** in and out by gradually modulating the light bending and lensing." "Visuals AND motion ... were designed as one." Responds to interaction "by instantly **flexing and energizing with light**"; "inherent gel-like flexibility". Elements can "lift up into Liquid Glass temporarily" on interaction. Between app states it "**dynamically morphs** between the controls"; "when showing a menu, the bubble simply pops open". Larger glass casts deeper shadows and has stronger lensing. No timings or spring values are given. |
| Build a SwiftUI app with the new design (2025, #323) | <https://developer.apple.com/videos/play/wwdc2025/323/> | **verified (transcript + API pages):** tab bar "floats above the content" and "can be configured to minimize on scroll" (`tabBarMinimizeBehavior`, re-expands on scroll the other way). Sheets: glass background "gradually transitions, becoming opaque" at full height; sheets, menus, alerts and popovers "morph out of" the control that presents them (navigation zoom transition for sheets). Custom glass: `glassEffect(...interactive())` "reacts to user interaction by **scaling, bouncing, and shimmering**" (iOS only); `GlassEffectContainer` + `glassEffectID` give "fluid morphing" and are required for correct sampling (glass cannot sample other glass). API pages: <https://developer.apple.com/documentation/swiftui/glasseffectcontainer> (`init(spacing:content:)`: "the higher the spacing, the sooner blending begins"), <https://developer.apple.com/documentation/swiftui/view/glasseffectid(_:in:)>. No timings given. |
| Get to know the new design system (2025, #356) | <https://developer.apple.com/videos/play/wwdc2025/356/> | **verified (transcript):** action sheets now "spring from the action itself"; when focus shifts, e.g. dragging a sheet upward, glass "subtly recedes, becoming more opaque and gently growing in size". No timings. |

### 1.4 The principle checklist for components
Our synthesis of the talks. Status per item:
1. Interruptible: input during animation is accepted and takes over. **verified** (HIG Motion "let people cancel motion"; WWDC18 #803 "interruptible").
2. Redirectable: a new target starts from current position AND velocity. **verified** (WWDC23 #10158: retargeted spring "uses the velocity it had"; WWDC18 #803 "redirectable").
3. 1:1 tracking while a pointer is down; no easing on the drag itself. **verified** (WWDC18 #803 "content and touch should move one-to-one"; HIG Accessibility "tracking animations directly with people's gestures").
4. Release = spring with initial velocity from the gesture. **verified** (WWDC23 #10158: "initial velocity can come from the velocity of a gesture as it ends and hands off to an animation").
5. Rubber band past limits; no hard clamps in scrollers/sheets. **verified** for scrollers (WWDC18 #803); for sheets **unverified** (HIG Sheets mentions detents and swipe-to-dismiss, not rubber banding).
6. Momentum decays exponentially; projected landing decides the snap target. **verified** that projection from velocity + deceleration rate is Apple's recommended technique (WWDC18 #803); "exponentially" is **secondary** (per-ms rate model, see 2.4).
7. Springs are the default curve; duration-based easing only for non-spatial (opacity, color). Springs as default: **verified** (WWDC23 #10158 "default animation in SwiftUI"). The "easing only for opacity/color" half is our design rule, **unverified**.

---

## 2. Concrete numbers

### 2.1 Spring math (Apple duration/bounce to physical)
Status: **verified (numerically, against Apple's own published examples)**. Apple shows the three conversion equations only on a slide in WWDC23 #10158 (<https://developer.apple.com/videos/play/wwdc2023/10158/>, ~19:25; the transcript just says "here are the three equations") and does not print them in the API docs. The formulas below were therefore checked by recomputation against the two numeric examples that Apple prints in <https://developer.apple.com/documentation/swiftui/spring>:

| Apple example (Spring doc) | Apple result | Recomputed from the formulas below |
|---|---|---|
| `Spring(duration: 0.5, bounce: 0.3)` -> mass, stiffness, damping | (1.0, 157.9, 17.6) | (1.0, 157.91, 17.59) |
| `Spring(mass: 1, stiffness: 100, damping: 10)` -> duration, bounce | (0.63, 0.5) | (0.628, 0.500) |

```
mass = 1
stiffness = (2π / duration)²
bounce >= 0:  damping = 4π (1 - bounce) / duration
bounce <  0:  damping = 4π / (duration (1 + bounce))
damping ratio ζ = (1 - bounce)           (bounce >= 0)
                 = 1 / (1 + bounce)      (bounce < 0)
inverse:  duration = 2π √(mass / stiffness),  ζ = damping / (2 √(stiffness · mass))
```
Apple's meaning of the inputs (verified, <https://developer.apple.com/documentation/swiftui/spring/init(duration:bounce:)>): `duration` "defines the pace of the spring. This is approximately equal to the settling duration, but for springs with very large bounce values, will be the duration of the period of oscillation"; `bounce` 0 = critically damped, max 1.0 = undamped oscillation, min -1.0 = overdamped. Settling duration is defined by Apple as target 1.0, initial velocity 0, **epsilon 0.001** (<https://developer.apple.com/documentation/swiftui/spring/settlingduration>); this is the definition used for the recomputed settle times below.

`response`/`dampingFraction` form: stiffness = (2π/response)², damping = 4π·dampingFraction/response. Status: **unverified, needs measurement against `Spring(response:dampingRatio:).stiffness` on a Mac/device**. Apple documents `response` only as "the stiffness of the spring, defined as an approximate duration in seconds" (<https://developer.apple.com/documentation/swiftui/spring/init(response:dampingratio:)>) and gives no equation. The formula is the standard one for a 1-mass spring and is consistent with the duration form (both use 2π/T), so the numbers in 2.2 for `interactiveSpring` are derived, not read.

### 2.2 SwiftUI presets
| Preset | duration | bounce | mass | stiffness | damping | ζ | settles (ε = 0.001, Apple's definition) | Status |
|---|---|---|---|---|---|---|---|---|
| `.smooth` | 0.5 | 0.0 | 1 | 157.9 | 25.1 | 1.00 | 0.735 s | duration 0.5 / bounce 0: **verified** (<https://developer.apple.com/documentation/swiftui/animation/smooth(duration:extrabounce:)>: default `duration = 0.5`, "base bounce of 0"). Stiffness/damping/settle: derived by script from the verified formulas (2.1) |
| `.snappy` | 0.5 | 0.15 | 1 | 157.9 | 21.4 | 0.85 | 0.697 s | **verified** (<https://developer.apple.com/documentation/swiftui/animation/snappy(duration:extrabounce:)>: default 0.5, "base bounce of 0.15"); rest derived |
| `.bouncy` | 0.5 | 0.30 | 1 | 157.9 | 17.6 | 0.70 | 0.819 s | **verified** (<https://developer.apple.com/documentation/swiftui/animation/bouncy(duration:extrabounce:)>: default 0.5, "base bounce of 0.3"); 157.9 / 17.6 are exactly Apple's printed example for bounce 0.3 (<https://developer.apple.com/documentation/swiftui/spring>) |
| `.spring` / `.spring(duration:bounce:)` | 0.5 | 0.0 | 1 | 157.9 | 25.1 | 1.00 | 0.735 s | **verified** (<https://developer.apple.com/documentation/swiftui/animation/spring(duration:bounce:blendduration:)>: `duration = 0.5, bounce = 0.0`) |
| `.spring(response:dampingFraction:)` (older form) | response 0.5 | dampingFraction 0.825 | 1 | 157.9 | 20.7 | 0.825 | 0.688 s | defaults **verified** (<https://developer.apple.com/documentation/swiftui/animation/spring(response:dampingfraction:blendduration:)>: `response = 0.5, dampingFraction = 0.825`). Row added: the first draft missed that the two `.spring` forms have different defaults. Stiffness/damping derived via the unverified response formula |
| `.interactiveSpring` | response 0.15 | dampingFraction 0.86 | 1 | 1754.6 | 72.0 | 0.86 | 0.209 s | defaults **verified** (<https://developer.apple.com/documentation/swiftui/animation/interactivespring(response:dampingfraction:blendduration:)>: `response = 0.15, dampingFraction = 0.86, blendDuration = 0.25`). Stiffness/damping derived via the unverified response formula (2.1) |

Verified (<https://developer.apple.com/documentation/swiftui/animation/spring>): mixing `spring()` / `interactiveSpring()` on the same property replaces the earlier animation and **preserves velocity**; `blendDuration` blends response/duration between springs.

**Correction to the first draft:** "duration 0.5 is perceptual, the spring is settled at roughly 1.0 s to 1.2 s" was wrong. Apple says duration is "approximately equal to the settling duration" (0.001 epsilon) and WWDC23 calls it perceptual and stable. Recomputed settle times are 0.74 s (smooth), 0.70 s (snappy), 0.82 s (bouncy), i.e. 1.4x to 1.6x the duration at Apple's epsilon, and only 1.1x to 1.2x at a 0.5% tolerance (0.59 / 0.54 / 0.56 s). Plan CSS durations from the recomputed settle time (2.2 / section 4), not from 0.5 and not from 1.0 to 1.2 s.
Docs: <https://developer.apple.com/documentation/swiftui/animation/spring(duration:bounce:blendduration:)>

### 2.3 UIKit / system transitions (mostly measured)
Almost nothing in this table is documented by Apple. Rows marked "Ionic" are Ionic's *imitation* of iOS (verified in their source, but not evidence of what Apple does). Treat every value as a starting point; record real devices and fit springs.

| Interaction | Value | Status / note |
|---|---|---|
| Default UIView animation duration | ~~0.25 s~~ **corrected:** `UIView.animate(withDuration:animations:)` has no default duration (it is a required parameter; `0` or negative = no animation). It uses `curveEaseInOut`. The "0.25 s" is the CoreAnimation implicit-animation default | Curve ease-in-out and "interactions disabled during animation": **verified** (<https://developer.apple.com/documentation/uikit/uiview/animate(withduration:animations:)>). 0.25 s CATransaction default: **unverified, needs device measurement** (current `CATransaction.animationDuration()` docs, <https://developer.apple.com/documentation/quartzcore/catransaction/animationduration()>, and the archived Core Animation guide state no value) |
| Navigation push/pop | ~0.35 s; interactive swipe-back tracks finger 1:1; on release completes/cancels with spring. Ionic's iOS clone uses `cubic-bezier(0.32, 0.72, 0, 1)` **540 ms** | Apple timing and release spring: **unverified, needs device measurement**. Ionic values: **verified in source** (<https://github.com/ionic-team/ionic-framework/blob/main/core/src/utils/transition/ios.transition.ts>: `DURATION = 540`, `EASING = 'cubic-bezier(0.32,0.72,0,1)'`), MIT. 1:1 tracking: verified in principle (WWDC18 #803) |
| Parallax in push | Outgoing page shifts left and dims; incoming slides from 100%. Ionic: outgoing `-33%` (not "~30%"), opacity 0.8 | Apple values: **unverified, needs device measurement**. Ionic: **verified in source** (same file: `OFF_LEFT = '-33%'`, `OFF_OPACITY = 0.8`) |
| Sheet present/dismiss | Spring, roughly 0.4-0.5 s, interactive drag. Ionic modal uses `cubic-bezier(0.32,0.72,0,1)` **500 ms** | Timing/spring: **unverified, needs device measurement**. Ionic: **verified in source** (<https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/modal/animations/ios.enter.ts>). Detents, grabber and swipe-to-dismiss: **verified** (<https://developer.apple.com/design/human-interface-guidelines/sheets>: `large` = full height, `medium` = "about half"; grabber can be dragged or tapped to cycle detents; "people expect to swipe vertically to dismiss"). iOS 26: glass sheet background "gradually transitions, becoming opaque" at full height (WWDC25 #323). API: <https://developer.apple.com/documentation/uikit/uisheetpresentationcontroller/detent> |
| Rubber band beyond detents, flick projects to nearest detent | as stated | Concept for scrollers **verified** (WWDC18 #803 projection); for sheets **unverified, needs device measurement** |
| Dismiss threshold | ~ velocity-projected position past halfway or fast flick | **unverified, needs device measurement** |
| Context menu | Press-and-hold ~0.4 s lifts preview (scale ~1.05-1.1, shadow), menu springs out from the touch anchor, `.bouncy`-like with slight overshoot | **unverified, needs device measurement.** Related verified facts: `UILongPressGestureRecognizer.minimumPressDuration` defaults to **0.5 s** (<https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/minimumpressduration>), which is a gesture-recognizer default, not proof of the context-menu timing; iOS 26 menus "pop open" from the glass control (WWDC25 #219) |
| Alert | Scale from ~1.1 down to 1.0 + fade in, ~0.25-0.3 s, dim backdrop fades; dismiss quicker. Ionic iOS alert: scale 1.1 -> 1, opacity 0.01 -> 1, **200 ms** `ease-in-out` | Apple: **unverified, needs device measurement**. Ionic: **verified in source** (`components/alert/animations/ios.enter.ts`). iOS 26 alerts "morph out of" the presenting glass button (WWDC25 #323) |
| Keyboard | ~0.25 s, "private curve 7"; approx `cubic-bezier(0.17, 0.59, 0.4, 0.77)`. Notification userInfo gives the actual duration and curve | Keys exist and return duration (seconds) and a curve value: **verified** (<https://developer.apple.com/documentation/uikit/uiresponder/keyboardanimationdurationuserinfokey>, <https://developer.apple.com/documentation/uikit/uiresponder/keyboardanimationcurveuserinfokey>). Curve 7 appearing as the default value: **secondary** (<https://developer.apple.com/forums/thread/701769>; public enum has only 0 to 3). 0.25 s: **secondary** (old iOS 6/7 log in a Stack Overflow mirror; may differ on iOS 26). The `cubic-bezier(...)` values: **unverified, needs device measurement**; no source found, and curve 7 is undocumented so a cubic-bezier fit may be the wrong model |
| Switch (UISwitch) toggle | Knob slides ~0.25-0.3 s with slight stretch while pressed, track colour crossfade. Draggable knob; releases with velocity | **unverified, needs device measurement** |
| Button press | Immediate highlight on touch-down; scale ~0.95-0.97 or opacity dim; release springs back ~0.3 s; Liquid Glass buttons get interactive highlight + squish | Numbers: **unverified, needs device measurement**. Glass "scaling, bouncing, and shimmering" on interaction: **verified** (WWDC25 #323, `interactive` glass, iOS only) |
| List row highlight | Instant on, ~0.2-0.3 s fade out | **unverified, needs device measurement** |
| Haptics | Standard switches, sliders and pickers play haptics automatically; impact haptics suit "a view snaps into place" | **verified** (<https://developer.apple.com/design/human-interface-guidelines/playing-haptics>). Correction: the page does not name "sheet snap" or "picker detent" specifically; the first draft's list was our extrapolation |

### 2.4 Scrolling and gestures
| Item | Value | Status |
|---|---|---|
| Deceleration rate, normal | 0.998 per ms | **corrected source, value secondary.** Apple's pages for `UIScrollView.DecelerationRate`, `.normal` ("the default deceleration rate") and `.fast` give **no numbers** (<https://developer.apple.com/documentation/uikit/uiscrollview/decelerationrate-swift.struct>). The first draft's cited URL (`.../uiscrollview/decelerationrate`) returns 404 on Apple's data endpoint; the page is the `DecelerationRate` struct linked here. 0.998 is **secondary** (<https://teletype.in/@swift-discipline/uiscrollview-deceleration>, mirror of a Medium article that derives it from the SDK constants; cross-listed in Dart/Xamarin bindings). Unit (per ms) is consistent with the projection formula below. Whether iOS 26 still uses it: **unverified, needs device measurement** |
| Deceleration rate, fast | 0.99 per ms | **secondary**, same sources as above |
| Projection (final rest) | `x_final = x + v * rate / (1 - rate)` with v in pt/ms and rate per ms (0.998 gives 499 ms of velocity, 0.99 gives 99 ms) | Concept **verified** (WWDC18 #803: project from velocity and `UIScrollView.DecelerationRate`, then retarget). Exact formula **secondary**: the code is on a slide, not in the transcript; the Medium/teletype article above reports the WWDC function reproduces 499.0 / 99.0 for the two rates. Arithmetic recomputed by script: 0.998/0.002 = 499.0, 0.99/0.01 = 99.0; v = 2 pt/ms gives 998 pt (normal) and 198 pt (fast) |
| Rubber band | `f(x) = (1 - 1/(x*c/d + 1)) * d`, x = overscroll distance, d = viewport dimension, c = 0.55 | **secondary** (<https://gist.github.com/originell/6961057>, a 2013 write-up crediting Grant Paul; also <https://www.holko.pl/2014/07/06/inertia-bouncing-rubber-banding-uikit-dynamics/> "UIScrollView uses 0.55"). Not in any Apple page or the WWDC18 transcript. Algebraic equivalent `x*d*c / (d + c*x)` checked by script (identical). Initial slope = c = 0.55, asymptote = d. Value for iOS 26: **unverified, needs device measurement** |
| Spring-back after overscroll | critically damped spring, ~0.3-0.5 s | Model **secondary** (WWDC18 #803: content is "a ball attached to a spring", elasticity pulls it back); the 0.3-0.5 s: **unverified, needs device measurement** |
| Pan start threshold | ~10 pt (UIKit) | **unverified, needs device measurement.** The only Apple-documented 10 pt is `UILongPressGestureRecognizer.allowableMovement` (default 10 points, <https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/allowablemovement>), which is a long-press tolerance, not a pan threshold |
| Tap-vs-scroll disambiguation | touches delayed ~150 ms only inside scroll views (`delaysContentTouches`) | Mechanism **verified** (<https://developer.apple.com/documentation/uikit/uiscrollview/delayscontenttouches>: scroll view "delays handling the touch-down gesture until it can determine if scrolling is the intent", default `true`). The **150 ms is unverified, needs device measurement**: Apple gives no number and the only figures found are anecdotal (forum posts) |
| Bounce on/off | scroll views bounce at content edges by default | **verified** (<https://developer.apple.com/documentation/uikit/uiscrollview/bounces>, default `true`) |

### 2.5 Liquid Glass motion (iOS 26 / macOS 26)
WWDC25 #219, #323 and #356 transcripts and the SwiftUI API pages were read 2026-12-13. **Apple publishes no timings, spring values or easing curves for Liquid Glass**; everything numeric must come from device recordings.
- Morph: shapes in a `GlassEffectContainer` blend as they approach (spacing controls when blending starts), `glassEffectID` animates shapes into each other. **verified** (<https://developer.apple.com/documentation/swiftui/glasseffectcontainer>, <https://developer.apple.com/documentation/swiftui/view/glasseffectid(_:in:)>, WWDC25 #323 "fluid morphing"). Removed from the first draft: "animated with a normal spring (`.bouncy` typical in samples)" and "metaball-like": **unverified, needs device measurement** (not stated by Apple).
- Materialize: "Instead of fading, Liquid Glass objects materialize in and out by gradually modulating the light bending and lensing" (WWDC25 #219). **verified** (corrected wording; the first draft's "scale, blur" and "not opacity alone" were paraphrase, Apple says instead of fading).
- Interactive: glass "reacts to user interaction by scaling, bouncing, and shimmering" (WWDC25 #323, `Glass.interactive(_:)`, <https://developer.apple.com/documentation/swiftui/glass/interactive(_:)>, iOS); #219: "instantly flexing and energizing with light", gel-like. **verified.** Removed: "brightens ... around the touch point": the localised-highlight-at-touch-point detail is **unverified, needs device measurement**. Magnitudes (scale amount, bounce timing): **unverified, needs device measurement**.
- Tab bar: floats above content and can minimise on scroll down, re-expands scrolling up (`tabBarMinimizeBehavior`, <https://developer.apple.com/documentation/swiftui/tabbarminimizebehavior>, WWDC25 #323). **verified.** "Collapses with a spring" and "selected tab lens slides under the finger and can be dragged": **unverified, needs device measurement** (not in the transcripts).
- Sheets, menus, alerts and popovers morph out of the glass control that presents them; sheet glass turns opaque at full height; dragging a sheet up makes glass recede and grow slightly (WWDC25 #323, #356). **verified.**
- Web caveat: true refraction needs SVG `feDisplacementMap` in `backdrop-filter` (Chromium only) or WebGL; see section 3.9. **unverified, needs a test in each engine** (MDN compat data has no entry for `url()` filters in `backdrop-filter`).

---

## 3. Web adoption

### 3.1 Support matrix (re-checked 2026-12-13)
Status for the whole table: **verified**. Source: MDN browser-compat-data 8.1.13 (<https://github.com/mdn/browser-compat-data>, the data MDN renders; fetched via <https://unpkg.com/@mdn/browser-compat-data/data.json>), release dates from the same file. Spot checks: caniuse <https://caniuse.com/css-anchor-positioning> and <https://caniuse.com/view-transitions> (raw data from <https://github.com/Fyrd/caniuse>) agree with MDN data; MDN's `animation-timeline` page shows "Baseline 2026, newly available since October 2026" (<https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline>), consistent with Firefox 159 on 2026-10-27. I could not locate caniuse data files for `linear()`, `@starting-style`, popover or scroll-driven animations (guessed slugs 404, the repo listing had no matching names), so MDN data is the only source for those rows. Edge version numbers follow Chrome's but ship about 2 days later (Edge 159.0.4402.55 stable on 2026-12-10, Chrome 159 on 2026-12-08); the BCD file used here is stamped 2026-12-10 14:22 and still lists Edge 158 as current, so its Edge "current" is one release stale (RESOLVED 2026-12-13: Edge stable is 159, <https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel>). Latest stable engines today: Chrome 159 (2026-12-08), Firefox 162 (2026-12-08), Safari 27.2 (2026-10-26), WebKitGTK 2.54.4 (2026-12-02).

| Feature | Chromium | Safari/WebKit | Firefox | Change vs first draft |
|---|---|---|---|---|
| CSS `linear()` easing | 113 (2023-05-02) | 17.2 (2023-12-11) | 112 (2023-04-11) | confirmed |
| WAAPI `element.animate` / `commitStyles` / `updatePlaybackRate` | 36 / 84 / 76 | 13.1 / 13.1 / 13.1 | 48 / 75 / 60 | confirmed ("yes"), versions added |
| View Transitions, same-document (`startViewTransition`) | 111 | 18.0 | 144 (2025-10-14) | confirmed |
| View Transitions, cross-document (`@view-transition`) | 126 | 18.2 | **162 (2026-12-08)** | **corrected: Firefox "no" -> 162, shipped 5 days ago** |
| Scroll-driven animations (`animation-timeline`, `scroll()`, `view()`, `animation-range`) | 115 | 26 | **159 (2026-10-27)** | **corrected: Firefox "behind flag / not shipped" -> shipped in 159** |
| CSS scroll snap | 69 | 11 | 99 (desktop) / 68 (Android) | confirmed, versions added |
| Pointer Events `setPointerCapture` | 55 | 13 | 59 | confirmed |
| `PointerEvent.getCoalescedEvents()` | 58 | **18.2** | 59 (Android: partial) | **corrected: not "yes" everywhere, Safari only since 18.2 (2024-12-11)**; same for `getPredictedEvents()` (Safari 18.2) |
| `touch-action` | 36 | 13 (iOS 9.3) | 52 | confirmed |
| `@starting-style` | 117 | 17.5 | 129 | confirmed |
| `transition-behavior: allow-discrete` | 117 | 17.4 | 129 | confirmed (Firefox 129 flagged "partial" for the property overall, full for `allow-discrete`) |
| `popover` attribute | 114 | 17 (iOS: 17, API `popover` property 18.3) | 125 | confirmed; note `HTMLElement.popover` JS property is Safari-iOS 18.3 |
| `<dialog>` / `showModal()` | 37 | 15.4 | 98 | confirmed (not in first draft's rows) |
| `backdrop-filter` (unprefixed) | 76 | 18 | 103 | confirmed ("yes"), versions added; Safari < 18 needs `-webkit-` prefix |
| Anchor positioning (`anchor-name`, `anchor()`) | 125 | 26 | 147 | CORRECTED 2026-12-13 (MDN BCD 8.1.13, <https://github.com/mdn/browser-compat-data/blob/main/css/properties/position-anchor.json>): `anchor-name`, `anchor()`, `position-area` (Chrome 129) and `position-try-fallbacks` (Chrome 128) are full, no partial flag, from Chrome 125 / Safari 26 / Firefox 147. Only the `position-anchor` property is flagged partial (initial value `auto`/`none`/`implicit` instead of `normal`) until Chrome 151, Firefox 151, Safari 27. Fix: always set `position-anchor` explicitly (as doc 05 says) |
| `overlay` (animate top-layer exit) | 117 | no | no | new row: needed for popover/dialog exit animation in CSS; Chromium only |
| `interpolate-size` / `calc-size()` | 129 | no (Safari: preview) | no | new row: no cross-browser height:auto animation |
| `prefers-reduced-motion` | 74 | 10.1 | 63 | confirmed |
| `navigator.vibrate` | 32 (Android) | **never** | removed in desktop 129; Android partial | confirmed "not iOS Safari"; Firefox desktop removed it |
| `corner-shape` (squircle) | 139 | 27.3 (beta) | preview | new row, relevant to Apple-style corners. Verified 2026-12-13: Safari 27.3 beta (2026-12-07) release notes "Added support for the `corner-shape` property" <https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes>; latest stable Safari is 27.2, so no stable Safari has it |

Webview mapping:
- **Electron**: bundled Chromium. **verified 2026-12-13** (<https://electronjs.org/headers/index.json>): stable 45.7.0 (2026-12-09) = Chromium 156.0.8078.129; 44.12.2 = 152; 43.9.2 = 150; Electron 46 is beta (46.0.0-beta.3 = Chromium 160). "Everything works" holds for Chromium >= 126 per the matrix, and `position-anchor` is fully correct from 151 (so Electron 44 and 45 are fine, 43 is not).
- **Tauri on Windows (WebView2)**: evergreen Chromium; the Evergreen Runtime follows Edge stable (<https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution>, <https://learn.microsoft.com/en-us/microsoft-edge/webview2/release-notes/runtime/157>: Runtime 157.0.4341.42, 2026-11-06). Edge stable is 159.0.4402.55 (2026-12-10) per <https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel> (corrected from 158, which was a stale BCD value). Fixed-version runtimes can be older.
- **Tauri on macOS (WKWebView)**: tracks the OS WebKit. macOS 26 ships Safari 26 (2025-09-15), so scroll-driven animations and anchor-positioning (only the `position-anchor` initial value is non-standard before Safari 27) are there. **unverified, needs device test:** whether a macOS 26.x machine stays on WebKit 26.x now that Safari 27 shipped (2026-09-14); "older macOS lacks scroll-driven animations" holds for Safari < 26 (verified in matrix).
- **Tauri on Linux (WebKitGTK)**: **corrected.** The first draft said View Transitions may be missing. WebKitGTK/WPE list **CSS View Transitions since 2.46** (<https://wpewebkit.org/blog/2024-wpewebkit-2.46.html>) and **cross-document view transitions since 2.48** (<https://webkitgtk.org/2025/04/08/webkitgtk-2.48.html>); stable is now **2.54.4** (<https://webkitgtk.org/news.html>). WebKitGTK 2.54 (2026-09-16) moved to a Skia compositor, and `linear()` / `steps()` CSS animations "no longer force main-thread animation" (<https://webkitgtk.org/2026/09/16/webkitgtk-2.54-highlights.html>) (**secondary**: release notes). Scroll-driven animations and anchor positioning in WebKitGTK: **unverified, needs `CSS.supports` check on a 2.54 build** (the release notes read do not mention them). Distro-packaged WebKitGTK versions can lag; GPU flakiness claim is **unverified**. Keep the JS spring fallback requirement (transform/opacity only) as a safe floor.

### 3.2 Compositor rules
Status: **secondary / unverified.** MDN's animation-performance guide (<https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/CSS_JavaScript_animation_performance>) confirms only that `transform` can be sampled off the main thread when "the properties we want to animate do not trigger reflow/repaint"; it does not list `opacity`, `filter`, `box-shadow`, `border-radius` or `clip-path`. The lists below are common engine knowledge and differ per engine; **verify with each browser's DevTools (Chrome Animations panel "Compositor", Safari Layers) before relying on them.** WebKitGTK 2.54 notes that `linear()` animations no longer force the main thread (<https://webkitgtk.org/2026/09/16/webkitgtk-2.54-highlights.html>), which suggests older WebKit builds did, so the "`linear()` is compositor" claim in 3.3 is engine-version dependent (**unverified** for Chrome and Safari).
- Compositor-only (60/120 fps off main thread): `transform` (translate/scale/rotate), `opacity`, mostly `filter`. WAAPI / CSS animations on these run off the main thread. JS-driven rAF writes to `transform` run on main-thread JS but still composite on the GPU, so they stay smooth unless JS is blocked.
- Not compositor: `width/height/top/left`, `border-radius`, `box-shadow`, `background`, `clip-path` (partly), `backdrop-filter` radius changes. Avoid animating these in springs; fake with transform, or animate pseudo-elements by opacity.
- Animating `backdrop-filter` or blur radius is expensive; keep glass static, animate the container's transform/opacity.
- Use `will-change: transform` only on actively animating nodes; remove after.
- Apple tracks display refresh (ProMotion 120 Hz). **unverified:** HIG gives no 120 Hz rule (its only frame-rate text is "30 to 60 fps" for games). Do not hard-code 16.7 ms steps; use real `performance.now()` deltas, and cap dt (e.g. 1/30 s) to avoid explosion after tab stalls (engineering practice, not an Apple claim).

### 3.3 Technique comparison
Status: **design analysis, unverified until prototyped.** Browser availability for each row is verified in 3.1; behavioural claims (no velocity input, retargeting restarts, View Transitions not gesture-interruptible, one active at a time) are our reading of the specs and need a small prototype per engine. Corrections already applied: `getCoalescedEvents` is Safari 18.2+; Firefox now has scroll-driven animations (159) so the "support gaps" cell below only applies to older Firefox and to unverified WebKitGTK.

| Technique | Strength | Weakness | Fits |
|---|---|---|---|
| CSS `linear()` spring | Declarative, compositor, tiny runtime, works with CSS transitions | Fixed duration baked in, **no velocity input**, no true retargeting (it restarts from current computed value, velocity lost) | Fire-and-forget: button release, toggle, alert, menu open, tooltip |
| WAAPI | Compositor, pause/seek/reverse, `commitStyles`, `updatePlaybackRate` | Same easing limits; interruption has no velocity continuity | Same cases as above plus scripted sequences; good base for linear() |
| JS spring solver + rAF | True velocity handoff, interruptible, retargetable, supports 1:1 tracking | Main-thread; battery; must manage frame loop | Everything gesture-driven: sheet, swipe-back, switch drag, scroll rubber band, pull to refresh |
| View Transitions (same-doc) | Snapshots do morphs/shared element cheaply | Not interruptible by user gestures, one active at a time, snapshot is raster (no live updates), limited control of easing per element (can set CSS on `::view-transition-group`) | Route/page changes, shared-element zoom, tab content swap (non-interactive) |
| Scroll-driven animations | Compositor, linked to scroll offset | Support gaps (Firefox, WebKitGTK) | Large title collapse, nav bar blur-in, parallax |
| CSS scroll snap | Native momentum, platform feel on touch | Cannot tune physics; different feel per browser | Carousels, page paging; not sheets |
| Pointer Events | Unified mouse/touch/pen, capture, predicted events | Need `touch-action`, velocity must be computed | All drags |
| `@starting-style` + `allow-discrete` | Enter/exit transitions of `display`/top-layer without JS | Only CSS-curve, no velocity | Popover/dialog enter/exit, menu appear |
| `<dialog>` / `popover` | Top layer, focus, a11y, Esc | Styling pseudo-elements limited; exit animation needs allow-discrete | Alerts, sheets, context menus, popovers |

### 3.4 Recommendation per case
Status: **proposals** (our design, not facts). Numbers inside them (80 ms, scale 0.96, 1.1 to 1, 0.25 s) inherit **unverified, needs device measurement** from 2.3; browser support for the APIs named is verified in 3.1.

| Case | Recommended approach |
|---|---|
| Hybrid rule | **Gesture-driven or interruptible = JS spring. Everything else = CSS `linear()` via CSS transitions.** One token source generates both. |
| Button press / release | CSS transition: press instant (transform scale 0.96, ~80 ms ease-out), release `linear()` snappy. Needs `:active` and pointer events for touch-hold |
| Switch toggle | JS: drag knob with pointer capture, release into spring with velocity; click-only path may use `linear()` |
| Navigation push/pop | JS spring on `transform` for both pages (interactive swipe-back, velocity release); non-gesture push may use WAAPI + `linear()`. View Transitions only as progressive enhancement |
| Sheet + detents | JS spring, rubber band beyond min/max detent, velocity projection to select detent. Backdrop opacity bound to the same progress value. Use `<dialog>` for a11y, drive via `transform` |
| Context menu | `popover` + `@starting-style` + `linear()` bouncy; press-and-hold lift via JS timer + CSS scale |
| Alert | `<dialog>` + `@starting-style` + `linear()` (scale 1.1 to 1, fade) |
| Keyboard-like panels | `cubic-bezier` or `linear()`; duration 0.25 s |
| Scrolling momentum | **Do not reimplement** on touch/trackpad: native scroll already matches the platform. Rubber band only for custom (non-native) scrollers and sheets. ~~Safari has native overscroll bounce; Chromium/Firefox on desktop do not~~ **corrected / partly unverified:** Firefox shipped macOS rubber-band overscroll (Mozilla tracking bug <https://bugzilla.mozilla.org/show_bug.cgi?id=1697681>, "initial release of overscroll (rubber-banding) on Mac"; Bugzilla results point to Firefox 89), and an undated polyfill page says Chrome on macOS only bounces the page body. Current per-engine/per-OS behaviour is **unverified, needs device test** (see new open question 14). `overscroll-behavior` is verified as a chaining/containment control (MDN data: Chrome 144, Firefox 150 now apply it to non-overflowing containers) |
| Large-title collapse | Scroll-driven animations where supported, fallback to scroll event + rAF writing a CSS variable |
| Liquid Glass morph | Position/scale via JS spring or WAAPI; optical effect via SVG filter (Chromium) with static fallback; see 3.9 |
| Shared-element / zoom | View Transitions where available, else FLIP with WAAPI |

### 3.5 JS spring solver, minimal requirements
Status: **engineering requirements (our design)**; the closed-form under/critically/over-damped solutions were implemented and checked in the 2026-12-13 recomputation (they reproduce Apple's published `Spring` examples, 2.1). The rest thresholds (0.01) are a proposal, **unverified**; Apple's own settling epsilon is 0.001 on a unit target (<https://developer.apple.com/documentation/swiftui/spring/settlingduration>), so use 0.001 of the normalised distance if you want parity.
- Closed-form damped spring (under/critical/over) avoids integrator drift; or semi-implicit Euler with fixed 1/240 s sub-steps.
- State: `position`, `velocity`, `target`. Retarget = change `target` only; keep `position`, `velocity` (this IS interruption and redirection).
- Rest condition: `|v| < 0.01` and `|x - target| < 0.01` (in px or normalised units) then snap and stop rAF.
- Input: on pointer-up, initial velocity from last ~100 ms of pointer samples (least-squares or last two samples with min dt).
- Output: write one CSS custom property or `transform`, never layout properties.
- Public API proposal: `spring(el, { to, velocity, token })` returning a controllable object (`stop()`, `retarget()`, `finished`).
- Test hook: fixed-step mode for deterministic Vitest/Playwright tests.

### 3.6 Generating `linear()`
- Sample the closed form at N points (20-40) over the settle time; clamp output to 4 decimals. Overshoot values above 1 are allowed. **Force the last sample to exactly 1**: at the 0.1% settle time the raw sample is 0.999 to 1.001, which would leave a visible final jump at the end of the transition (found in the 2026-12-13 recomputation).
- Pair with `transition-duration` equal to the settle time (recomputed 0.74 s / 0.70 s / 0.82 s for smooth / snappy / bouncy, 2.2; not Apple's perceptual duration and not the 1.0 to 1.2 s of the first draft).
- Jake Archibald's tool <https://linear-easing-generator.netlify.app/> (site live 2026-12-13; repo `jakearchibald/linear-easing-generator`, Apache-2.0 per GitHub API, last push 2024-08-23) can generate; I recommend generating in a build step so tokens stay in one source.
- Limitation: reverse/interrupt mid-transition yields a new curve from the current value with zero velocity. Acceptable for short, non-gesture motion only.

### 3.7 Pointer Events notes
- `touch-action: none` (or `pan-y`) on draggable; `setPointerCapture`; `pointercancel` must return to rest by spring.
- Use `pointer.pointerType` to scale effects (touch strong, mouse subdued, matches Apple Liquid Glass note).
- `getCoalescedEvents()` for precise velocity (**verified** available: Chrome 58, Firefox 59, **Safari 18.2+**, so feature-detect; Firefox Android partial); do not run layout reads in the move handler.
- Passive listeners; avoid `preventDefault` on `touchstart` (breaks scrolling); rely on `touch-action`. (standard practice, **unverified** here)
- Edge swipe-back conflicts with browser back gesture in Safari; reserve the first ~20 px only inside installed/webview contexts. **unverified, needs device measurement** (the 20 px figure has no source; HIG Gestures only says to "avoid conflicting with gestures that access system UI", <https://developer.apple.com/design/human-interface-guidelines/gestures>).

### 3.8 prefers-reduced-motion mapping (from Apple's guidance)
Status: left column and the principle are **verified** (HIG Accessibility "Cognitive", see 1.2; `prefers-reduced-motion` supported since Chrome 74 / Safari 10.1 / Firefox 63, 3.1). The mapping rows (e.g. "opacity ~0.2-0.3 s", `smooth` as the replacement spring) are **our interpretation; durations unverified, needs device measurement** (Apple publishes none). Apple says "tightening animation springs to reduce bounce", which supports bounce 0 but does not name `smooth`.

Query: `@media (prefers-reduced-motion: reduce)` plus JS `matchMedia` listener (live change).

| Normal | Reduce Motion |
|---|---|
| bouncy / snappy springs | `smooth` (bounce 0), shorter settle |
| slide/push/zoom transitions | cross-dissolve (opacity ~0.2-0.3 s) |
| z-depth scale (sheet behind scales down, parallax) | none |
| glass materialize/morph, blur in/out | simple fade, no animating blur |
| auto-repeating, idle shimmer | off |
| Drag tracking (1:1) | **keep**; direct manipulation is not removed |
| Release spring | critically damped, no overshoot |

Components expose no per-instance override; a global token layer swaps values.

### 3.9 Liquid Glass on the web, motion implications
Status: **our analysis.** Apple facts it rests on are verified in 2.5. Engine claims (SVG displacement in `backdrop-filter` Chromium-only, cost, goo-filter cost) are **unverified, needs a test in each engine**; `border-radius` and `backdrop-filter` not being compositor-animatable is **secondary** (see 3.2). Newly relevant: `corner-shape` (Chrome 139, Safari 27.3 beta) for squircle-like corners; WebKitGTK 2.54 now has a Skia compositor.
- Real refraction is not achievable on compositor; `backdrop-filter: url(#displacement)` is Chromium-only and costly. Plan: glass look is static CSS (backdrop blur + saturation + specular borders); only its container moves on transform.
- Morph between glass shapes: animate a shared container's transform and `border-radius` is non-compositor; for pill-to-circle use clip via two layers cross-faded, or an SVG goo filter (costly). Decision for owner (see Q5).
- Interactive press highlight: radial-gradient following pointer, driven by a CSS variable (cheap), plus transform squish.

---

## 4. Proposed motion tokens

CSS names: `--motion-<name>-ease` (the `linear()`), `--motion-<name>-duration` (settle time). JS spring params feed the same tokens. `linear()` samples were computed from the closed-form spring (mass 1, stiffness (2π/0.5)², damping per bounce) at 20 even steps; regenerate in the build for precision.

**Re-verified 2026-12-13.** The first draft's three `linear()` strings were recomputed and match the closed-form spring to 3 decimals at every one of the 21 points (max difference 0.000), so the *curves* are correct. What was wrong is the **window**: they were sampled over 1.0 s / 1.0 s / 1.2 s, but the springs reach Apple's 0.001 settle at 0.735 / 0.697 / 0.819 s, so the last 25% to 30% of each transition was a flat, dead tail. The strings below are resampled over the Apple-definition settle window, with the final sample forced to 1. Status of the spring params (duration/bounce, stiffness/damping): **verified / derived by script** (2.1, 2.2). `linear()` strings: **derived by script from verified formulas** (not an Apple value; Apple publishes no CSS curve). Proposals, Ionic-derived and measured-later rows carry their own status in the last column of the note under the table.

| Token | duration / bounce (Apple form) | stiffness / damping (mass 1) | Use | CSS `linear()` approximation | JS needed? |
|---|---|---|---|---|---|
| `spring.smooth` | 0.5 / 0 | 157.9 / 25.1 | default UI, no overshoot | `linear(0, 0.0816, 0.2431, 0.4129, 0.562, 0.6819, 0.7736, 0.8412, 0.89, 0.9246, 0.9487, 0.9653, 0.9767, 0.9844, 0.9896, 0.9931, 0.9955, 0.997, 0.998, 0.9987, 1)` over **0.75 s** | only for gestures |
| `spring.snappy` | 0.5 / 0.15 | 157.9 / 21.4 | toggles, menus, small moves | `linear(0, 0.0754, 0.235, 0.4131, 0.5762, 0.7102, 0.8125, 0.886, 0.9362, 0.9684, 0.988, 0.9988, 1.0041, 1.0061, 1.0062, 1.0054, 1.0043, 1.0032, 1.0023, 1.0015, 1)` over **0.70 s** | only for gestures |
| `spring.bouncy` | 0.5 / 0.30 | 157.9 / 17.6 | playful, context menu, glass morph | `linear(0, 0.1036, 0.3198, 0.5508, 0.7461, 0.8881, 0.9778, 1.0255, 1.044, 1.0448, 1.0369, 1.0263, 1.0162, 1.0083, 1.003, 0.9998, 0.9983, 0.9979, 0.9981, 0.9985, 1)` over **0.82 s** | only for gestures |
| `spring.interactive` | response 0.15 / dampingFraction 0.86 | 1754.6 / 72.05 | finger-following catch-up, press feedback | settles in 0.21 s (recomputed), so it *could* be sampled, but it exists to be retargeted every frame with velocity, so use JS | **yes** |
| `spring.sheet` (proposal) | 0.45 / 0.0 to 0.1 | 195.0 / 27.9 to 25.1 (recomputed) | sheet detent settle, nav push release | derive from smooth/snappy, tune on device; settles 0.66 s (bounce 0) / 0.60 s (bounce 0.1) | **yes** (velocity) |
| `spring.nav-push` (non-gesture) | n/a | n/a | push/pop triggered by tap | `cubic-bezier(0.32, 0.72, 0, 1)` 0.54 s (Ionic iOS: 540 ms) | no |
| `ease.keyboard` | n/a | n/a | keyboard-like panels | `cubic-bezier(0.17, 0.59, 0.4, 0.77)` 0.25 s | no |
| `ease.press` | n/a | n/a | press down | `cubic-bezier(0.2, 0, 0, 1)` 0.08 s, scale 0.96 | no |
| `fade.reduced` | n/a | n/a | Reduce Motion replacement | `ease-out` 0.25 s | no |
| `scroll.decel.normal` | rate 0.998/ms | n/a | custom scroller momentum | v*0.998^t, projection = v*0.998/(0.002) | yes |
| `scroll.decel.fast` | rate 0.99/ms | n/a | paging / pickers | same, rate 0.99 | yes |
| `rubber.coefficient` | c = 0.55 | n/a | all bounded drags | `(1 - 1/(x*c/d + 1)) * d` | yes |

Token status (the table has no room per row):
| Token | Status |
|---|---|
| `spring.smooth` / `snappy` / `bouncy` | duration/bounce **verified** (<https://developer.apple.com/documentation/swiftui/animation/smooth(duration:extrabounce:)>, `.../snappy(duration:extrabounce:)`, `.../bouncy(duration:extrabounce:)`); stiffness/damping/settle **verified by recomputation** (2.1); `linear()` strings **derived by script**, valid as an approximation of SwiftUI's curve, not of what UIKit/Core Animation does for a given control |
| `spring.interactive` | defaults **verified** (<https://developer.apple.com/documentation/swiftui/animation/interactivespring(response:dampingfraction:blendduration:)>); stiffness/damping **derived** via the unverified response formula (2.1) |
| `spring.sheet` | **proposal; unverified, needs device measurement** (the 0.45 s duration has no source) |
| `spring.nav-push` | **secondary** (Ionic source, imitation of iOS, <https://github.com/ionic-team/ionic-framework/blob/main/core/src/utils/transition/ios.transition.ts>); Apple's real curve: **unverified, needs device measurement** |
| `ease.keyboard` | **unverified, needs device measurement** (curve 7 is undocumented, 0.25 s is **secondary** from old iOS logs, the cubic-bezier has no source; may really be a spring) |
| `ease.press` | **proposal; unverified, needs device measurement** |
| `fade.reduced` | principle **verified** (HIG: replace transitions with fades); the 0.25 s / `ease-out` is a **proposal, unverified** |
| `scroll.decel.*` | **secondary** (Apple publishes no numbers, 2.4); projection arithmetic recomputed |
| `rubber.coefficient` | **secondary** (2013/2014 community write-ups, 2.4); iOS 26 value **unverified, needs device measurement** |

Settle-time rule (**corrected**): the `linear()` duration is the time to rest at Apple's own tolerance (|error| < 0.1%, `settlingDuration` epsilon 0.001), which recomputes to **1.47x / 1.39x / 1.64x** Apple's "duration" for smooth / snappy / bouncy (0.735 / 0.697 / 0.819 s). At a looser 0.5% tolerance it is 1.18x / 1.08x / 1.11x (0.59 / 0.54 / 0.56 s). The first draft's "roughly 2x" was wrong at both tolerances. WWDC23 also advises not to wait for the settling duration for user-facing changes, so completion callbacks / `transitionend`-dependent UI logic should fire earlier than the full window (open question 12).
Reduce Motion variants: `snappy`/`bouncy` resolve to `smooth`; slide/zoom resolve to `fade.reduced`.

---

## 5. Open-source references

Licence column re-checked 2026-12-13 against the GitHub API (`/repos/<owner>/<repo>`, SPDX field) and package.json where noted. **verified** = GitHub reports the SPDX id; the "what to study" descriptions are **unverified** summaries (code not re-read) except where marked.

| Project | What to study | License | Link |
|---|---|---|---|
| Motion (ex Framer Motion) | spring generator incl. duration/bounce, velocity handoff, `linear()` springs via `spring()` easing, WAAPI hybrid | MIT (**verified**, active, pushed 2026-12-12) | <https://github.com/motiondivision/motion> |
| Popmotion | small spring/decay solver (`animate`, `spring`, `inertia`) | **MIT not confirmed:** GitHub API reports no licence and its package.json (v10.1.0) has no `license` field; **unmaintained** (last push 2024-03-12). Check the repo LICENSE before copying | <https://github.com/Popmotion/popmotion> |
| react-spring | spring physics core, `@react-spring/core` framework-agnostic parts | MIT (**verified**) | <https://github.com/pmndrs/react-spring> |
| Ionic Framework | Web-Component (Stencil) iOS nav transitions, sheet modal with breakpoints/detents, gesture lib. **verified** that the iOS transition/modal/alert source files exist and contain the numbers cited in 2.3 | MIT (**verified**) | <https://github.com/ionic-team/ionic-framework> |
| Vaul | iOS-style drawer/sheet, velocity-based dismiss, snap points (React) | MIT (**verified**) | <https://github.com/emilkowalski/vaul> |
| Framework7 | iOS-theme components, swipe-back, sheets | MIT (**verified**) | <https://github.com/framework7io/framework7> |
| Konsta UI | iOS/Material look on Tailwind | MIT (**verified**) | <https://github.com/konstaui/konsta> |
| Swiper | touch physics, resistance, momentum | MIT (**verified**) | <https://github.com/nolimits4web/swiper> |
| Rebound (Facebook) | classic spring system, used in early iOS-like web | **BSD not confirmed:** GitHub reports "NOASSERTION"; repo is **archived** (last push 2020-12-11). Check LICENSE file | <https://github.com/facebookarchive/rebound-js> |
| wobble | simple spring, retarget, velocity | MIT (**verified**, package.json and GitHub) | <https://github.com/skevy/wobble> |
| WebKit source (`SpringSolver`) | Apple's old spring timing math for the CSS `spring()` function. **secondary:** history confirmed (added 2016 in WebKit bug 158403, file `platform/graphics/SpringSolver.h` "matching CoreAnimation": <https://bugs.webkit.org/show_bug.cgi?id=158403>; WebKit demo <https://webkit.org/demos/spring/>); CSS WG proposal never standardised (<https://github.com/w3c/csswg-drafts/issues/280>). Whether the file still exists in `main` was **not checked** (`ScrollElasticityController.cpp` also 404s at the guessed path) | GitHub reports no single SPDX id (WebKit is not under one licence file). **"BSD-style" is unverified**; read the header of each file before reuse | <https://github.com/WebKit/WebKit> |
| linear-easing-generator | spring to `linear()` tool | Apache-2.0 (**verified** via GitHub API); site live (HTTP 200) | <https://linear-easing-generator.netlify.app/> |
| Material Web | **corrected:** the first draft called these "spring tokens". `tokens/versions/v0_192/_md-sys-motion.scss` contains **zero** occurrences of "spring" (duration/easing tokens only). Still a useful model for token file layout (**unverified** beyond the file existing) | Apache-2.0 (**verified**) | <https://github.com/material-components/material-web> |

Not verified in this pass: licenses of Silk and other commercial sheet libs; confirm before copying anything. Prefer reading and re-implementing over vendoring.

---

## 6. Gaps in this research (to close next)
Closed on 2026-12-13: transcripts of WWDC18 #803, WWDC23 #10158, WWDC25 #219/#323/#356 read and quoted; browser versions in 3.1 re-verified; spring formulas verified numerically; presets and `interactiveSpring` defaults verified from Apple API pages.

Still open (cannot be settled from documents; needs a real device on iOS 27 / macOS 27, recorded at 240 fps, then spring fits per component):
- push/pop duration and curve, parallax distance and dimming, sheet present/dismiss spring, dismiss threshold
- context-menu long-press time, lift scale, menu spring; alert scale/duration; switch knob timing; button press scale and release time; list-row highlight fade
- keyboard show/hide curve and duration (curve 7 is undocumented, may be a spring)
- `UIScrollView` deceleration rates and rubber-band constant on iOS 26 (0.998 / 0.99 / 0.55 are secondary), spring-back time, pan start threshold, the 150 ms content-touch delay
- Liquid Glass: interactive scale/bounce magnitudes, morph spring, tab-bar minimise timing, touch-point highlight behaviour
- WebKitGTK 2.54: `CSS.supports` for scroll-driven animations and anchor positioning; WKWebView version on macOS 26.x (Electron / WebView2 Chromium versions: now verified, see 3.1 webview mapping)
- DevTools check which of the properties in 3.2 really run on the compositor per engine

---

## Open questions (owner decisions)

1. **Spring engine**: build our own small solver, or depend on an existing MIT library (Motion/popmotion) for the JS path?
2. **Token source of truth**: JS/TS tokens generating CSS `linear()` at build time, or hand-authored CSS with JS reading computed variables?
3. **Settle vs perceptual duration**: should tokens expose Apple's `duration/bounce` vocabulary (familiar to iOS designers) or physical `stiffness/damping`?
4. **Baseline browser**: is WebKitGTK on Linux a hard requirement for full fidelity, or may it get degraded motion (no View Transitions, no scroll-driven animations)? *(Fact update 2026-12-13, question unchanged: WebKitGTK has had View Transitions since 2.46; scroll-driven animations there are unverified. Firefox now ships both scroll-driven animations (159) and cross-document View Transitions (162).)*
5. **Liquid Glass fidelity**: accept static CSS glass (blur + highlights) with moving containers only, or invest in SVG-displacement/WebGL refraction on Chromium, accepting cost and inconsistency?
6. **View Transitions**: use as progressive enhancement for route changes only, or avoid entirely because they cannot be gesture-driven?
7. **Native scroll vs custom**: keep native scrolling everywhere (no custom rubber band except sheets), or emulate iOS overscroll bounce on non-Safari engines?
8. **Reduce Motion**: follow Apple (fade instead of slide, no bounce) as the single policy, or also offer a per-app "reduced bounce but keep slides" tier?
9. **Pointer scaling**: apply Apple's "subdued for trackpad/mouse" rule to hover/press effects, yes or no?
10. **Reference device**: who records the iOS 26 reference footage, and what is the acceptance tolerance (e.g. curve within X% of recorded)?
11. **Haptics**: pair with `navigator.vibrate` where available (Android, not iOS Safari), or skip entirely on web?
12. **Settle window and completion timing** (new, 2026-12-13): CSS `linear()` tokens now span Apple's 0.001 settle time (0.70 to 0.82 s), but WWDC23 says not to wait for the settling duration for user-facing changes. Which point counts as "done" for state changes, focus, `transitionend`, and re-enabling input: the full settle window, a looser tolerance (0.5% = 0.54 to 0.59 s), or Apple's perceptual `duration` (0.5 s)?
13. **Browser floor after Firefox 159/162 and Safari 27** (new): scroll-driven animations (Chrome 115, Safari 26, Firefox 159), cross-document View Transitions (Chrome 126, Safari 18.2, Firefox 162) and anchor positioning (Chrome 125, Firefox 147, Safari 26; only the `position-anchor` initial value is spec-exact from Chrome/Firefox 151, Safari 27; caniuse marks the whole feature "partial" for that reason) are now in all three engines. Raise the baseline and drop the rAF/FLIP fallbacks for those, or keep supporting engines older than these versions?
14. **Overscroll on desktop engines** (new): Firefox on macOS has its own rubber-band overscroll and Chrome on macOS reportedly bounces only the page body (both unverified). Does custom rubber banding need to be disabled when the engine already bounces, and who tests per engine/OS?
15. **Secondary numbers as tokens** (new): deceleration 0.998 / 0.99 and rubber-band c = 0.55 come from community sources, not Apple. Ship them as provisional tokens now, or block on iOS 26 measurements?
16. **Keyboard-style panels** (new): the keyboard curve (7) is undocumented and may be a spring rather than a cubic-bezier. Model it as a spring token after measurement, or keep a documented `ease` token?

---

## Verification log (2026-12-13)

Method: Apple page JSON (`developer.apple.com/tutorials/data/...json`), WWDC transcripts embedded in the Apple video pages, MDN browser-compat-data 8.1.13 with release dates, caniuse data, GitHub API and raw source, and a script (Python, run through the shell, output not written into the project) that recomputed all spring values, `linear()` tables, settle times, projection and rubber-band arithmetic. No transcript mirror was needed for the WWDC talks (the Apple pages carry the transcript). Result column: **confirmed** (first draft was right), **corrected from X to Y**, **could not verify** (no source found; stays "unverified, needs device measurement" or "secondary" in the doc body).

| # | What was checked | Result | Source |
|---|---|---|---|
| 1 | HIG Motion bullets: purposeful, optional, brief, avoid frequent, let people cancel, system adapts | confirmed | <https://developer.apple.com/design/human-interface-guidelines/motion> |
| 2 | HIG Motion slide example | corrected from "slides in from top = dismisses to top" to "revealed by sliding down from top, should not dismiss sideways" | same |
| 3 | Liquid Glass touch vs trackpad statement location | corrected from "Motion page, Gestures" to the Motion page introduction (statement itself confirmed) | same |
| 4 | HIG Reduce Motion: five bullets (springs tighter, track gestures, no z-depth, fades, no blur in/out) | confirmed | <https://developer.apple.com/design/human-interface-guidelines/accessibility> |
| 5 | WWDC18 #803: instant response, interruptible/redirectable, 1:1, rubber banding, projection, damping + response, 100% vs 80% damping | confirmed | <https://developer.apple.com/videos/play/wwdc2018/803/> |
| 6 | WWDC18 #803: "velocity-preserving release" as a rule, "same spring family" | could not verify (not in transcript) | same |
| 7 | WWDC23 #10158: duration + bounce, bounce range -1..1, perceptual vs settling duration, retarget keeps velocity, springs default | confirmed | <https://developer.apple.com/videos/play/wwdc2023/10158/> |
| 8 | Spring formulas: mass 1, stiffness (2π/d)², damping 4π(1-b)/d, ζ = 1-b (and negative-bounce branch) | confirmed (reproduce Apple's two printed examples: (1, 157.9, 17.6) and (0.63, 0.5)) | <https://developer.apple.com/documentation/swiftui/spring> |
| 9 | `response`/`dampingFraction` formula (stiffness (2π/r)², damping 4πζ/r) | could not verify (Apple gives no equation) | <https://developer.apple.com/documentation/swiftui/spring/init(response:dampingratio:)> |
| 10 | `.smooth` 0.5 / 0, `.snappy` 0.5 / 0.15, `.bouncy` 0.5 / 0.3 | confirmed | <https://developer.apple.com/documentation/swiftui/animation/smooth(duration:extrabounce:)> (and `snappy`, `bouncy`) |
| 11 | `.spring` default duration 0.5, bounce 0 | confirmed (also found: `spring(response:dampingFraction:)` defaults 0.5 / 0.825, added) | <https://developer.apple.com/documentation/swiftui/animation/spring(duration:bounce:blendduration:)> |
| 12 | `.interactiveSpring` response 0.15, dampingFraction 0.86 | confirmed (blendDuration 0.25 added) | <https://developer.apple.com/documentation/swiftui/animation/interactivespring(response:dampingfraction:blendduration:)> |
| 13 | `.interactiveSpring` stiffness 1754 / damping 72.0 | confirmed by recomputation (1754.6 / 72.05); depends on unverified response formula | script |
| 14 | Preset stiffness 157.9, damping 25.1 / 21.4 / 17.6, ζ 1.00 / 0.85 / 0.70 | confirmed by recomputation | script |
| 15 | "Spring visually settled at ~1.0 s (smooth) to 1.2 s (bouncy)"; "settle time roughly 2x duration (0.5%)" | corrected from 1.0 to 1.2 s / 2x to 0.735 / 0.697 / 0.819 s at Apple's epsilon 0.001 (1.47x / 1.39x / 1.64x); 0.59 / 0.54 / 0.56 s (1.18x / 1.08x / 1.11x) at 0.5% | <https://developer.apple.com/documentation/swiftui/spring/settlingduration>, script |
| 16 | Three `linear()` tables (21 points each) | confirmed as exact samples (max diff 0.000); window corrected from 1.0 / 1.0 / 1.2 s to 0.75 / 0.70 / 0.82 s, last sample forced to 1 | script |
| 17 | `spring.sheet` 0.45 s: stiffness 195, damping 25-28 | confirmed by recomputation (195.0; 27.9 at bounce 0, 25.1 at bounce 0.1); the 0.45 s itself has no source | script |
| 18 | "UIView.animate default 0.25 s (UIKit docs)" | corrected from "0.25 s default documented" to "no default duration; uses ease-in-out" | <https://developer.apple.com/documentation/uikit/uiview/animate(withduration:animations:)> |
| 19 | CATransaction implicit-animation default 0.25 s | could not verify | <https://developer.apple.com/documentation/quartzcore/catransaction/animationduration()> (no value) |
| 20 | Navigation push/pop ~0.35 s and release spring | could not verify | n/a |
| 21 | Ionic nav: 540 ms, `cubic-bezier(0.32,0.72,0,1)` | confirmed (imitation of iOS, not Apple data) | <https://github.com/ionic-team/ionic-framework/blob/main/core/src/utils/transition/ios.transition.ts> |
| 22 | Ionic modal: 500 ms same curve | confirmed (imitation) | <https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/modal/animations/ios.enter.ts> |
| 23 | Parallax "~30% left, dims" | corrected from ~30% to Ionic `-33%` and opacity 0.8; Apple's real values could not be verified | ios.transition.ts (above) |
| 24 | Sheet detents medium (about half) / large, grabber tap cycles, swipe to dismiss | confirmed | <https://developer.apple.com/design/human-interface-guidelines/sheets> |
| 25 | Sheet spring ~0.4-0.5 s, dismiss threshold, rubber band beyond detents | could not verify | n/a |
| 26 | Context menu: hold ~0.4 s, lift scale 1.05-1.1, bouncy menu | could not verify (only `UILongPressGestureRecognizer.minimumPressDuration` default 0.5 s exists, a different thing) | <https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/minimumpressduration> |
| 27 | Alert: scale 1.1 to 1.0, ~0.25-0.3 s | could not verify for Apple; Ionic's alert is 1.1 to 1, 200 ms ease-in-out | <https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/alert/animations/ios.enter.ts> |
| 28 | Keyboard animation keys exist (duration in seconds, curve) and curve value 7 | confirmed (curve 7 only secondary: Apple forum) | <https://developer.apple.com/documentation/uikit/uiresponder/keyboardanimationcurveuserinfokey>, <https://developer.apple.com/forums/thread/701769> |
| 29 | Keyboard 0.25 s and `cubic-bezier(0.17, 0.59, 0.4, 0.77)` | could not verify (0.25 s secondary, old iOS 6/7 log; cubic-bezier no source) | <https://developer.apple.com/forums/thread/48088> (not readable), search results |
| 30 | Switch, button press, list-row highlight timings and scales | could not verify | n/a |
| 31 | Haptics "paired with switch, picker detent, sheet snap" | corrected from that list to "switches, sliders, pickers play haptics automatically; impact for a view that snaps into place" | <https://developer.apple.com/design/human-interface-guidelines/playing-haptics> |
| 32 | Deceleration rates 0.998 / 0.99 "Apple documented" | corrected from "A (Apple docs)" to secondary: Apple pages give no numbers; cited URL 404s | <https://developer.apple.com/documentation/uikit/uiscrollview/decelerationrate-swift.struct>, <https://teletype.in/@swift-discipline/uiscrollview-deceleration> |
| 33 | Projection `x + v*rate/(1-rate)`, v in pt/ms, 499 ms | corrected source from "A" to secondary (concept confirmed, formula on a slide); arithmetic confirmed (499.0 / 99.0) | WWDC18 #803, teletype mirror, script |
| 34 | Rubber band `(1 - 1/(x*c/d + 1))*d`, c = 0.55 | corrected status from "M, widely cited" to secondary (2013 gist crediting Grant Paul, 2014 blog); not in Apple sources; algebra checked | <https://gist.github.com/originell/6961057>, <https://www.holko.pl/2014/07/06/inertia-bouncing-rubber-banding-uikit-dynamics/> |
| 35 | Spring-back ~0.3-0.5 s critically damped | could not verify | n/a |
| 36 | Pan start threshold ~10 pt | could not verify (10 pt is the long-press allowableMovement default) | <https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/allowablemovement> |
| 37 | `delaysContentTouches` delays touch-down ~150 ms | mechanism confirmed; 150 ms could not verify | <https://developer.apple.com/documentation/uikit/uiscrollview/delayscontenttouches> |
| 38 | Glass morph via `GlassEffectContainer(spacing:)` + `glassEffectID` | confirmed | <https://developer.apple.com/documentation/swiftui/glasseffectcontainer> |
| 39 | Morph "animated with `.bouncy` typical" | could not verify | n/a |
| 40 | Glass "not animated through opacity alone" / scale+blur materialize | corrected from that paraphrase to Apple's "instead of fading, materialize by modulating light bending and lensing" | <https://developer.apple.com/videos/play/wwdc2025/219/> |
| 41 | Glass interactive: scales, bounces; shimmers | confirmed ("scaling, bouncing, and shimmering"); "around the touch point" could not verify | <https://developer.apple.com/videos/play/wwdc2025/323/> |
| 42 | Tab bar minimises on scroll | confirmed; "spring" and "lens dragged under finger" could not verify | <https://developer.apple.com/documentation/swiftui/tabbarminimizebehavior> |
| 43 | `linear()` 113 / 17.2 / 112 | confirmed | MDN BCD `css.types.easing-function.linear-function` |
| 44 | WAAPI `animate`, `commitStyles`, `updatePlaybackRate` everywhere | confirmed | MDN BCD `api.Element.animate`, `api.Animation.*` |
| 45 | View Transitions same-doc 111 / 18.0 / 144 | confirmed (Firefox 144 = 2025-10-14) | MDN BCD `api.Document.startViewTransition`; caniuse `view-transitions` |
| 46 | View Transitions cross-doc Firefox "no" | corrected from "no" to Firefox 162 (2026-12-08); Chrome 126 and Safari 18.2 confirmed | MDN BCD `css.at-rules.view-transition`; caniuse `cross-document-view-transitions` |
| 47 | Scroll-driven animations Firefox "flag / not shipped" | corrected from flag/not shipped to Firefox 159 (2026-10-27); Chrome 115, Safari 26 confirmed | MDN BCD `css.properties.animation-timeline`; <https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline> |
| 48 | `@starting-style` 117 / 17.5 / 129; `allow-discrete` 117 / 17.4 / 129 | confirmed | MDN BCD `css.at-rules.starting-style`, `css.properties.transition-behavior` |
| 49 | Popover 114 / 17 / 125 | confirmed | MDN BCD `html.global_attributes.popover` |
| 50 | Anchor positioning 125 / 26 / "147?" | confirmed (147 shipped). CORRECTED 2026-12-13: only `position-anchor` is partial (initial value) until Chrome 151, Firefox 151, Safari 27; `anchor-name`, `anchor()`, `position-area`, `position-try-fallbacks` carry no partial flag in BCD 8.1.13 (earlier text said all three engines were partial) | MDN BCD `css.properties.anchor-name`, `position-anchor`, `css.types.anchor`; caniuse `css-anchor-positioning` |
| 51 | `getCoalescedEvents` supported "yes" everywhere | corrected from all-browsers to Safari 18.2+ (Chrome 58, Firefox 59) | MDN BCD `api.PointerEvent.getCoalescedEvents` |
| 52 | Scroll snap, pointer capture, `backdrop-filter`, `<dialog>` support | confirmed (versions added) | MDN BCD |
| 53 | WebKitGTK may lack View Transitions | corrected from "may lack" to present since 2.46, cross-document since 2.48 | <https://wpewebkit.org/blog/2024-wpewebkit-2.46.html>, <https://webkitgtk.org/2025/04/08/webkitgtk-2.48.html> |
| 54 | WebKitGTK scroll-driven animations / anchor positioning | could not verify | <https://webkitgtk.org/2026/09/16/webkitgtk-2.54-highlights.html> (not mentioned) |
| 55 | Electron / WebView2 / WKWebView version mapping | Electron and WebView2 verified 2026-12-13 (45.7.0 = Chromium 156; Edge stable 159.0.4402.55; WebView2 Evergreen follows Edge); WKWebView version on macOS 26.x still could not verify | <https://electronjs.org/headers/index.json>, <https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel> |
| 56 | Compositor-only property lists | could not verify (MDN confirms transform only) | <https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/CSS_JavaScript_animation_performance> |
| 57 | "Apple tracks ProMotion 120 Hz" | could not verify (HIG: 30 to 60 fps for games only) | <https://developer.apple.com/design/human-interface-guidelines/motion> |
| 58 | "Chromium/Firefox on desktop have no native overscroll bounce" | corrected from "do not" to "Firefox on macOS does (Bugzilla), Chrome on macOS body only (undated, unverified)" | <https://bugzilla.mozilla.org/show_bug.cgi?id=1697681> |
| 59 | Safari edge swipe-back reserve ~20 px | could not verify | <https://developer.apple.com/design/human-interface-guidelines/gestures> (only generic) |
| 60 | Licences MIT: Motion, react-spring, Ionic, Vaul, Framework7, Konsta, Swiper, wobble; Apache-2.0: linear-easing-generator, Material Web | confirmed | GitHub API `/repos/<owner>/<repo>` |
| 61 | Popmotion MIT; Rebound BSD; WebKit BSD-style | could not verify (no SPDX id; Rebound archived, Popmotion unmaintained since 2024) | GitHub API |
| 62 | "Material Web spring tokens" | corrected from "spring tokens" to none (zero "spring" in the motion tokens file) | <https://github.com/material-components/material-web/blob/main/tokens/versions/v0_192/_md-sys-motion.scss> |
| 63 | WebKit `SpringSolver` for CSS `spring()` | confirmed as history (2016, never standardised) | <https://bugs.webkit.org/show_bug.cgi?id=158403>, <https://github.com/w3c/csswg-drafts/issues/280> |
| 64 | Doc links: `playing-haptics`, `uisheetpresentationcontroller/detent`, keyboard keys, `animate(withduration:animations:)` | confirmed (all resolve); `uiscrollview/decelerationrate` is a 404 on the data endpoint | Apple data endpoint |

**Tally of the 64 rows (counted from the Result column):** 29 confirmed, 16 corrected, 19 could not verify. Row 37 (mechanism confirmed, 150 ms not) is counted as could not verify; rows 41 and 42 are counted as confirmed although a detail inside each is unverified (stated in the row). Update 2026-12-13 (contradiction cross-check): row 50 re-corrected (only `position-anchor` is partial), row 55 now partly verified (Electron, WebView2), Edge stable is 159 not 158; tally above not recounted.

**Key corrections, in order of impact:** (1) settle times and `linear()` windows (rows 15, 16); (2) `UIView.animate` has no documented 0.25 s default (18); (3) deceleration rates and rubber-band constant are not Apple-documented numbers (32 to 34); (4) Firefox now ships scroll-driven animations and cross-document View Transitions, WebKitGTK has View Transitions, `getCoalescedEvents` is Safari 18.2+ (45 to 53); (5) Material Web has no spring tokens (62).

**Only a real device can settle:** every Apple UI timing in 2.3, the iOS 26 values of 0.998 / 0.99 / 0.55, spring-back, pan threshold and 150 ms touch delay, the keyboard curve, and all Liquid Glass magnitudes (list in section 6).
