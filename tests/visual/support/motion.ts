import type { Page } from '@playwright/test';

/**
 * Running or pending animations and transitions that move something: transform, translate, rotate,
 * scale, offset-*, inset*, top, right, bottom or left. Looks inside shadow roots. Fades are allowed
 * (Q12). Each entry reads `<element>: <property>`.
 */
export async function movingAnimations(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const moving = /^(transform|translate|rotate|scale|offset(-.*)?|inset(-.*)?|top|right|bottom|left)$/;
    const toKebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const seen = new Set<Animation>();
    const found = new Set<string>();

    const visit = (scope: Document | ShadowRoot | Element) => {
      for (const animation of scope.getAnimations({ subtree: true })) {
        if (seen.has(animation) || (animation.playState !== 'running' && !animation.pending)) continue;
        seen.add(animation);
        const effect = animation.effect as KeyframeEffect | null;
        const target = effect?.target;
        const properties = new Set<string>();
        if (animation instanceof CSSTransition) properties.add(animation.transitionProperty);
        for (const frame of effect?.getKeyframes() ?? []) {
          for (const name of Object.keys(frame)) {
            if (!['offset', 'easing', 'composite', 'computedOffset'].includes(name)) properties.add(toKebab(name));
          }
        }
        for (const property of properties) {
          if (moving.test(property)) found.add(`${target?.localName ?? 'unknown'}: ${property}`);
        }
      }
    };

    visit(document);
    // Animations inside shadow roots are not reported by the document, so visit each root too.
    const walk = (scope: Document | ShadowRoot) => {
      for (const element of scope.querySelectorAll('*')) {
        if (element.shadowRoot) {
          visit(element.shadowRoot);
          walk(element.shadowRoot);
        }
      }
    };
    walk(document);
    return [...found].sort();
  });
}
