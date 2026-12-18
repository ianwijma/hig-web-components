import { html, type PropertyValues, type TemplateResult } from 'lit';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import type { MotionMap } from '../../motion/motion-map';
import { GlassDisclosureGroup } from '../disclosure-group/disclosure-group';
import { accordionStyles } from './accordion.styles';

/** Numbers the accordions, so each one gets its own group name. Counts up when an accordion is created. */
let accordionCount = 0;

/**
 * A stack of disclosure groups of which one is open at most (extra, P18; C3-13). The groups are its light DOM
 * children (the default slot). The accordion gives every `glass-disclosure-group` child that has no `name` of its own
 * one shared name, `glass-accordion-<n>` (a different one per accordion), so the native `<details name>` rule holds:
 * opening one panel closes the other (zero or one open). A child added later gets the name too, and a child that leaves
 * the accordion loses the name the accordion gave it. A child with its own `name` keeps it. It has no role (the groups are
 * native `<details>`), no background, and a separator line between the groups.
 *
 * @example
 * // <glass-accordion>
 * //   <glass-disclosure-group label="One">First panel</glass-disclosure-group>
 * //   <glass-disclosure-group label="Two">Second panel</glass-disclosure-group>
 * // </glass-accordion>
 *
 * @tagname glass-accordion
 *
 * @slot - The `glass-disclosure-group` panels.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The lines use the tertiary label colour.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The lines use the tertiary label colour.
 *
 * @cssprop {<color>} [--glass-separator-color=var(--glass-color-separator)] - Colour of the lines between the panels.
 */
export class GlassAccordion extends GlassElement {
  static tagName = 'glass-accordion';

  /** @internal The elements it is made for. `define(GlassAccordion)` registers them first (G26-e). */
  static dependencies = [GlassDisclosureGroup];

  static override styles = [accordionStyles];

  /** The accordion does not animate: each group animates itself (height and fade, see `glass-disclosure-group`). */
  static motion: MotionMap = {};

  readonly #preferences = new GlassPreferencesController(this);
  readonly #name = `glass-accordion-${++accordionCount}`;
  /** The groups that carry the name this accordion gave them. */
  readonly #given = new Set<Element>();

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The groups keep their place in the page, but the accordion no longer decides: the names it gave are taken back.
    for (const group of this.#given) this.#release(group);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A reconnected accordion names its groups again (the slot may not fire again).
    this.#assign();
  }

  /** Takes the name back, when it is still the one the accordion gave. */
  #release(group: Element): void {
    if (group.getAttribute('name') === this.#name) group.removeAttribute('name');
    this.#given.delete(group);
  }

  /** Names every group child without a name of its own, and takes the name from the ones that left. */
  #assign(): void {
    const groups = [...this.children].filter((child) => child.localName === GlassDisclosureGroup.tagName);
    for (const group of [...this.#given]) {
      if (!groups.includes(group) || group.getAttribute('name') !== this.#name) this.#release(group);
    }
    for (const group of groups) {
      if (this.#given.has(group) || group.hasAttribute('name')) continue;
      group.setAttribute('name', this.#name);
      this.#given.add(group);
    }
  }

  protected override render(): TemplateResult {
    return html`<slot @slotchange=${() => this.#assign()}></slot>`;
  }
}
