import { LitElement, type CSSResultGroup, type CSSResultOrNative, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { applyCssSettings } from './config/css';
import { devWarn } from './config/dev';
import { resolveSetting } from './config/resolve';
import { SETTINGS, type GlassSettingDefinition, type GlassSettingName } from './config/settings';
import { onConfigChange } from './config/store';
import { colorTokenStyles } from './tokens/colors.generated';
import { metricTokenStyles } from './tokens/metrics.generated';
import { motionTokenStyles } from './tokens/motion.generated';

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
 * @attr {string} glass-level - See-through level, one of `GLASS_LEVELS` (placeholder names, unconfirmed).
 * @attr {'auto' | 'light' | 'dark'} color-scheme - Colour scheme. `auto` follows the browser.
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour.
 * @attr {'browser' | 'ios'} scrolling - Scroll behaviour of a scroll view.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level. `auto` follows `prefers-reduced-motion`.
 * @attr {'auto' | 'none' | 'smooth' | 'snappy' | 'bouncy'} motion-enter - Token of the enter animation. `auto` uses the component's motion map. Same for `motion-exit`, `motion-press`, `motion-state`, `motion-drag`, `motion-scroll`, `motion-morph` and `motion-loop`.
 * @attr {'declared' | 'html-in-canvas' | 'none'} webgl-backdrop - Backdrop source of the WebGL renderer.
 * @attr {'browser' | 'apple'} context-menu - Native menu or the Apple long-press menu.
 * @attr {'web-share' | 'apple'} share - OS share sheet or the library sheet.
 * @attr {boolean} gestures - Sheet drag, back swipe, swipe actions, pull to refresh. `on` or `off`.
 */
export abstract class GlassElement extends LitElement {
  static override shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  /** Puts the colour tokens before the subclass styles, whatever `static styles` is. */
  protected static override finalizeStyles(styles?: CSSResultGroup): CSSResultOrNative[] {
    return [colorTokenStyles, metricTokenStyles, motionTokenStyles, ...super.finalizeStyles(styles)];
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

  /** Sets exactly one `platform-*` and one `control-size-*` custom state from the resolved settings. A subclass may override it (`<glass-config>` does). */
  protected syncMetricStates(): void {
    const platform = this.resolvedPlatform;
    this.setCustomState('platform-ios', platform === 'ios');
    this.setCustomState('platform-macos', platform === 'macos');
    const size = this.resolvedControlSize;
    for (const step of CONTROL_SIZES) this.setCustomState(`control-size-${step}`, step === size);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncMetricStates();
  }

  /** Adds or removes a custom state, visible as `:state(name)` in CSS. */
  protected setCustomState(name: string, on: boolean): void {
    if (on) this.#internals.states.add(name);
    else this.#internals.states.delete(name);
  }

  /** True when the custom state is set. */
  protected hasCustomState(name: string): boolean {
    return this.#internals.states.has(name);
  }

  /**
   * Config subscription hook. Called when the element connects. By default it
   * subscribes to config changes (global values and areas) and returns the
   * function that unsubscribes. A subclass may override it.
   */
  protected subscribeConfig(): (() => void) | void {
    return onConfigChange(() => this.configChanged());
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
        this.configChanged();
      }
    }
    this.settingAttributeChanged();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#touchQuery = globalThis.matchMedia?.(TOUCH_QUERY);
    this.#touchQuery?.addEventListener('change', this.#onTouchChange);
    this.#unsubscribeConfig = this.subscribeConfig() ?? undefined;
    // Set the states now, so the first paint already has the right metrics.
    this.syncMetricStates();
    // The nearest area may have changed while disconnected, so read the settings again.
    this.configChanged();
  }

  override disconnectedCallback(): void {
    this.#unsubscribeConfig?.();
    this.#unsubscribeConfig = undefined;
    this.#touchQuery?.removeEventListener('change', this.#onTouchChange);
    this.#touchQuery = undefined;
    super.disconnectedCallback();
  }
}
