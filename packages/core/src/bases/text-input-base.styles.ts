import { css } from 'lit';

/**
 * The look shared by every text input (S08): the text field, secure field, number field, text view, and later the search
 * and token fields. A subclass puts it first: `static styles = [GlassTextInputBase.styles, ownStyles]`.
 *
 * It is not glass: HIG text fields are filled, not Liquid Glass, so there is no surface, glass level or renderer. The fill,
 * the ring and the text colour come from the `--glass-color-field-*` tokens by platform (custom states `platform-ios` and
 * `platform-macos`). Sizes, padding and the radius are tokens too. Positions are logical, so right-to-left needs no rule.
 *
 * Private properties a sibling may set on `:host` to change the box (they are read by `.field`):
 * - `--_field-height`: the height. A text view sets `auto` and uses `min-block-size`.
 * - `--_field-radius`: the corner radius. A text view uses a smaller radius than the iOS capsule.
 *
 * Reduced transparency changes nothing here (the fill is already opaque to the system setting). Increase Contrast draws a
 * strong ring and uses the emphasized weight of the body text style (S03-k).
 */
export const textInputStyles = css`
  :host {
    --_fill: var(--glass-color-field-fill-ios);
    --_ring: transparent;
    --_text: var(--glass-color-label);
    display: block;
    box-sizing: border-box;
    min-inline-size: var(--glass-size-text-field-min-width);
    color: var(--_text);
    font-family: var(--glass-font-sans);
    -webkit-tap-highlight-color: transparent;
  }
  :host(:state(platform-macos)) {
    --_fill: var(--glass-color-field-fill-macos);
    --_ring: var(--glass-color-field-ring-macos);
    --_text: var(--glass-color-field-text-macos);
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }

  /* The visible box. The input inside is transparent, so the fill, the ring and the focus ring live here. */
  .field {
    display: flex;
    align-items: center;
    gap: var(--glass-space-text-field-gap);
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: var(--_field-height, var(--glass-size-text-field-height));
    padding-inline: var(--glass-space-text-field-inline);
    border-radius: var(--_field-radius, var(--glass-radius-field));
    background: var(--_fill);
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--_ring);
    cursor: text;
  }
  /* A slot with nothing in it takes no space, so the gap does not show. */
  .leading,
  .trailing {
    display: contents;
  }

  /* The native control: bare, so the box above is the look. */
  .control {
    appearance: none;
    flex: 1 1 auto;
    inline-size: 100%;
    min-inline-size: 0;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    outline: none;
    background: transparent;
    color: inherit;
    caret-color: var(--glass-color-accent);
    font: inherit;
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-field-weight);
    letter-spacing: var(--glass-font-body-tracking);
    text-overflow: ellipsis;
  }
  /* A one-line input gives no width of its own (its default width is 20 characters, and differs by type): the field is as wide
     as its host, at least the minimum width, whatever accessory shows. The accessory takes space inside the field. */
  input.control {
    flex: 1 1 0;
    inline-size: 0;
  }
  .control::placeholder {
    color: var(--glass-color-label-tertiary);
    opacity: 1;
  }
  :host(:state(disabled)) .field,
  :host(:state(disabled)) .control {
    cursor: default;
  }
  /* Autofill keeps the shape: the browser's tint stays out and the text keeps its colour. The delay keeps the tint at
     bay (Chromium paints it with an important rule an author rule cannot beat). */
  .control:-webkit-autofill,
  .control:autofill {
    -webkit-text-fill-color: var(--_text);
    transition: background-color calc(var(--glass-motion-fade-duration) * 1000000) ease-in-out 0s;
  }
  /* Number and password controls draw their own widgets: hide the native ones. */
  /* One rule each: an engine that does not know a pseudo-element drops the whole rule, so they are not one selector list. */
  .control::-webkit-search-cancel-button {
    display: none;
  }
  .control::-ms-reveal {
    display: none;
  }
  .control::-ms-clear {
    display: none;
  }

  /* Focus: the browser's ring on the box by default; the Apple ring (3.5 outside plus 1 inside, the accent at 50%) when the
     setting is on. Same look as focusRingStyles, put on the box and not on the bare input. */
  /* The ring sits on the host (it has the same box as the field), so a focus check that looks at the focused control and its
     hosts finds it. The inner 1px of the Apple ring is drawn on the field, because the field fill would hide it on the host. */
  :host(:state(focused)) {
    border-radius: var(--_field-radius, var(--glass-radius-field));
    outline: auto;
  }
  :host(:state(focus-ring-apple):state(focused)) {
    outline: none;
    box-shadow: 0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  :host(:state(focus-ring-apple):state(focused)) .field {
    box-shadow: inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* Increase Contrast: a strong ring in the label colour, and the emphasized weight of the body style (S03-k). */
  :host(:state(more-contrast)) .field {
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--glass-color-label);
  }
  /* Invalid after the user touched the field (like :user-invalid): a red ring. It comes after the contrast ring, so it wins. */
  :host(:state(invalid)) .field {
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--glass-color-red);
  }
  :host(:state(more-contrast)) .control {
    font-weight: var(--glass-font-body-weight-emphasized);
  }
  :host(:state(more-contrast)) .control::placeholder {
    color: var(--glass-color-label-secondary);
  }

  /* The clear and reveal buttons (a subclass renders them with class "accessory"): bare, glyph sized, on the inline-end. */
  .accessory {
    appearance: none;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    inline-size: var(--glass-size-text-field-glyph);
    block-size: var(--glass-size-text-field-glyph);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: transparent;
    color: var(--glass-color-label-secondary);
    cursor: pointer;
    opacity: 1;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    -webkit-tap-highlight-color: transparent;
  }
  .accessory[hidden] {
    display: none;
  }
  .accessory glass-tabler-icon {
    --glass-icon-size: var(--glass-size-text-field-glyph);
  }
  /* Touch: the button grows its hit area without growing its box. */
  @media (pointer: coarse) {
    .accessory {
      inline-size: var(--glass-size-hit-target);
      block-size: var(--glass-size-hit-target);
      margin-inline: calc((var(--glass-size-text-field-glyph) - var(--glass-size-hit-target)) / 2);
    }
  }
  .accessory:focus-visible {
    outline: auto;
  }
  /* A disabled accessory (the combo box chevron of a read-only field): dimmed, no pointer. A disabled host is dimmed as a whole. */
  .accessory:disabled {
    cursor: default;
  }
  :host(:not(:state(disabled))) .accessory:disabled {
    opacity: var(--glass-opacity-disabled);
  }
  :host(:state(focus-ring-apple)) .accessory:focus-visible {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  /* Appearing: a fade. Reduce Motion: no transition. */
  @starting-style {
    .accessory {
      opacity: 0;
    }
  }
  :host(:state(motion-none)) .accessory,
  :host(:state(motion-reduced)) .accessory {
    transition: none;
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .field {
      forced-color-adjust: none;
      background: Field;
      color: FieldText;
      box-shadow: none;
      border: var(--glass-width-field-ring) solid ButtonBorder;
    }
    :host(:state(focused)) .field {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
    .control::placeholder {
      color: GrayText;
    }
    .accessory {
      color: ButtonText;
    }
    .accessory:disabled {
      color: GrayText;
    }
    :host(:state(disabled)) .field {
      border-color: GrayText;
      color: GrayText;
    }
    /* Invalid: the red ring has no system colour, so the border turns dashed (colour alone must not carry it). */
    :host(:state(invalid)) .field {
      box-shadow: none;
      border-style: dashed;
      border-color: LinkText;
    }
  }
`;
