// glass-activity-view (S21, C4-18): Web Share first, every fallback to the library's sheet, the share setting, the built-in activities, app actions, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium. Web Share is always a stub: a real one opens a system window.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import type { GlassActivityView } from '../../packages/core/src/index';
import { DESKTOP, engineName, TABLET, useDialogs } from './anchored-dialog-harness';

const h = useDialogs();

function markup(attributes = '', content = '<button value="pin">Pin trip</button>'): string {
  return `<button id="opener" type="button" commandfor="d" command="--show" style="margin: 100px 0 0 200px">Share</button>
    <glass-activity-view id="d" heading="Lake trip" url="https://example.com/lake" ${attributes}>${content}</glass-activity-view>`;
}

/** Replaces `navigator.share`: `missing`, or a stub that resolves or rejects with an error of this name. `__shared` lists the calls. */
async function webShare(outcome: 'missing' | 'ok' | 'pending' | string, can = true): Promise<void> {
  await h.page.evaluate(
    ([result, allowed]) => {
      const shared: unknown[] = [];
      Object.assign(window, { __shared: shared });
      const define = (name: string, value: unknown): void => void Object.defineProperty(navigator, name, { configurable: true, value });
      define('canShare', result === 'missing' ? undefined : () => allowed);
      define(
        'share',
        result === 'missing'
          ? undefined
          : (data: ShareData) => {
              shared.push({ ...data, files: data.files?.map((file) => file.name), active: navigator.userActivation?.isActive });
              if (result === 'ok') return Promise.resolve();
              if (result === 'pending') return new Promise<void>((resolve) => Object.assign(window, { __finish: resolve }));
              return Promise.reject(new DOMException('no', result as string));
            },
      );
    },
    [outcome, can] as const,
  );
}

const shared = (): Promise<Array<Record<string, unknown>>> => h.page.evaluate(() => (window as unknown as { __shared: Array<Record<string, unknown>> }).__shared);
const call = <T>(fn: (el: GlassActivityView) => T): Promise<Awaited<T>> =>
  h.page.evaluate(`(${fn.toString()})(document.getElementById('d'))`) as Promise<Awaited<T>>;
const dialogOpen = (): Promise<boolean> => call((el) => el.shadowRoot!.querySelector('dialog')!.open);
const share = async (): Promise<void> => {
  await h.page.click('#opener');
  await h.rest();
};
/** Clicks a built-in activity of the library's sheet. */
const choose = (id: string): Promise<void> =>
  h.page.evaluate((value) => (document.getElementById('d')!.shadowRoot!.querySelector(`glass-collection-item[value="${value}"]`) as HTMLElement).click(), id);

/** Catches the addresses the sheet follows instead of following them. */
const catchLinks = (): Promise<void> =>
  call((el) => {
    const links: string[] = [];
    Object.assign(window, { __links: links });
    el.shadowRoot!.addEventListener(
      'click',
      (event) => {
        const link = event.target as HTMLAnchorElement;
        if (link.localName !== 'a') return;
        event.preventDefault();
        links.push(link.download || link.href);
      },
      true,
    );
  });
const links = (): Promise<string[]> => h.page.evaluate(() => (window as unknown as { __links: string[] }).__links);

// Web Share first

test('Web Share first: a commandfor click calls navigator.share with the content, no sheet of our own', async () => {
  await webShare('ok');
  await h.mount(markup('text="Come along"'));
  await h.page.click('#opener');
  await h.page.waitForFunction(() => (window as unknown as { __log: string[] }).__log.length > 0);
  expect(await shared()).toEqual([{ title: 'Lake trip', text: 'Come along', url: 'https://example.com/lake', files: undefined, active: true }]);
  // One native close with the result, and nothing of a dialog.
  expect(await h.log()).toEqual(['close:web-share']);
  expect(await call((el) => [el.open, el.returnValue])).toEqual([false, 'web-share']);
  expect(await dialogOpen()).toBe(false);
});

test('open is true while the system sheet is open, and a second show() waits for the same share', async () => {
  await webShare('pending');
  await h.mount(markup());
  await call((el) => {
    void el.show();
    void el.show();
  });
  expect(await call((el) => el.open)).toBe(true);
  expect((await shared()).length).toBe(1);
  await h.page.evaluate(() => (window as unknown as { __finish(): void }).__finish());
  await h.page.waitForFunction(() => !(document.getElementById('d') as GlassActivityView).open);
  expect(await h.log()).toEqual(['close:web-share']);
});

test('open = true shares too', async () => {
  await webShare('ok');
  await h.mount(markup());
  await call((el) => {
    el.open = true;
  });
  await h.page.waitForFunction(() => (window as unknown as { __log: string[] }).__log.length > 0);
  expect((await shared()).length).toBe(1);
  expect(await call((el) => el.open)).toBe(false);
});

