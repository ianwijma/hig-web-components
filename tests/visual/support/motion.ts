import type { Page } from '@playwright/test';

type Mode = 'now' | 'watch' | 'peek' | 'report';

/**
 * One in-page function for all three modes, because `page.evaluate` cannot share helpers.
 * - `now`: running or pending moving animations at this moment.
 * - `watch`: start sampling on every animation frame and remember everything seen.
 * - `peek`: like `report`, but the watch keeps running.
 * - `report`: everything remembered since `watch`, plus what runs now, and stops the watch.
 */
function run(mode: Mode): string[] {
  const state = ((window as unknown as { __moving?: { found: Set<string>; frame: number } }).__moving ??= {
    found: new Set<string>(),
    frame: 0,
  });
  // `--glass-motion-x|y|scale` are the movement channels of the motion controller (read by `translate` and `scale`).
  const moving = /^(transform|translate|rotate|scale|offset(-.*)?|inset(-.*)?|top|right|bottom|left|--glass-motion-(x|y|scale))$/;
  const toKebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

  const sample = (): Set<string> => {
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
    return found;
  };

  if (mode === 'now') return [...sample()].sort();

  if (mode === 'watch') {
    state.found.clear();
    cancelAnimationFrame(state.frame);
    const tick = () => {
      for (const entry of sample()) state.found.add(entry);
      state.frame = requestAnimationFrame(tick);
    };
    tick();
    return [];
  }

  if (mode === 'report') cancelAnimationFrame(state.frame);
  for (const entry of sample()) state.found.add(entry);
  return [...state.found].sort();
}

/** Resolves after the next animation frame, so the watcher has sampled what the last action started. */
export async function nextFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
}

/**
 * Waits until no animation or transition that ends runs, also in shadow roots. A fade that is half way (a tooltip that opens or closes
 * after the focus moved) blends its colours with the page, and axe would measure the contrast of that blend.
 */
export async function animationsSettled(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    // An animation that never ends (a spinner, an indeterminate bar) is not something to wait for: it is not a fade half way.
    const endless = (animation: Animation) => animation.effect?.getComputedTiming().endTime === Infinity;
    const running = (animation: Animation) => !endless(animation) && (animation.pending || animation.playState === 'running');
    const scan = (root: Document | ShadowRoot): boolean => {
      if (root.getAnimations().some(running)) return false;
      return [...root.querySelectorAll('*')].every((element) => !element.shadowRoot || scan(element.shadowRoot));
    };
    return scan(document);
  });
}

/** Everything the watcher has seen so far, without stopping it. Poll it to wait for a movement to show up. */
export async function peekWatchedMovingAnimations(page: Page): Promise<string[]> {
  return page.evaluate<string[], Mode>(run, 'peek');
}

/**
 * Running or pending animations and transitions that move something: transform, translate, rotate,
 * scale, offset-*, inset*, top, right, bottom, left or a motion controller movement channel
 * (`--glass-motion-x`, `-y`, `-scale`). Looks inside shadow roots. Fades are allowed
 * (Q12). Each entry reads `<element>: <property>`.
 */
export async function movingAnimations(page: Page): Promise<string[]> {
  return page.evaluate<string[], Mode>(run, 'now');
}

/** Starts sampling on every animation frame, so a movement that ends before the check is still caught. */
export async function watchMovingAnimations(page: Page): Promise<void> {
  await page.evaluate<string[], Mode>(run, 'watch');
}

/** Stops the watch and returns every moving animation seen since `watchMovingAnimations`, plus the current ones. */
export async function watchedMovingAnimations(page: Page): Promise<string[]> {
  return page.evaluate<string[], Mode>(run, 'report');
}
