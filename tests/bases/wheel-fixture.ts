// Bundled and loaded in a real browser by the tests of the wheel pickers and the Date base (S27).
import {
  configure,
  define,
  GlassConfig,
  GlassCountdownPicker,
  GlassDateBase,
  GlassDateWheelPicker,
  GlassPicker,
  resetConfig,
  type GlassDateKind,
} from '../../packages/core/src/index';

/** A throwaway subclass gives the abstract Date base a tag. It keeps the defaults of the base: no value without a value, and no clamping. */
class GlassTestDate extends GlassDateBase {
  static tagName = 'glass-test-date';

  protected override get dateKind(): GlassDateKind {
    return (this.getAttribute('kind') as GlassDateKind | null) ?? 'date';
  }

  /** What a subclass can reach. */
  read(): { minutes: number | null; allowed: boolean; month: string; locale: string; step: number } {
    const minutes = this.dateValue;
    return {
      minutes,
      allowed: minutes !== null && this.isDateAllowed(minutes),
      month: minutes === null ? '' : this.formatDatePart(minutes, { month: 'long', year: 'numeric' }),
      locale: this.dateLocale,
      step: this.minuteStep,
    };
  }
}

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassPicker, GlassDateWheelPicker, GlassCountdownPicker, GlassTestDate, GlassConfig),
};

declare global {
  interface Window {
    glassWheels: typeof api;
  }
}

window.glassWheels = api;