test('a share the user cancels closes with an empty value and opens no second sheet', async () => {
  await webShare('AbortError');
  await h.mount(markup());
  expect(await call((el) => el.show())).toBe(true);
  expect(await h.log()).toEqual(['close:']);
  expect(await dialogOpen()).toBe(false);
});

test('files are shared, and only what is set is in the data', async () => {
  await webShare('ok');
  await h.mount('<button id="opener">x</button><glass-activity-view id="d"></glass-activity-view>');
  await call((el) => {
    el.files = [new File(['a'], 'a.txt')];
    return el.show();
  });
  const [data] = await shared();
  expect(data!.files).toEqual(['a.txt']);
  expect('title' in data! || 'url' in data! || 'text' in data!).toBe(false);
});

// Fallbacks

test('without Web Share the library sheet opens', async () => {
  await webShare('missing');
  await h.mount(markup());
  await share();
  expect(await h.state('placement-bottom')).toBe(true);
  expect(await call((el) => el.open)).toBe(true);
  expect(await call((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
});

test('content the browser cannot share, and a refused call, open the library sheet', async () => {
  await webShare('ok', false);
  await h.mount(markup());
  await share();
  expect((await shared()).length).toBe(0);
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('');
  await webShare('NotAllowedError');
  await share();
  expect((await shared()).length).toBe(1);
  expect(await call((el) => el.open)).toBe(true);
});

test('another share that is still open gives no second sheet', async () => {
  await webShare('InvalidStateError');
  await h.mount(markup());
  expect(await call((el) => el.show())).toBe(false);
  expect(await dialogOpen()).toBe(false);
  expect(await call((el) => el.open)).toBe(false);
});

test('the share setting: component, area and configure() pick the library sheet, the component wins', async () => {
  await webShare('ok');
  await h.mount(markup('share="apple"'));
  await share();
  expect((await shared()).length).toBe(0);
  await h.mount(`<glass-config share="apple">${markup()}</glass-config>`);
  await h.page.evaluate(() => window.glassDialogs.configure({ share: 'web-share' }));
  await share();
  expect((await shared()).length).toBe(0);
  await h.page.evaluate(() => window.glassDialogs.configure({ share: 'apple' }));
  await h.mount(markup());
  await share();
  expect((await shared()).length).toBe(0);
  await h.mount(markup('share="web-share"'));
  await call((el) => el.show());
  expect((await shared()).length).toBe(1);
});

// The library sheet

test('iOS in regular width is a popover at the source, macOS a menu without an arrow', async () => {
  await h.openPage(TABLET);
  await h.mount(markup('share="apple"'));
  await share();
  expect(await h.state('placement-anchored')).toBe(true);
  expect(await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: { side: string } }).tail.side)).toBe('top');
  await h.openPage(DESKTOP);
  await h.mount(markup('share="apple"'));
  await share();
  expect(await h.state('menu')).toBe(true);
  expect(await h.state('placement-anchored')).toBe(true);
  expect(await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: unknown }).tail)).toBe(null);
  expect(await call((el) => [...el.shadowRoot!.querySelectorAll('.row')].map((row) => row.textContent!.trim()))).toEqual(['Copy', 'Mail', 'Message']);
  expect(await h.active()).toBe('Copy');
});

test('copy puts the link on the clipboard and closes with "copy"', async () => {
  await h.page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => (Object.assign(window, { __copied: text }), Promise.resolve()) },
    });
  });
  await h.mount(markup('share="apple" text="Come along"'));
  await share();
  await choose('copy');
  expect(await h.closed()).toBe('copy');
  expect(await h.page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toBe('https://example.com/lake');
});

test('copy without a clipboard API uses a field inside the modal; when that fails too the sheet stays open', async () => {
  await h.page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    Object.assign(window, { __result: false, __texts: [] });
    document.execCommand = () => {
      const view = document.getElementById('d')!;
      (window as unknown as { __texts: string[] }).__texts.push((view.shadowRoot!.activeElement as HTMLTextAreaElement).value);
      return (window as unknown as { __result: boolean }).__result;
    };
  });
  await h.mount(markup('share="apple"'));
  await share();
  await choose('copy');
  await h.page.waitForTimeout(100);
  expect(await call((el) => el.open)).toBe(true);
  // The user sees and hears that it failed.
  expect(await call((el) => el.shadowRoot!.querySelector('[part="error"]')!.textContent)).toBe('Could not copy');
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('[data-glass-announcer="assertive"]')?.textContent === 'Could not copy');
  await h.page.evaluate(() => Object.assign(window, { __result: true }));
  await choose('copy');
  expect(await h.closed()).toBe('copy');
  await call((el) => el.updateComplete);
  expect(await call((el) => el.shadowRoot!.querySelector('[part="error"]'))).toBe(null);
  expect(await h.page.evaluate(() => (window as unknown as { __texts: string[] }).__texts)).toEqual(['https://example.com/lake', 'https://example.com/lake']);
});

