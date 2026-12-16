// G1: FormOwnerMixin (no value) and the `readNativeControl` hook of FormAssociatedMixin.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type Owner = InstanceType<typeof window.GlassTestOwner>;
type Check = InstanceType<typeof window.GlassTestCheck>;

let browser: Browser;
let page: Page;
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  const engine = { chromium, webkit, firefox }[(process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox'];
  browser = await engine.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

test('a form owner contributes nothing to the form data, but knows its form, name and labels', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestOwner();
    document.body.innerHTML = `<form><label for="o">Go</label><glass-test-owner id="o" name="btn" value="v"></glass-test-owner><input name="plain" value="p" /></form>`;
    const el = document.querySelector<Owner>('glass-test-owner')!;
    await el.updateComplete;
    const form = document.querySelector('form')!;
    return {
      entries: [...new FormData(form).entries()],
      form: el.form === form,
      name: el.name,
      labels: el.labels.length,
      formAssociated: (el.constructor as unknown as { formAssociated: boolean }).formAssociated,
      hasValue: 'value' in el && (el as unknown as { value?: unknown }).value !== undefined,
    };
  });
  expect(result).toEqual({
    entries: [['plain', 'p']],
    form: true,
    name: 'btn',
    labels: 1,
    formAssociated: true,
    hasValue: false,
  });
});

test('a form owner follows a disabled fieldset: custom state and callback', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestOwner();
    document.body.innerHTML = `<form><fieldset><glass-test-owner></glass-test-owner></fieldset></form>`;
    const el = document.querySelector<Owner>('glass-test-owner')!;
    const fieldset = document.querySelector('fieldset')!;
    await el.updateComplete;
    const before = el.matches(':state(disabled)');
    fieldset.disabled = true;
    await el.updateComplete;
    const fieldsetOn = el.matches(':state(disabled)');
    fieldset.disabled = false;
    await el.updateComplete;
    const fieldsetOff = el.matches(':state(disabled)');
    el.disabled = true;
    await el.updateComplete;
    const own = el.matches(':state(disabled)');
    return { before, fieldsetOn, fieldsetOff, own, attr: el.hasAttribute('disabled') };
  });
  expect(result).toEqual({ before: false, fieldsetOn: true, fieldsetOff: false, own: true, attr: true });
});

test('a value control reads more than value from the native control in the hook, before the form value is sent', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestCheck();
    document.body.innerHTML = `<form><glass-test-check name="c"></glass-test-check></form>`;
    const el = document.querySelector<Check>('glass-test-check')!;
    await el.updateComplete;
    const form = document.querySelector('form')!;
    const before = [...new FormData(form).entries()];
    // A listener outside the host sees the form data already updated when `input` arrives.
    let atInput: [string, FormDataEntryValue][] = [];
    el.addEventListener('input', () => {
      atInput = [...new FormData(form).entries()];
    });
    const input = el.shadowRoot!.querySelector('input')!;
    input.click();
    return { before, atInput, after: [...new FormData(form).entries()], checked: el.checked, hookCalls: el.hookCalls };
  });
  expect(result.before).toEqual([]);
  expect(result.atInput).toEqual([['c', 'on']]);
  expect(result.after).toEqual([['c', 'on']]);
  expect(result.checked).toBe(true);
  expect(result.hookCalls).toBeGreaterThanOrEqual(1);
});
