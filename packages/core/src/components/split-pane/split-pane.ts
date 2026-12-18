import { html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPaneBase, PANE_ELEMENT_ID, type GlassPaneEdge, type GlassPaneMetrics } from '../../bases/pane-base';
import { splitPaneStyles } from './split-pane.styles';

/**
 * One column of a `glass-split-view` (C5-14), like a column of SwiftUI's `NavigationSplitView`. It wraps a real
 * `<section part="base">` in its shadow root, named by `label`. Put it in a split view, with the sidebar or the content in
 * it. Every pane but the last has a width (`width`, between `min-width` and `max-width`) and a divider on its trailing
 * edge that the user drags, or moves with the arrow keys; the last pane fills the rest. Everything the divider does is
 * documented on {@link GlassPaneBase}.
 *
 * It is not form-associated and fires no event (S36-e). Defaults: 320 px wide, between 200 and 480 (provisional, S36-d).
 *
 * @example
 * // <glass-split-view style="block-size: 24rem">
 * //   <glass-split-pane name="sidebar" label="Folders">…</glass-split-pane>
 * //   <glass-split-pane name="detail" label="Message">…</glass-split-pane>
 * // </glass-split-view>
 *
 * @tagname glass-split-pane
 *
 * @attr {string} name - Name of the pane. The `compact-pane` of the split view picks the pane to show in compact width by it.
 */
export class GlassSplitPane extends GlassPaneBase {
  static tagName = 'glass-split-pane';

  static override styles = [GlassPaneBase.styles, splitPaneStyles];

  /** Name of the pane. The `compact-pane` attribute of the split view refers to it. */
  @property({ reflect: true })
  accessor name = '';

  protected override get edge(): GlassPaneEdge {
    return 'trailing';
  }

  protected override get metrics(): GlassPaneMetrics {
    return { width: '--glass-size-split-pane-width', min: '--glass-size-split-pane-min-width', max: '--glass-size-split-pane-max-width' };
  }

  protected override renderPane(content: TemplateResult): TemplateResult {
    return html`<section part="base" id=${PANE_ELEMENT_ID}>${content}</section>`;
  }
}
