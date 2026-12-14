// Resolves locale and direction of elements in real Chromium, through the config system.
// Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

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
  browser = await chromium.launch();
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

/** Defines the elements and renders the markup into the body. */
async function mount(markup: string, htmlAttributes: Record<string, string> = {}) {
  await page.evaluate(
    ([m, attributes]) => {
      window.glassLocaleTest.defineAll();
      for (const [name, value] of Object.entries(attributes!)) document.documentElement.setAttribute(name, value);
      document.body.innerHTML = m!;
    },
    [markup, htmlAttributes] as const,
  );
}

test('an invalid dir counts as not set, so lang decides', async () => {
  await mount('<p id="p" lang="ar"></p><p id="upper" dir="RTL" lang="en"></p>', { dir: 'bogus' });
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    return { bogus: t.resolveDirection(document.getElementById('p')!), upper: t.resolveDirection(document.getElementById('upper')!) };
  });
  expect(result).toEqual({ bogus: 'rtl', upper: 'rtl' });
});

test('lang="ar" without dir gives rtl here while CSS :dir() says ltr (intended, documented)', async () => {
  await mount('<p id="p"></p>', { lang: 'ar' });
  const result = await page.evaluate(() => {
    const el = document.getElementById('p')!;
    return { resolved: window.glassLocaleTest.resolveDirection(el), css: el.matches(':dir(rtl)') ? 'rtl' : 'ltr' };
  });
  expect(result).toEqual({ resolved: 'rtl', css: 'ltr' });
});

test('direction from lang when no dir is set', async () => {
  await mount('<p id="ar" lang="ar-EG"></p><p id="nl" lang="nl-NL"></p><p id="he"><span lang="he" id="deep"><b id="child"></b></span></p>');
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    const dir = (id: string) => t.resolveDirection(document.getElementById(id)!);
    return { ar: dir('ar'), nl: dir('nl'), child: dir('child'), deep: dir('deep') };
  });
  expect(result).toEqual({ ar: 'rtl', nl: 'ltr', child: 'rtl', deep: 'rtl' });
});

test('direction from dir wins over lang, also from an ancestor, a config area and the global config', async () => {
  await mount(
    '<p id="own" lang="ar" dir="ltr"></p><div dir="rtl"><p id="inherited" lang="en"></p></div>' +
      '<glass-config dir="rtl"><p id="area" lang="en"></p></glass-config><p id="plain" lang="ar"></p>',
  );
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    const dir = (id: string) => t.resolveDirection(document.getElementById(id)!);
    const out: Record<string, string> = { own: dir('own'), inherited: dir('inherited'), area: dir('area'), plainByLang: dir('plain') };
    t.configure({ dir: 'ltr' });
    out.plainByGlobal = dir('plain');
    return out;
  });
  expect(result).toEqual({ own: 'ltr', inherited: 'rtl', area: 'rtl', plainByLang: 'rtl', plainByGlobal: 'ltr' });
});

test('dir="auto" follows the content', async () => {
  await mount('<p id="auto" dir="auto" lang="en">مرحبا</p>');
  const result = await page.evaluate(() => window.glassLocaleTest.resolveDirection(document.getElementById('auto')!));
  expect(result).toBe('rtl');
});

test('an own dir="auto" beats an area and the global dir', async () => {
  await mount('<glass-config dir="ltr"><p id="auto" dir="auto">مرحبا</p><p id="latin" dir="auto">Hello</p></glass-config>');
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    const dir = (id: string) => t.resolveDirection(document.getElementById(id)!);
    const out: Record<string, string> = { area: dir('auto'), latin: dir('latin') };
    t.configure({ dir: 'ltr' });
    document.querySelector('glass-config')!.setAttribute('dir', 'rtl');
    out.global = dir('latin');
    return out;
  });
  expect(result).toEqual({ area: 'rtl', latin: 'ltr', global: 'ltr' });
});

test('an invalid lang is not set at its level: it falls through the order', async () => {
  await mount(
    '<glass-config lang="de-DE"><p id="area" lang="not a tag!"></p></glass-config><p id="doc" lang="!!"></p>',
    { lang: 'nl-NL' },
  );
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    const loc = (id: string) => t.resolveLocale(document.getElementById(id)!);
    const out: Record<string, string> = { area: loc('area'), doc: loc('doc') };
    t.configure({ locale: 'es-ES' });
    out.global = loc('doc');
    return out;
  });
  expect(result).toEqual({ area: 'de-DE', doc: 'nl-NL', global: 'es-ES' });
});

test('locale: component, area, global, then lang of the page (across a shadow root)', async () => {
  await mount(
    '<glass-config lang="de-DE"><p id="area"></p><p id="own" lang="fr-FR"></p></glass-config>' +
      '<div lang="ja-JP"><glass-locale-host id="host"></glass-locale-host></div><p id="doc"></p>',
    { lang: 'nl-NL' },
  );
  const result = await page.evaluate(() => {
    const t = window.glassLocaleTest;
    const loc = (id: string) => t.resolveLocale(document.getElementById(id)!);
    const inner = document.getElementById('host')!.shadowRoot!.getElementById('inner')!;
    const out: Record<string, string> = {
      area: loc('area'),
      own: loc('own'),
      shadow: t.resolveLocale(inner),
      doc: loc('doc'),
    };
    t.configure({ locale: 'es-ES' });
    out.global = loc('doc');
    out.areaBeatsGlobal = loc('area');
    return out;
  });
  expect(result).toEqual({
    area: 'de-DE',
    own: 'fr-FR',
    shadow: 'ja-JP',
    doc: 'nl-NL',
    global: 'es-ES',
    areaBeatsGlobal: 'de-DE',
  });
});

test('locale falls back to the browser language and is always valid', async () => {
  await mount('<p id="p" lang="not a tag!"></p>');
  const result = await page.evaluate(() => ({
    value: window.glassLocaleTest.resolveLocale(document.getElementById('p')!),
    navigator: navigator.language,
  }));
  expect(result.value).toBe(result.navigator);
});
