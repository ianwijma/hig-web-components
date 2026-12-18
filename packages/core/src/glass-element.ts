import { LitElement, unsafeCSS, type CSSResultGroup, type CSSResultOrNative, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { REDUCED_MOTION_QUERY, getPreferences, observePreferences } from './a11y/preferences';
import { applyCssSettings } from './config/css';
import { devWarn } from './config/dev';
import { resolveSetting } from './config/resolve';
import { GLASS_LEVELS, SETTINGS, type GlassSettingDefinition, type GlassSettingName } from './config/settings';
import { onConfigChange, onShadowHostSettingChange } from './config/store';
import { insetStyles } from './layout/insets';
import {
  readSizeClass,
  SIZE_CLASS_ANIMATION,
  SIZE_CLASS_PROPERTY_HORIZONTAL,
  SIZE_CLASS_PROPERTY_VERTICAL,
  SIZE_CLASS_SENTINEL_ATTRIBUTE,
  sizeClassStyles,
  type GlassSizeClass,
} from './layout/size-class';
import { getWindowState, onWindowStateChange } from './layout/window-state';
import { colorTokenStyles } from './tokens/colors.generated';
import { metricTokenStyles } from './tokens/metrics.generated';
import { MOTION_TOKENS } from './tokens/motion';
import { motionTokenStyles } from './tokens/motion.generated';

/**
 * Plain CSS transitions that read `--glass-motion-<name>-duration` and `-easing` follow the `motion` setting (G5).
 * `none`: every duration is 0ms. `reduced`: the spring tokens take the duration and easing of the `fade` token.
 * The states are set by `#syncMotionStates`. Built from the token list, so a new token is covered.
 */
function motionModeStyles(): CSSResultOrNative {
  return unsafeCSS(
    [
      ':host(:state(motion-reduced)) {',
      ...MOTION_TOKENS.filter((token) => token.name !== 'fade').flatMap((token) => [
        `  --glass-motion-${token.name}-duration: var(--glass-motion-fade-duration);`,
        `  --glass-motion-${token.name}-easing: var(--glass-motion-fade-easing);`,
      ]),
      '}',
      ':host(:state(motion-none)) {',
      ...MOTION_TOKENS.map((token) => `  --glass-motion-${token.name}-duration: 0ms;`),
      '}',
    ].join('\n'),
  );
}

export const CONTROL_SIZES: readonly GlassControlSize[] = ['small', 'medium', 'large'];

/** Platform a component can be asked to mimic. `auto` follows the input device (D: P3). */
export type GlassPlatformSetting = 'auto' | 'ios' | 'macos';

/** The platform after `auto` is resolved. */
export type GlassPlatform = 'ios' | 'macos';

/** Control size step (A2, `controlSize`). */
export type GlassControlSize = 'small' | 'medium' | 'large';

/** Query that is true on touch devices (D: P3). */
export const TOUCH_QUERY = '(pointer: coarse)';

/**
 * Base class of every glass component (D: P5).
 *
 * It is abstract and has no tag. A component extends it, sets `static tagName`
 * and is registered by the app with `define(...)` (D: Q24, G1-b). Importing this
 * file registers nothing.
 *
 * Every glass element adopts the colour tokens (`--glass-color-*`) and the metric tokens
 * (`--glass-font-*`, `--glass-space-*`, `--glass-radius-*`, `--glass-size-*`) first, before
 * the subclass's own `static styles`. The metric tokens switch with the custom states
 * `platform-ios` / `platform-macos` and `control-size-*`, which this class keeps in sync
 * with the resolved settings (G4b).
 *
 * @cssstate platform-ios - The resolved platform is iOS. Exactly one of `platform-ios` and `platform-macos` is set.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small. Exactly one `control-size-*` state is set.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 * @cssstate size-class-horizontal-compact - The horizontal size class is compact (container narrower than 640px). Exactly one `size-class-horizontal-*` state is set (D: G17-1).
 * @cssstate size-class-horizontal-regular - The horizontal size class is regular (container 640px or wider).
 * @cssstate size-class-vertical-compact - The vertical size class is compact (container lower than 480px). Exactly one `size-class-vertical-*` state is set (D: G17-2).
 * @cssstate size-class-vertical-regular - The vertical size class is regular (container 480px or higher).
 * @cssstate motion-full - The resolved motion level is full (`motion` setting, or `auto` and no Reduce Motion preference). Exactly one `motion-*` state is set. Plain CSS transitions that use `--glass-motion-*` tokens follow it (G5).
 * @cssstate motion-reduced - The resolved motion level is reduced. The spring tokens take the duration and easing of `fade`.
 * @cssstate motion-none - The resolved motion level is none. Every `--glass-motion-*-duration` is 0ms.
 * @cssstate window-inactive - The window is not active (it lost focus). Set whenever it is inactive, whatever the `windowInactiveDim` setting.
 * @cssstate window-inactive-dim - The window is inactive and the global `windowInactiveDim` setting is on. Components dim with `:host(:state(window-inactive-dim))`.
 *
 * @cssprop --glass-size-class-horizontal - `compact` or `regular`. From the nearest `glass-layout` container, else the viewport width (640px).
 * @cssprop --glass-size-class-vertical - `compact` or `regular`. From the nearest `glass-layout` container with `size` containment, else the viewport height (480px).
 * @cssprop --glass-space-safe-area-top - Safe-area inset. Set the hook `--glass-env-safe-area-inset-top` on an ancestor, else `env(safe-area-inset-top)`, else 0px. Same for `-right`, `-bottom`, `-left`.
 * @cssprop --glass-space-safe-area-right - Safe-area inset on the right.
 * @cssprop --glass-space-safe-area-bottom - Safe-area inset at the bottom.
 * @cssprop --glass-space-safe-area-left - Safe-area inset on the left.
 * @cssprop --glass-space-titlebar-x - Titlebar overlay area x. Hook `--glass-env-titlebar-area-x`, else `env(titlebar-area-x)`, else 0px.
 * @cssprop --glass-space-titlebar-y - Titlebar overlay area y.
 * @cssprop --glass-space-titlebar-width - Titlebar overlay area width. 0px means no overlay.
 * @cssprop --glass-space-titlebar-height - Titlebar overlay area height.
 *
 * The shadow root uses `delegatesFocus`, so focusing the host focuses the first
 * focusable part inside it.
 *
 * Custom states are set with {@link setCustomState} and read in CSS with `:state(name)`.
 *
 * Settings resolve in this order: component, nearest `<glass-config>` area, global
 * `configure()`, built-in default (D: P1, P2). The native `lang` and `dir` attributes
 * act as the locale and direction settings.
 *
 * @attr {'auto' | 'ios' | 'macos'} platform - Size set and shapes. `auto`: touch is iOS, mouse is macOS (D: P3).
 * @attr {'small' | 'medium' | 'large'} control-size - Size step.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method.
 * @attr {string} glass-level - See-through level, one of `GLASS_LEVELS` (`frosted`, `thick`, `regular`, `thin`, `clear`; default `regular`).
 * @attr {'auto' | 'light' | 'dark'} color-scheme - Colour scheme. `auto` follows the browser.
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour.
 * @attr {'browser' | 'ios'} scrolling - Scroll behaviour of a scroll view.
 * @attr {'window' | 'container'} sheet-by - Whether the width of the window or of the container makes a popover a sheet.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level. `auto` follows `prefers-reduced-motion`.
 * @attr {'auto' | 'none' | 'smooth' | 'snappy' | 'bouncy'} motion-enter - Token of the enter animation. `auto` uses the component's motion map. Same for `motion-exit`, `motion-press`, `motion-state`, `motion-drag`, `motion-scroll`, `motion-morph` and `motion-loop`.
 * @attr {'declared' | 'html-in-canvas' | 'none'} webgl-backdrop - Backdrop source of the WebGL renderer.
 * @attr {'browser' | 'apple'} context-menu - Native menu or the Apple long-press menu.
 * @attr {'web-share' | 'apple'} share - OS share sheet or the library sheet.
 * @attr {'auto' | 'apple' | 'pc'} key-style - How `glass-kbd` shows keys: Apple glyphs, PC words, or `auto` (follow the device).
 * @attr {boolean} [gestures=true] - Sheet drag, back swipe, swipe actions, pull to refresh. `on` or `off`.
 * @attr {number} [long-press-duration=500] - Hold time of a long press in ms (Apple's `minimumPressDuration`).
 * @attr {number} [long-press-movement=10] - How far the pointer may move during a long press in px (Apple's `allowableMovement`).
 */
export abstract class GlassElement extends LitElement {
  static override shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  /** Puts the colour tokens before the subclass styles, whatever `static styles` is. */
  protected static override finalizeStyles(styles?: CSSResultGroup): CSSResultOrNative[] {
    return [
      colorTokenStyles,
      metricTokenStyles,
      motionTokenStyles,
      motionModeStyles(),
      sizeClassStyles,
      insetStyles,
      ...super.finalizeStyles(styles),
    ];
  }

  /**
   * Platform set on this component. Unset by default (no attribute), so G3 can
   * look at the area, global and default levels (D: P1).
   */
  @property({ reflect: true })
  // `null` is what Lit sets when the attribute is removed.
  accessor platform: GlassPlatformSetting | null | undefined;

  /** Size step set on this component. Unset by default, same as `platform`. */
  @property({ attribute: 'control-size', reflect: true })
  accessor controlSize: GlassControlSize | null | undefined;

  readonly #internals: ElementInternals = this.attachInternals();
  #unsubscribeConfig: (() => void) | undefined;
  #touchQuery: MediaQueryList | undefined;
  readonly #onTouchChange = () => {
    // Only a device guess depends on the pointer: when the resolved platform is `auto`.
    if (resolveSetting(this, 'platform') === 'auto') this.requestUpdate();
  };

  /**
   * ElementInternals of this element. An element can only call `attachInternals()`
   * once, so mixins and subclasses (forms, a11y) must use this.
   */
  protected get internals(): ElementInternals {
    return this.#internals;
  }

  /** The platform in use: the resolved `platform` setting (component, area, global), or the device guess when `auto`. */
  get resolvedPlatform(): GlassPlatform {
    const platform = resolveSetting(this, 'platform');
    if (platform !== 'auto') return platform;
    const touch = this.#touchQuery?.matches ?? globalThis.matchMedia?.(TOUCH_QUERY).matches;
    return touch ? 'ios' : 'macos';
  }

  /** The size step in use: the resolved `controlSize` setting (component, area, global, default `medium`). Shown as the `control-size-*` custom state, which picks the `--glass-size-control-height` alias. */
  get resolvedControlSize(): GlassControlSize {
    return resolveSetting(this, 'controlSize');
  }

  /** The horizontal size class: `compact` below 640px of container (or viewport) width, else `regular` (D: G17-1). Read from the browser, not measured. */
  get horizontalSizeClass(): GlassSizeClass {
    return readSizeClass(this).horizontal;
  }

  /** The vertical size class: `compact` below 480px of container (or viewport) height, else `regular` (D: G17-2). */
  get verticalSizeClass(): GlassSizeClass {
    return readSizeClass(this).vertical;
  }

  #windowActive = true;
  #unsubscribeWindow: (() => void) | undefined;
  #unsubscribeWindowConfig: (() => void) | undefined;
  #unsubscribeMotion: (() => void) | undefined;
  // `transitionrun` is not composed, so the listener sits on the sentinel inside the shadow root.
  readonly #onSizeClassTransition = (event: TransitionEvent) => {
    if (event.propertyName === SIZE_CLASS_PROPERTY_HORIZONTAL || event.propertyName === SIZE_CLASS_PROPERTY_VERTICAL) {
      this.#syncSizeClassStates();
    }
  };

  // No transition starts for an element that was not rendered, so the sentinel animation tells when it is rendered again.
  readonly #onSizeClassRender = (event: AnimationEvent) => {
    if (event.animationName === SIZE_CLASS_ANIMATION) this.#syncSizeClassStates();
  };

  /**
   * Adds the sentinel that signals size class changes (`transitionrun`, `animationstart`) as first child of the shadow root.
   * Page CSS cannot reach it, so a `transition` on the tag does not stop the states. Lit renders after it.
   */
  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    const sentinel = this.ownerDocument.createElement('span');
    sentinel.setAttribute(SIZE_CLASS_SENTINEL_ATTRIBUTE, '');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.addEventListener('transitionrun', this.#onSizeClassTransition);
    // The sentinel starts its animation whenever it starts being rendered (shown, dialog opened).
    sentinel.addEventListener('animationstart', this.#onSizeClassRender);
    root.prepend(sentinel);
    return root;
  }

  #syncSizeClassStates(): void {
    const { horizontal, vertical } = readSizeClass(this);
    this.setCustomState('size-class-horizontal-compact', horizontal === 'compact');
    this.setCustomState('size-class-horizontal-regular', horizontal === 'regular');
    this.setCustomState('size-class-vertical-compact', vertical === 'compact');
    this.setCustomState('size-class-vertical-regular', vertical === 'regular');
  }

  #syncWindowStates(): void {
    this.setCustomState('window-inactive', !this.#windowActive);
    this.setCustomState('window-inactive-dim', !this.#windowActive && resolveSetting(this, 'windowInactiveDim'));
  }

  /**
   * Sets exactly one `platform-*` and one `control-size-*` custom state from the resolved settings.
   * A subclass may override it (`<glass-config>` does). The size class and window states do not
   * depend on it: this class keeps them in sync on its own (connect, `transitionrun`, window events, config changes).
   */
  protected syncMetricStates(): void {
    const platform = this.resolvedPlatform;
    this.setCustomState('platform-ios', platform === 'ios');
    this.setCustomState('platform-macos', platform === 'macos');
    const size = this.resolvedControlSize;
    for (const step of CONTROL_SIZES) this.setCustomState(`control-size-${step}`, step === size);
  }

  /**
   * Sets exactly one `glass-level-*` custom state from the resolved `glass-level` setting. For components that draw glass
   * (`glass-surface`, the glass looks of `glass-button`), so CSS can pick colours per level. Also sets `glass-dimmed` while the
   * level draws its dark dim: only `clear`, and not under Reduce Transparency or Increase Contrast (the renderers draw no dim
   * there, see `modeTokens` in `glass/renderer-css.ts`). Light labels follow `glass-dimmed`, not the level.
   */
  protected syncGlassLevelStates(): void {
    const level = resolveSetting(this, 'glassLevel');
    for (const name of GLASS_LEVELS) this.setCustomState(`glass-level-${name}`, name === level);
    const { reducedTransparency, moreContrast } = getPreferences(this);
    this.setCustomState('glass-dimmed', level === 'clear' && !reducedTransparency && !moreContrast);
  }

  /** Sets exactly one `motion-*` custom state from the resolved `motion` setting (`auto` reads the Reduce Motion query). */
  #syncMotionStates(): void {
    const setting = resolveSetting(this, 'motion');
    const mode = setting === 'auto' ? (globalThis.matchMedia?.(REDUCED_MOTION_QUERY).matches ? 'reduced' : 'full') : setting;
    for (const level of ['full', 'reduced', 'none']) this.setCustomState(`motion-${level}`, level === mode);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncMetricStates();
    this.#syncMotionStates();
  }

  /**
   * The custom states, held for the life of the element. WebKit keeps the members of a `CustomStateSet` in its JS wrapper:
   * once nothing holds the wrapper it can be collected, and the next `internals.states` is a new, empty set (`has()` says
   * false while `:state()` still matches). Holding it keeps one wrapper.
   */
  readonly #states: CustomStateSet = this.#internals.states;

  /** Adds or removes a custom state, visible as `:state(name)` in CSS. */
  protected setCustomState(name: string, on: boolean): void {
    if (on) this.#states.add(name);
    else this.#states.delete(name);
  }

  /** True when the custom state is set. */
  protected hasCustomState(name: string): boolean {
    return this.#states.has(name);
  }

  /**
   * Config subscription hook. Called when the element connects. By default it
   * subscribes to config changes (global values and areas) and to the setting attributes
   * of the shadow hosts above it (a host is an area for its shadow tree, so a glass element
   * inside a composing host follows the host's live `platform`, `control-size`, `motion`, ...).
   * Returns the function that unsubscribes. A subclass may override it.
   */
  protected subscribeConfig(): (() => void) | void {
    const stopConfig = onConfigChange(() => this.configChanged());
    const stopHosts = onShadowHostSettingChange(this, () => this.configChanged());
    return () => {
      stopConfig();
      stopHosts();
    };
  }

  /** Called when a config value changed. Default: render again. */
  protected configChanged(): void {
    this.requestUpdate();
  }

  /** Called after an attribute that backs a setting changed. Does nothing here. `<glass-config>` uses it to notify. */
  protected settingAttributeChanged(): void {}

  static override get observedAttributes(): string[] {
    const attributes = new Set(super.observedAttributes);
    for (const definition of Object.values(SETTINGS)) attributes.add(definition.attribute);
    return [...attributes];
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    if (old === value) return;
    const entry = Object.entries(SETTINGS).find(([, definition]) => definition.attribute === name);
    if (!entry) return;
    const [setting, definition] = entry as [GlassSettingName, GlassSettingDefinition<unknown>];
    if (definition.scope === 'global') {
      if (value !== null) {
        devWarn(
          `${setting} is global only. Set it with configure(); the "${name}" attribute on <${this.localName}> is ignored.`,
        );
      }
    } else {
      // `lang` and `dir` are native attributes with their own values (`dir="auto"`), so they do not warn.
      if (value !== null && name !== 'lang' && name !== 'dir' && definition.parse(value) === undefined) {
        devWarn(
          `Invalid value "${value}" for ${setting} on <${this.localName}>. It is skipped and the next level is used.`,
        );
      }
      if (definition.channel === 'css') {
        applyCssSettings(this);
      } else if (!(this.constructor as typeof GlassElement).elementProperties.has(setting)) {
        // Parser-created markup upgrades with its attributes before the element connects: there is no render root yet,
        // and `connectedCallback` calls `configChanged` itself. A subclass can rely on the render root being there.
        if (this.renderRoot) this.configChanged();
      }
    }
    this.settingAttributeChanged();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#touchQuery = globalThis.matchMedia?.(TOUCH_QUERY);
    this.#touchQuery?.addEventListener('change', this.#onTouchChange);
    this.#unsubscribeConfig = this.subscribeConfig() ?? undefined;
    this.#unsubscribeWindow = onWindowStateChange((state) => {
      this.#windowActive = state.active;
      this.#syncWindowStates();
    });
    // `windowInactiveDim` is global: a config change re-syncs the dim state, even when a subclass does not render again.
    this.#unsubscribeWindowConfig = onConfigChange(() => this.#syncWindowStates());
    // The Reduce Motion query and `configure()` change the motion states even when the element does not render again.
    this.#unsubscribeMotion = observePreferences(this, () => this.#syncMotionStates());
    this.#syncMotionStates();
    // Same value as the shared store, so every element agrees with getWindowState().
    this.#windowActive = getWindowState().active;
    // Set the states now, so the first paint already has the right metrics.
    this.#syncSizeClassStates();
    this.#syncWindowStates();
    this.syncMetricStates();
    // The nearest area may have changed while disconnected, so read the settings again.
    this.configChanged();
  }

  override disconnectedCallback(): void {
    this.#unsubscribeConfig?.();
    this.#unsubscribeConfig = undefined;
    this.#touchQuery?.removeEventListener('change', this.#onTouchChange);
    this.#touchQuery = undefined;
    this.#unsubscribeWindow?.();
    this.#unsubscribeWindow = undefined;
    this.#unsubscribeWindowConfig?.();
    this.#unsubscribeWindowConfig = undefined;
    this.#unsubscribeMotion?.();
    this.#unsubscribeMotion = undefined;
    super.disconnectedCallback();
  }
}
