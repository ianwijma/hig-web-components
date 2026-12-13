declare const stream: AsyncIterable<number>;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}

globalThis.glassFlag = true;
window.glass.config ||= {};
self['x'] = 1;
document.title = 'x';
for await (const _chunk of stream) {
  // Reported once for the `for await`.
}

// Fine: a local object, and an assignment inside a function.
const local: Record<string, number> = {};
local.value = 1;
export function later(): void {
  window.glassLater = true;
}
