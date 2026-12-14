// Makes the three evidence files in ./evidence with Playwright. Needs the dev server: `npm run dev` (port 5190).
// Playwright comes from the repo's dev dependency: run `bun install` in the repo root, or point PW_PATH at a
// @playwright/test install (default: the repo root node_modules).
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH ?? join(here, '../../node_modules/@playwright/test'));
const out = join(here, 'evidence');
const URL = process.env.SPIKE_URL ?? 'http://localhost:5190/';
mkdirSync(out, { recursive: true });

const panels = [
  ['spike-d3', 'D3 hybrid'],
  ['spike-tanstack', 'TanStack Charts'],
  ['spike-chartjs', 'Chart.js'],
  ['spike-echarts', 'Apache ECharts'],
];
const browser = await chromium.launch();
const viewport = { width: 1300, height: 1060 };

/** Opens an HTML page made of images and screenshots it. */
async function compose(path, html, size) {
  const page = await browser.newPage({ viewport: size });
  await page.setContent(html);
  await page.waitForLoadState('load');
  await page.screenshot({ path, fullPage: true });
  await page.close();
}
const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;

// 1. light and dark side by side
{
  const shots = [];
  for (const dark of ['0', '1']) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${URL}?dark=${dark}`);
    await page.waitForTimeout(2500);
    shots.push(await page.screenshot());
    await page.close();
  }
  await compose(
    join(out, 'light-dark.png'),
    `<body style="margin:0;display:flex;gap:0;background:#888"><div style="position:relative"><img src="${img(shots[0])}"><b style="position:absolute;right:12px;top:8px;font:700 13px system-ui;color:#555">LIGHT</b></div><div style="position:relative"><img src="${img(shots[1])}"><b style="position:absolute;right:12px;top:8px;font:700 13px system-ui;color:#aaa">DARK</b></div></body>`,
    { width: viewport.width * 2, height: viewport.height },
  );
}

// 2. enter frames of the bar chart, with a controlled clock so every frame is at an exact time
{
  const page = await browser.newPage({ viewport });
  await page.clock.install();
  await page.goto(URL);
  await page.clock.runFor(1500);
  // Freeze the clock: from here on it only moves when we call runFor (screenshots take real time).
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  // Click from inside the page so the fake clock does not move, and label frames with the clock itself.
  const t0 = await page.evaluate(() => {
    document.getElementById('replay').click();
    return performance.now();
  });
  const wanted = [40, 120, 220, 350, 550];
  const times = [];
  const rows = panels.map(() => []);
  let at = 0;
  for (const t of wanted) {
    await page.clock.runFor(t - at);
    at = t;
    times.push(Math.round((await page.evaluate(() => performance.now())) - t0));
    for (const [i, [tag]] of panels.entries()) {
      rows[i].push(await page.locator(`${tag} #bars`).screenshot());
    }
  }
  await page.close();
  const cell = (b) => `<img src="${img(b)}" style="display:block;border-radius:8px">`;
  const head = times.map((t) => `<div style="font:600 13px system-ui;text-align:center">${t} ms</div>`).join('');
  const body = rows
    .map((r, i) => `<div style="font:700 14px system-ui;align-self:center">${panels[i][1]}</div>${r.map(cell).join('')}`)
    .join('');
  await compose(
    join(out, 'enter-frames.png'),
    `<body style="margin:0;padding:12px;background:#f2f2f7"><div style="display:grid;grid-template-columns:130px repeat(${times.length},auto);gap:8px;align-items:center"><div></div>${head}${body}</div></body>`,
    { width: 1800, height: 700 },
  );
}

// 3. screen recording of the whole grid
{
  const tmp = join(out, '.video');
  rmSync(tmp, { recursive: true, force: true });
  const context = await browser.newContext({ viewport, recordVideo: { dir: tmp, size: viewport } });
  const page = await context.newPage();
  await page.goto(URL);
  await page.waitForTimeout(1500);
  await page.getByText('Replay enter').click();
  await page.waitForTimeout(1400);
  for (let i = 0; i < 2; i++) {
    await page.getByText('Randomise data').click();
    await page.waitForTimeout(1300);
  }
  await page.locator('#accent').evaluate((el) => {
    el.value = '#af52de';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(1200);
  await page.locator('#dark').click();
  await page.waitForTimeout(1300);
  await page.locator('#reduce').click();
  await page.waitForTimeout(500);
  await page.getByText('Replay enter').click();
  await page.waitForTimeout(1400);
  await page.getByText('Randomise data').click();
  await page.waitForTimeout(1200);
  await context.close();
  const file = readdirSync(tmp).find((f) => f.endsWith('.webm'));
  renameSync(join(tmp, file), join(out, 'motion.webm'));
  rmSync(tmp, { recursive: true, force: true });
}

await browser.close();