test('mail and message follow a mailto: and an sms: address with the content', async () => {
  await h.mount(markup('share="apple" text="Come & see"'));
  await catchLinks();
  await share();
  await choose('mail');
  expect(await h.closed()).toBe('mail');
  await share();
  await choose('message');
  expect(await h.closed()).toBe('message');
  expect(await links()).toEqual([
    'mailto:?subject=Lake%20trip&body=Come%20%26%20see%0A%0Ahttps%3A%2F%2Fexample.com%2Flake',
    'sms:?&body=Come%20%26%20see%20https%3A%2F%2Fexample.com%2Flake',
  ]);
});

test('save is offered for files only, and saves each of them', async () => {
  await h.mount(markup('share="apple"'));
  expect(await call((el) => el.shadowRoot!.querySelectorAll('glass-collection-item').length)).toBe(3);
  await call((el) => {
    el.files = [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')];
    return el.updateComplete;
  });
  await catchLinks();
  await share();
  await choose('save');
  expect(await h.closed()).toBe('save');
  expect(await links()).toEqual(['a.txt', 'b.txt']);
});

test('exclude leaves activities out and the labels can be translated', async () => {
  await h.mount(markup('share="apple" exclude="mail message" copy-label="Kopieer" label="Deel" close-label="Sluit"'));
  await share();
  expect(await call((el) => [...el.shadowRoot!.querySelectorAll('glass-collection-item')].map((item) => item.textContent!.trim()))).toEqual(['Kopieer']);
  await h.page.getByRole('dialog', { name: 'Deel Lake trip' }).waitFor();
  await h.page.getByRole('button', { name: 'Sluit' }).waitFor();
});

test('an app action fires its click and closes with its value; preventDefault keeps the sheet open', async () => {
  await h.mount(markup('share="apple"', '<button value="pin">Pin trip</button><button value="stay">Stay</button>'));
  await share();
  await h.page.evaluate(() => document.querySelector('[value="stay"]')!.addEventListener('click', (event) => event.preventDefault()));
  await h.page.click('[value="stay"]');
  await h.page.waitForTimeout(100);
  expect(await call((el) => el.open)).toBe(true);
  await h.page.click('[value="pin"]');
  expect(await h.closed()).toBe('pin');
});

test('keyboard: focus starts on the first activity, arrows move, Enter chooses, focus returns', async () => {
  await h.mount(markup('share="apple"'));
  await catchLinks();
  await h.page.focus('#opener');
  await share();
  expect(await h.active()).toBe('copy');
  await h.page.keyboard.press('ArrowRight');
  expect(await h.active()).toBe('mail');
  await h.page.keyboard.press('Enter');
  expect(await h.closed()).toBe('mail');
  await h.page.waitForFunction(() => document.activeElement?.id === 'opener');
});

test('the close button, Esc and a tap outside ask through cancel', async () => {
  await h.mount(markup('share="apple"'));
  await share();
  await call((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await call((el) => (el.shadowRoot!.querySelector('[part="close"]') as HTMLElement).click());
  await h.page.waitForTimeout(150);
  expect(await call((el) => el.open)).toBe(true);
  await call((el) => (el.shadowRoot!.querySelector('[part="close"]') as HTMLElement).click());
  expect(await h.closed()).toBe('');
  await share();
  await h.page.mouse.click(3, 3);
  expect(await h.closed()).toBe('');
});

test('the button of a system share is not the source of a later open', async () => {
  await h.openPage(TABLET);
  await webShare('ok');
  await h.mount(`${markup()}<button id="other" style="position: fixed; top: 20px; left: 700px; width: 80px; height: 30px">x</button>`);
  await h.page.click('#opener');
  await h.page.waitForFunction(() => (window as unknown as { __log: string[] }).__log.length > 0);
  await call((el) => {
    el.source = document.getElementById('other');
    el.setAttribute('share', 'apple');
    return el.show();
  });
  await h.rest();
  const box = await h.box('dialog', true);
  expect(Math.round(box.left + box.width / 2)).toBe(740);
});

test('a full sheet stays inside the safe areas', async () => {
  await h.openPage({ viewport: { width: 390, height: 400 }, hasTouch: true });
  await h.page.evaluate(() => {
    document.documentElement.style.setProperty('--glass-env-safe-area-inset-top', '47px');
    document.documentElement.style.setProperty('--glass-env-safe-area-inset-bottom', '34px');
  });
  await h.mount(markup('share="apple"', Array.from({ length: 12 }, (_, i) => `<button>Action ${i}</button>`).join('')));
  await share();
  const box = await h.box('dialog', true);
  expect(Math.round(box.top)).toBe(47);
  expect(Math.round(box.bottom)).toBe(400 - 34);
});

test('the renderer switches live: the sheet stays open and keeps the focus', async () => {
  await h.mount(markup('share="apple"'));
  await share();
  for (const renderer of ['svg', 'webgl', 'css']) {
    await h.page.evaluate((value) => document.getElementById('d')!.setAttribute('renderer', value), renderer);
    await h.rest();
    // svg is Chromium only and WebGL needs a registered renderer and a backdrop: what is not available steps down to css.
    const active = await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string }).activeRenderer);
    expect(active).toBe(engineName === 'chromium' && renderer !== 'css' ? 'svg' : 'css');
    expect(await call((el) => el.open)).toBe(true);
    expect(await h.active()).toBe('copy');
  }
});

