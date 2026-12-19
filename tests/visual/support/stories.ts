import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

interface IndexEntry {
  id: string;
  type: string;
  /** Story tags. `focusable` declares that the story has at least one Tab stop. */
  tags?: string[];
}

const index = JSON.parse(readFileSync('storybook-static/index.json', 'utf8')) as {
  entries: Record<string, IndexEntry>;
};

/** Every story in the built Storybook (docs entries are left out). */
export const stories = Object.values(index.entries).filter((entry) => entry.type === 'story');

export const PLATFORMS = ['ios', 'macos'] as const;
export const SCHEMES = ['light', 'dark'] as const;

/**
 * The story iframe URL with the given toolbar globals, for example `{ platform: 'ios' }`.
 *
 * `a11y.manual:!true` stops the a11y addon from running axe by itself after each story render. Its run
 * overlaps the test's own axe run (`axeViolations`) and axe throws "Axe is already running". The tests
 * still run axe themselves, and the addon is unchanged for people using Storybook.
 */
export function storyUrl(id: string, globals: Record<string, string> = {}): string {
  const pairs = [...Object.entries(globals).map(([name, value]) => `${name}:${value}`), 'a11y.manual:!true'];
  return `/iframe.html?id=${id}&viewMode=story&globals=${pairs.join(';')}`;
}

/**
 * Opens a story, waits for the network to settle and for the story to render.
 * A story that holds a state after render (a focus, a press) marks its root `data-holding` until done.
 */
export async function openStory(page: Page, id: string, globals: Record<string, string> = {}): Promise<void> {
  await page.goto(storyUrl(id, globals));
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => {
    const root = document.querySelector('#storybook-root');
    return !!root && root.childNodes.length > 0;
  });
  await page.waitForFunction(() => !document.querySelector('#storybook-root [data-holding]'));
}
