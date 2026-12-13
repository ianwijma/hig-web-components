export class GlassPressEvent extends CustomEvent<void> {
  constructor() {
    super('glass-press', { bubbles: true });
  }
}