test('a copy that fails after its sheet closed says nothing, also not on the next open', async () => {
  await h.page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => new Promise((_resolve, reject) => Object.assign(window, { __refuse: () => reject(new Error('no')) })) },
    });
    document.execCommand = () => false;
  });
  await h.mount(markup('share="apple"'));
  const refuse = (): Promise<void> => h.page.evaluate(() => (window as unknown as { __refuse(): void }).__refuse());
  const error = (): Promise<boolean> => call(async (el) => (await el.updateComplete, el.shadowRoot!.querySelector('[part="error"]') !== null));
  // It fails while the sheet is closed.
  await share();
  await choose('copy');
  await call((el) => el.close('x'));
  await refuse();
  await share();
  expect(await error()).toBe(false);
  // It fails after the sheet was opened again.
  await choose('copy');
  await call((el) => el.close('x'));
  await share();
  await refuse();
  await h.page.waitForTimeout(50);
  expect(await error()).toBe(false);
  expect(await call((el) => el.open)).toBe(true);
});

test('forced colours: a popover without an arrow, with a line around it', async () => {
  // Only Chromium and Firefox emulate forced colours.
  if (engineName === 'webkit') return;
  await h.openPage({ ...TABLET, forcedColors: 'active' });
  await h.mount(markup('share="apple"'));
  await share();
  const look = await call((el) => ({
    tail: (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: unknown }).tail,
    border: getComputedStyle(el.shadowRoot!.querySelector('dialog')!).borderTopStyle,
  }));
  expect(look).toEqual({ tail: null, border: 'solid' });
});

test('Reduce Motion: the sheet and the menu fade in without movement', async () => {
  for (const presentation of ['sheet', 'menu']) {
    await h.mount(markup(`share="apple" motion="reduced" presentation="${presentation}"`));
    const [moves, fades] = await call(async (el) => {
      await el.show(document.getElementById('opener')!);
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const places = new Set<string>();
      const opacities = new Set<string>();
      for (let i = 0; i < 12; i++) {
        const style = getComputedStyle(dialog);
        places.add(`${style.translate}|${style.scale}`);
        opacities.add(style.opacity);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return [places.size, opacities.size];
    });
    expect(moves).toBe(1);
    expect(fades!).toBeGreaterThan(1);
  }
});

test('removed during a system share: no event, and it can share again', async () => {
  await webShare('pending');
  await h.mount(markup());
  await call((el) => void el.show());
  await h.page.evaluate(async () => {
    const view = document.getElementById('d')!;
    view.remove();
    (window as unknown as { __finish(): void }).__finish();
    await new Promise((resolve) => setTimeout(resolve, 20));
    document.body.append(view);
  });
  expect(await h.log()).toEqual([]);
  expect(await call((el) => el.open)).toBe(false);
  await call((el) => void el.show());
  expect((await shared()).length).toBe(2);
});

test('axe clean as a sheet and as a menu', async () => {
  for (const presentation of ['sheet', 'menu']) {
    await h.mount(markup(`share="apple" presentation="${presentation}"`));
    await share();
    const results = await new AxeBuilder({ page: h.page }).include('#d').disableRules(['color-contrast']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  }
});

test('nothing to share warns in development', async () => {
  await webShare('missing');
  await h.mount('<button id="opener">x</button><glass-activity-view id="d"></glass-activity-view>');
  await call((el) => el.show());
  expect(h.warnings.some((w) => /nothing to share/.test(w))).toBe(true);
});
