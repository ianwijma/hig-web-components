import { LitElement } from 'lit';
import { property } from 'lit/decorators.js';

/** Platform a component can be asked to mimic. `auto` follows the input device (D: P3). */
export type GlassPlatformSetting = 'auto' | 'ios' | 'macos';

/** The platform after `auto` is resolved. */
export type GlassPlatform = 'ios' | 'macos';

/** Control size step (A2, `controlSize`). */
export type GlassControlSize = 'small' | 'medium' | 'large';

/** Query that is true on touch devices (D: P3). */
const TOUCH_QUERY = '(pointer: coarse)';

/**
 * Base class of every glass component (D: P5).
 *
 * It is abstract and has no tag. A component extends it, sets `static tagName`
 * and is registered by the app with `define(...)` (D: Q24, G1-b). Importing this
 * file registers nothing.
 *
 * The shadow root uses `delegatesFocus`, so focusing the host focuses the first
 * focusable part inside it.
 *
 * Custom states are set with {@link setCustomState} and read in CSS with `:state(name)`.
 *
 * @attr {'auto' | 'ios' | 'macos'} platform - Size set and shapes. `auto`: touch is iOS, mouse is macOS (D: P3).
 * @attr {'small' | 'medium' | 'large'} control-size - Size step.
 */
export abstract class GlassElement extends LitElement {
  static override shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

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
    // Only a device guess depends on the pointer: unset, `auto`, removed or invalid values.
    if (this.platform !== 'ios' && this.platform !== 'macos') this.requestUpdate();
  };

  /**
   * ElementInternals of this element. An element can only call `attachInternals()`
   * once, so mixins and subclasses (forms, a11y) must use this.
   */
  protected get internals(): ElementInternals {
    return this.#internals;
  }

  /** The platform in use: the `platform` value, or the device guess when unset or `auto`. */
  get resolvedPlatform(): GlassPlatform {
    if (this.platform === 'ios' || this.platform === 'macos') return this.platform;
    const touch = this.#touchQuery?.matches ?? globalThis.matchMedia?.(TOUCH_QUERY).matches;
    return touch ? 'ios' : 'macos';
  }

  /** The size step in use: the `controlSize` value, or `medium` when unset, removed or unknown. G4b maps it to a size set. */
  get resolvedControlSize(): GlassControlSize {
    const size = this.controlSize;
    return size === 'small' || size === 'medium' || size === 'large' ? size : 'medium';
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
   * Config subscription hook. Called when the element connects. G3 overrides it,
   * subscribes to the config and returns a function that unsubscribes. The base
   * does nothing.
   */
  protected subscribeConfig(): (() => void) | void {}

  /** Called when a config value changed. Default: render again. G3 may refine it. */
  protected configChanged(): void {
    this.requestUpdate();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#touchQuery = globalThis.matchMedia?.(TOUCH_QUERY);
    this.#touchQuery?.addEventListener('change', this.#onTouchChange);
    this.#unsubscribeConfig = this.subscribeConfig() ?? undefined;
  }

  override disconnectedCallback(): void {
    this.#unsubscribeConfig?.();
    this.#unsubscribeConfig = undefined;
    this.#touchQuery?.removeEventListener('change', this.#onTouchChange);
    this.#touchQuery = undefined;
    super.disconnectedCallback();
  }
}
