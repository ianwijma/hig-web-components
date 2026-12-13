type Constructor<T = object> = new (...args: any[]) => T;

export const FocusMixin = <T extends Constructor<HTMLElement>>(Base: T) =>
  class extends Base {
    focusInner(): void {}
  };

export const HoverMixin = <T extends Constructor<HTMLElement>>(Base: T) =>
  class extends Base {
    hoverInner(): void {}
  };
