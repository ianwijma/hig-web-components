/* glass-bench: environment, "can it see the page" test, timed benchmark, ramp (stress) mode, headroom, demo, playground with recording, export.
   Reuses ../glass-switch (Glass core + css/svg/webgl renderers, Spring). Classic script, works from file://.

   EXPORT FILE (JSON, one object). Name: glass-bench_<device>_<browser>_<yyyymmdd-hhmm>.json
   {
     fmt: "glass-bench", ver: 3 (2 = no ramp/headroom, still read by analyze.py), when: ISO time, refreshMs: measured frame interval (ms),
     env: { ua, browser, version, os, dpr, viewport, screen, cores, memoryGB, touchPoints, maxTextureSize, gpu, gpuVendor,
            gpuClass: real|software|unknown|none, webgl1, webgl2, htmlInCanvas, backdropFilter, svgLens{}, refreshHz, battery, ...
            refresh: { hz, ms, nominalHz, p10ms, p90ms, frames, seconds, cap: null|"low-power-30"|"possible-60", note }   // median of rAF deltas over >= 1 s
            gpuTimer: { supported, reason? }   // EXT_disjoint_timer_query_webgl2
            keepAwake: { method: "wakeLock"|"video fallback"|"none", hiddenDuringRun: boolean, hiddenCount, error? } },
     settings: { hudOff, instrumentCost, longer, fast, reps: {matrix, ramp}, timingMs{warm,idle,scroll,anim}, scrollPxPerS },
     keys: short text describing the units (also in the file),
     visual: { <method>: { status: ok|fail|cannot|wait|disputed, how: "readPixels"|"human"|"api", reason?, metrics?, human?: yes|no|wrong, owner?: right|wrong|nothing (old name of human) } },
     headroom: { gpuTimer: {supported, reason?}, gpuApprox: { <method>: { mode: "finish", approx: true, n, mean, max, samples, fps } }, longFrames: { loaf: bool, longtask: bool } },
         gpuApprox = gl.finish()-bracketed time per WebGL draw (includes CPU submit), a separate calibration pass, only where no timer query exists.
     ramp: [ {   // one per renderer x dimension x repeat
         r: method key, dim: "count"|"area"|"blur", rep: 0.., unit, levels: [..whole ladder..], max: last sustainable level | null, maxIdx: index into levels (-1 = even the smallest failed),
         stop: "lost" | "top" (never broke, max = top level) | "time" (suite cap hit) | "cannot" | "aborted", why?: string,
         steps: [ { l: level, fps, p50, p95, p99, drop: % of frames > 1.5x refresh, frames, cpu: [glass loop ms/frame, bench callback ms/frame, glass loop max ms],
                    gpu?: {mean, max, n, mode}, loaf?, lt?, lost: boolean, why?, a?: [fps, p95, drop%] first attempt when the step was repeated, note?,
                    series?: raw frame times, kept only for the last passing and the first failing step } ] } ]
         Level meaning: count = number of surfaces (80% of a grid cell, max 140x84 px); area = share of the screen covered by 4 surfaces (0.04 = 4%);
         blur = blur radius px given to every renderer (WebGL clamps at 28 px, SVG halves it). Lost = p95 > 1.5x refresh or > 10% dropped frames, confirmed by one repeat.
     overhead: { <method>: { bare:{mean,p95,frames}, rec:{mean,p95,frames}, recHud:{mean,p95,frames}, dRec:{mean,p95}, dRecHud:{mean,p95} } },
         bare = one timestamp store per frame; rec = + typed-array recording and tags; recHud = + live HUD. mean/p95 = frame time in ms.
         dRec = rec - bare, dRecHud = recHud - bare (ms per frame, the cost of the instrumentation).
     events: [ { t: ms since page load, ev: string, ... } ]   // visibility, pointer, rec start/stop, renderer switch, fallback, context loss
     segments: [ {
         id, kind: "run" | "manual" | "demo", r: method key (css|svg|webgl-declared|webgl-live), n: glass count,
         s: "idle"|"scroll"|"anim" (kind run) | "manual" | "demo", ok: boolean, note?: string, t0: ms since page load,
         frames, fps (mean), p50, p95, p99, max (ms), over (frames > 1.5 x refresh),
         busy: [mean, p95] (script ms spent before the benchmark callback in a frame), loaf / lt: [count, total ms, max ms] (absent if unsupported),
         rep: repeat number of the fixed matrix (0 = first), cpu: [Glass loop ms/frame (renderer update, measure, draw), bench callback ms/frame, Glass loop max ms],
         gpu?: { mean, max, n, mode: "query" } GPU ms per WebGL draw from a timer query (WebGL cells only, where the browser has the extension),
         series: [frame time in ms, rounded to 0.1, one number per frame, warm-up excluded],
         tags: run-length list [[frameIndex, bits], ...] meaning "from frameIndex on the tag word is bits";
               bits: 1 pointer down, 2 scrolled since last frame, 4 a glass surface fell back, 8 WebGL context lost, 16 tab visibility changed, 32 auto motion on
     } ]
   }
   Frame time = difference between consecutive requestAnimationFrame timestamps.

   UPLOAD (SEND RESULTS, window.pa.data of the artifacts server; one upload = one run id <runId> = yyyymmddThhmmss + 4 random chars)
     bench:<runId>:meta   { fmt: "glass-bench-upload", ver: 1, runId, name (file name), device, browser, when, parts, bytes (UTF-8 bytes of the text),
                            chars, sum (hex checksum of the whole text), sumAlg ("sha256"|"fnv1a"), exportFmt, exportVer, reduced: boolean, note? }
     bench:<runId>:p000, p001, ...   one string each: the export text cut in pieces of <= 48 KB (JSON-encoded value). Joined in order = the export file.
     meta is written LAST: a meta key means the upload is complete. reduced = true: raw series/tags dropped and events cut (export > 150 KB); stats stay.
     Fetch later: pa data <slug> list --prefix bench:   then   pa data <slug> get bench:<runId>:meta --json   and the pNNN keys; join the strings.
     Limits: 64 KB per value, about 1 MB per page, 60 writes per minute (writes are spaced ~1.1 s). */
(function () {
  'use strict';
  const G = window.Glass, GW = window.GlassWebGL, Spring = window.Spring;
  const $ = s => document.querySelector(s);
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d = 1) => (v == null || isNaN(v) ? '-' : (+v).toFixed(d));
  const r2 = v => (v == null || isNaN(v) ? null : Math.round(v * 100) / 100);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const frames = (k = 1) => new Promise(res => {                       // k animation frames, but never hang in a hidden tab
    const t = setTimeout(res, 600 * k + 400); let i = 0;
    const f = () => { if (++i >= k) { clearTimeout(t); res(); } else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  if (!G || !Spring) { $('#status').textContent = 'The glass-switch scripts did not load (../glass-switch/).'; $('#status').className = 'bad'; return; }
  document.documentElement.dataset.theme = 'light';        // Glass.dark() reads this: keep labels readable

  /* ================================================================== kinds */
  const SCEN = ['idle', 'scroll', 'anim'];
  const SCEN_LABEL = { idle: 'Idle', scroll: 'Scrolling', anim: 'Moving glass' };
  const COUNTS = [1, 4, 12];
  function reason(n) { const r = G.renderers[n]; return (r && r.res && r.res.reason) || 'not available'; }
  const KINDS = {
    css: { label: 'CSS', attr: 'css', color: '#0072B2', mode: 'dom', ok: () => G.available('css'), why: () => reason('css') },
    svg: { label: 'SVG', attr: 'svg', color: '#E69F00', mode: 'dom', ok: () => G.available('svg'), why: () => reason('svg') },
    'webgl-declared': { label: 'WebGL declared backdrop', attr: 'webgl', color: '#009E73', mode: 'image', ok: () => G.available('webgl'), why: () => reason('webgl') },
    'webgl-live': { label: 'WebGL live DOM', attr: 'webgl', color: '#CC79A7', mode: 'dom', live: true, ok: () => G.available('webgl') && !!GW && GW.hicSupported(), why: () => (G.available('webgl') ? 'html-in-canvas not available in this browser' : reason('webgl')) },
  };
  const KEYS = Object.keys(KINDS);
  const short = { css: 'CSS', svg: 'SVG', 'webgl-declared': 'WebGL declared', 'webgl-live': 'WebGL live DOM' };
  const TIMING = { warm: 400, idle: 1500, scroll: 2000, anim: 2000, calib: 1500, mult: 1 };
  /* ramp (stress) mode: load goes up in steps until the frame budget is lost. Same scripted motion for every renderer. */
  const RAMP = {
    dims: {
      count: { label: 'Glass surfaces', short: 'surfaces', unit: '', levels: [1, 2, 4, 8, 12, 16, 24, 32, 48, 64], note: 'each surface fills 80% of its grid cell (max 140x84 px), so they never overlap' },
      area: { label: 'Glass area', short: 'area', unit: '% of screen', levels: [0.04, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9], n: 4, note: '4 surfaces that together cover this share of the screen' },
      blur: { label: 'Blur radius', short: 'blur', unit: 'px', levels: [2, 4, 8, 16, 32, 64], n: 4, frac: 0.35, note: '4 surfaces covering 35% of the screen. WebGL clamps the blur at 28 px, SVG uses half' },
    },
    order: ['count', 'area', 'blur'],
    t: { warm: 400, meas: 2000, minMeas: 1200, setup: 600, pass: 150000, scale: 1, minFrames: 12 },   // ms; scale < 1 only in the test hook
    lostP95: 1.5, lostDrop: 0.1, optimism: 1.25,
  };
  const rtime = k => RAMP.t[k] * (k === 'pass' ? 1 : RAMP.t.scale);       // the suite cap is not scaled (setFast sets it)
  const lvl = (dim, v) => (dim === 'area' ? Math.round(v * 100) + '%' : String(v));
  const rampKey = (r, d, rep) => r + '|' + d + '|' + (rep || 0);
  const RAMPS = new Map();                                    // rampKey -> ramp result (see header)
  let SECTIONS = {};                                          // per part of the last run: { ran, why?, note?, partial? } (exported as "sections")
  let GPUCAL = {};                                          // method -> approximate GPU time (gl.finish pass)
  let FAST = false;                                           // test hook: shortened timing, see window.__bench.setFast
  const SPEED = 700;                                          // px per second, scroll test
  const BLK_H = 300;
  const hudOff = () => $('#hudoff').checked;
  const wantCost = () => $('#instr').checked;

  /* ================================================================== test content (DOM + canvas twin) */
  function blockEl() {
    return mk('section', 'blk', '<h3>Backdrop test</h3><p>The quick brown fox jumps over the lazy dog.</p><div class="stripes"></div><div class="spin"></div><div class="gcard">Gradient card</div><div class="foot">Scroll content, one block of 300 px</div>');
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawBlock(ctx, w, y, t) {                          // same layout numbers as the .blk CSS
    ctx.fillStyle = '#fff'; ctx.fillRect(0, y, w, BLK_H);
    ctx.textBaseline = 'top'; ctx.fillStyle = '#111';
    ctx.font = '800 28px system-ui, sans-serif'; ctx.fillText('Backdrop test', 14, y + 12);
    ctx.font = '15px system-ui, sans-serif'; ctx.fillText('The quick brown fox jumps over the lazy dog.', 14, y + 53);
    ctx.fillStyle = '#fff'; ctx.fillRect(14, y + 84, w - 28, 56); ctx.fillStyle = '#111';
    for (let x = 14; x < w - 14; x += 12) ctx.fillRect(x, y + 84, Math.min(6, w - 14 - x), 56);
    const g = ctx.createLinearGradient(14, y + 150, w - 14, y + 240);
    [[0, '#ff5f6d'], [0.35, '#ffc371'], [0.7, '#36d1dc'], [1, '#5b86e5']].forEach(s => g.addColorStop(s[0], s[1]));
    ctx.fillStyle = g; rrect(ctx, 14, y + 150, w - 28, 90, 16); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 18px system-ui, sans-serif'; ctx.fillText('Gradient card', 28, y + 150 + 60);
    ctx.save(); ctx.translate(w * 0.62 + 20, y + 92 + 20); ctx.rotate(t * Math.PI);
    ctx.fillStyle = '#ff9500'; ctx.fillRect(-20, -20, 20, 40); ctx.fillStyle = '#5e5ce6'; ctx.fillRect(0, -20, 20, 40); ctx.restore();
    ctx.fillStyle = '#555'; ctx.font = '14px system-ui, sans-serif'; ctx.fillText('Scroll content, one block of 300 px', 14, y + 260);
  }
  const bitmapCache = new Map();
  function bitmap(w, blocks, extra = 0) {                    // static picture of the whole tall page (what an app would declare to WebGL)
    const key = w + 'x' + blocks + '+' + extra; if (bitmapCache.has(key)) return bitmapCache.get(key);
    const H = blocks * BLK_H + extra, q = Math.min(1, 4096 / Math.max(w, H)), cv = document.createElement('canvas');
    cv.width = Math.round(w * q); cv.height = Math.round(H * q);
    const ctx = cv.getContext('2d'); ctx.scale(q, q); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, H);
    for (let i = 0; i < blocks; i++) drawBlock(ctx, w, i * BLK_H, 0);
    const url = cv.toDataURL('image/png'); bitmapCache.clear(); bitmapCache.set(key, url); return url;
  }

  /* ================================================================== environment */
  const ENV = {};
  const REF = { ms: 1000 / 60, measured: false };
  const SAFE = { b: 0 };
  const SOFT = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;
  function parseBrowser(ua) {
    let m;
    if ((m = ua.match(/Edg\/([\d.]+)/))) return ['Edge', m[1]];
    if ((m = ua.match(/OPR\/([\d.]+)/))) return ['Opera', m[1]];
    if ((m = ua.match(/FxiOS\/([\d.]+)/))) return ['Firefox iOS', m[1]];
    if ((m = ua.match(/Firefox\/([\d.]+)/))) return ['Firefox', m[1]];
    if ((m = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/))) return [/HeadlessChrome/.test(ua) ? 'Chrome (headless)' : 'Chrome', m[1]];
    if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return ['Safari', m[1]];
    return ['unknown', ''];
  }
  function parseOS(ua) {
    let m;
    if ((m = ua.match(/Windows NT ([\d.]+)/))) return 'Windows NT ' + m[1];
    if ((m = ua.match(/(?:iPhone|CPU) OS ([\d_]+)/))) return 'iOS ' + m[1].replace(/_/g, '.');
    if ((m = ua.match(/Mac OS X ([\d_.]+)/))) return 'macOS ' + m[1].replace(/_/g, '.');
    if ((m = ua.match(/Android ([\d.]+)/))) return 'Android ' + m[1];
    if (/CrOS/.test(ua)) return 'ChromeOS';
    if (/Linux/.test(ua)) return 'Linux';
    return 'unknown';
  }
  function glInfo() {
    const probe = type => {
      try {
        const g = document.createElement('canvas').getContext(type); if (!g) return null;
        const e = g.getExtension('WEBGL_debug_renderer_info');
        const r = { renderer: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '(hidden by browser)', vendor: e ? g.getParameter(e.UNMASKED_VENDOR_WEBGL) : '', maxTex: g.getParameter(g.MAX_TEXTURE_SIZE) };
        const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
        return r;
      } catch (e) { return null; }
    };
    const a = probe('webgl2'), b = probe('webgl'), i = a || b;
    const renderer = i ? i.renderer : '', cls = !i ? 'none' : SOFT.test(renderer) ? 'software' : /^\(hidden/.test(renderer) ? 'unknown' : 'real';
    return { webgl1: !!b, webgl2: !!a, renderer, vendor: i ? i.vendor : '', maxTex: i ? i.maxTex : null, cls };
  }
  /* median of the rAF deltas over at least one second (and 30 deltas); the first 4 frames are skipped. Details land in REF.info. */
  function measureRefresh(minMs = 1000) {
    return new Promise(res => {
      const d = []; let prev = 0, i = 0, t0 = 0, fin = false;
      const done = () => {
        if (fin) return; fin = true; clearTimeout(to);
        if (d.length < 8) { REF.info = null; return res(null); }
        const s = d.slice().sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
        REF.info = { median: q(0.5), p10: q(0.1), p90: q(0.9), frames: d.length, seconds: r2((prev - t0) / 1000) };
        res(REF.info.median);
      };
      const to = setTimeout(done, 5000);
      const f = ts => {
        if (fin) return;
        if (prev && i > 4) { d.push(ts - prev); if (!t0) t0 = prev; }
        prev = ts; i++;
        if (d.length >= 30 && ts - t0 >= minMs) return done();
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  }
  const NOMINAL = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];
  const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  function refreshInfo() {                                    // what the measured rAF rate means; the page cannot read the real screen rate
    const ms = REF.ms, hz = 1000 / ms, nominal = NOMINAL.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a)), I = REF.info || {};
    let cap = null, note = '';
    if (!REF.measured) note = 'Could not measure the refresh rate (tab hidden?). Assumed 60 Hz.';
    else if (nominal <= 32) { cap = 'low-power-30'; note = `Frames arrive at ${nominal} Hz. That is the cap of Low Power Mode / battery saver. Turn it off and run again, otherwise every number here is for a ${nominal} fps cap.`; }
    else if (nominal === 60) {
      cap = 'possible-60';
      note = isIos() ? 'Frames arrive at 60 Hz. A newer iPhone has a 120 Hz screen: Safari holds animation at 60 in Low Power Mode, and the page cannot read the real screen rate. If this is a 120 Hz iPhone, turn Low Power Mode off and measure again.'
        : 'Frames arrive at 60 Hz. The page cannot read the real screen rate: on a faster screen the browser (or a power saver) may be holding animation at 60.';
    } else note = `Frames arrive at ${nominal} Hz (measured ${r2(hz)} Hz). The frame budget is ${fmt(ms)} ms.`;
    return { hz: r2(hz), ms: r2(ms), nominalHz: nominal, p10ms: r2(I.p10), p90ms: r2(I.p90), frames: I.frames || 0, seconds: I.seconds || 0, cap, note };
  }
  function gpuTimerProbe() {                                  // is EXT_disjoint_timer_query_webgl2 offered? (Safari and most phones: no)
    try {
      const g = document.createElement('canvas').getContext('webgl2'); if (!g) return { supported: false, reason: 'no WebGL2' };
      const e = g.getExtension('EXT_disjoint_timer_query_webgl2'), l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
      return e ? { supported: true } : { supported: false, reason: 'EXT_disjoint_timer_query_webgl2 is not offered by this browser (Safari and most phones)' };
    } catch (e) { return { supported: false, reason: 'probe failed: ' + e.message }; }
  }
  const setRefresh = ms => { if (ms) { REF.ms = ms; REF.measured = true; ENV.refreshHz = r2(1000 / ms); ENV.refreshMs = r2(ms); ENV.refresh = refreshInfo(); } };
  async function gatherEnv() {
    const ua = navigator.userAgent, [bn, bv] = parseBrowser(ua), uad = navigator.userAgentData, mq = q => matchMedia(q).matches, gl = glInfo();
    let hi = {}; try { if (uad && uad.getHighEntropyValues) hi = await uad.getHighEntropyValues(['platformVersion', 'architecture', 'fullVersionList']); } catch (e) { /* optional */ }
    const full = (hi.fullVersionList || []).filter(b => !/Not.?A.?Brand/i.test(b.brand)).map(b => b.brand + ' ' + b.version).join(', ');
    let os = parseOS(ua); if (uad && uad.platform) os = uad.platform + (hi.platformVersion ? ' ' + hi.platformVersion : '') + (hi.architecture ? ' (' + hi.architecture + ')' : '') + ' / ' + os;
    const c = G.caps;
    Object.assign(ENV, {
      ua, browser: bn, version: bv, brands: full || null, os, dpr: window.devicePixelRatio, viewport: innerWidth + 'x' + innerHeight, screen: screen.width + 'x' + screen.height,
      cores: navigator.hardwareConcurrency || null, memoryGB: navigator.deviceMemory || null, touchPoints: navigator.maxTouchPoints || 0,
      maxTextureSize: gl.maxTex, lowPowerMode: 'cannot be read by a web page; the user was asked to turn it off',
      gpu: gl.renderer || 'none', gpuVendor: gl.vendor, gpuClass: gl.cls, webgl1: gl.webgl1, webgl2: gl.webgl2,
      htmlInCanvas: !!c.hic, htmlInCanvasUsable: !!(GW && GW.hicSupported()), backdropFilter: !!c.backdrop,
      engine: c.engine,
      svgLens: { engine: c.engine, chromium: !!c.chromium, urlBackdrop: !!c.svgUrl, detected: !!c.svg, rendererAvailable: G.available('svg'),
        note: c.engine === 'Blink' ? undefined : 'SVG lens not rendered in ' + c.engine + ' (backdrop-filter: url() is not supported): SVG here would only be the CSS look, so it is not run' },
      reducedTransparency: mq('(prefers-reduced-transparency: reduce)'), reducedMotion: mq('(prefers-reduced-motion: reduce)'), moreContrast: mq('(prefers-contrast: more)'),
      battery: null,
    });
    try { if (navigator.getBattery) { const b = await navigator.getBattery(); ENV.battery = { level: r2(b.level), charging: b.charging }; } } catch (e) { /* optional */ }
    setRefresh(await measureRefresh());
    if (!ENV.refreshHz) { ENV.refreshHz = 60; ENV.refreshMs = r2(REF.ms); ENV.refresh = refreshInfo(); }
    ENV.gpuTimer = gpuTimerProbe();
    const p = mk('div'); p.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom)'; document.body.append(p); SAFE.b = p.offsetHeight; p.remove();
    renderEnv();
  }
  const deviceName = () => `${ENV.browser || '?'} ${String(ENV.version || '').split('.')[0]} · ${String(ENV.os || '').split(' / ').pop().split(' ').slice(0, 2).join(' ')}`;
  const deviceShort = () => { const m = String(ENV.os || '').split(' / ').pop().match(/^(\w+)(?:\s+NT)?\s*(\d+)?/) || []; return ((m[1] || 'os') + (m[2] || '')).replace(/\W/g, ''); };
  const browserShort = () => String(ENV.browser || 'browser').replace(/\W+/g, '') + String(ENV.version || '').split('.')[0];
  const gpuLabel = { real: 'REAL GPU', software: 'SOFTWARE RENDERING (results not representative)', unknown: 'GPU NAME HIDDEN BY BROWSER (assumed real)', none: 'NO WEBGL (GPU unknown)' };
  function renderEnv() {
    const E = ENV, yn = v => (v ? 'yes' : 'no'), rows = [];
    const add = (k, v, cls) => rows.push([k, v, cls || '']);
    const ios = /iOS|iPhone|iPad/.test(E.os) || (/Mac/.test(E.os) && E.touchPoints > 1);
    add('Browser', E.browser + ' ' + E.version + (E.brands ? ' (' + E.brands + ')' : ''));
    add('System', E.os);
    add('User agent', E.ua);
    const rf = E.refresh || {};
    add('Animation rate (measured)', E.refreshHz + ' Hz (' + E.refreshMs + ' ms per frame; median of ' + (rf.frames || '?') + ' frames over ' + (rf.seconds || '?') + ' s)' + (REF.measured ? '' : ' - could not measure, assumed 60'), REF.measured && !rf.cap ? '' : 'warn');
    if (rf.note) add('Is the browser capping it?', rf.note, rf.cap === 'low-power-30' ? 'bad' : rf.cap ? 'warn' : '');
    add('GPU timer (WebGL)', E.gpuTimer && E.gpuTimer.supported ? 'yes (EXT_disjoint_timer_query_webgl2): real GPU ms per frame' : 'no: ' + ((E.gpuTimer && E.gpuTimer.reason) || 'unknown') + '. An approximate gl.finish() pass is used instead.');
    add('Long frames API', ['long-animation-frame', 'longtask'].map(t => t + ': ' + (obsTypes.includes(t) ? 'yes' : 'no')).join(', '));
    add('Pixel ratio / viewport', E.dpr + ' / ' + E.viewport + ' (screen ' + E.screen + ')');
    add('GPU', E.gpu + (E.gpuVendor ? ' [' + E.gpuVendor + ']' : ''), E.gpuClass === 'software' ? 'bad' : '');
    add('WebGL 1 / WebGL 2', yn(E.webgl1) + ' / ' + yn(E.webgl2));
    add('html-in-canvas', E.htmlInCanvasUsable ? 'yes (WebGL can see the live page)' : 'no (WebGL only sees what the app declares)');
    add('backdrop-filter', E.backdropFilter ? 'supported (check part 2 to see it render)' : 'NOT supported', E.backdropFilter ? '' : 'bad');
    add('Engine', E.engine + (E.engine !== 'Blink' ? ' (every iOS browser is WebKit)' : ''));
    add('SVG lens', E.svgLens.rendererAvailable ? 'detected (Blink + url() backdrop-filter; check part 2)' : 'not available: ' + (E.svgLens.note || reason('svg')), E.svgLens.rendererAvailable ? '' : 'warn');
    add('Reduced transparency', yn(E.reducedTransparency) + (E.reducedTransparency ? ' - the test forces real glass anyway' : ''), E.reducedTransparency ? 'warn' : '');
    add('Reduced motion', yn(E.reducedMotion) + (E.reducedMotion ? ' - springs jump, "moving glass" is not smooth' : ''), E.reducedMotion ? 'warn' : '');
    add('Battery', E.battery ? Math.round(E.battery.level * 100) + '% ' + (E.battery.charging ? 'charging' : 'NOT charging: plug in power') : 'not available in this browser', E.battery && !E.battery.charging ? 'warn' : '');
    add('CPU cores / memory', (E.cores || '?') + ' / ' + (E.memoryGB ? E.memoryGB + ' GB' : 'not shown by this browser'));
    add('Max texture size / touch points', (E.maxTextureSize || '?') + ' / ' + E.touchPoints);
    const ka = E.keepAwake; if (ka) add('Screen kept awake (last run)', ka.method + (ka.hiddenDuringRun ? ', page was hidden ' + ka.hiddenCount + 'x' : ', page never hidden') + (ka.error ? ' (' + ka.error + ')' : ''), ka.method === 'none' || ka.hiddenDuringRun ? 'warn' : '');
    add('Low Power Mode', 'cannot be read by a web page. iPhone: turn it OFF before running.', ios ? 'warn' : '');
    $('#env').innerHTML = rows.map(r => `<tr><td>${esc(r[0])}</td><td class="${r[2]}">${esc(r[1])}</td></tr>`).join('');
    $('#badge').innerHTML = `<span class="badge ${E.gpuClass}">${gpuLabel[E.gpuClass]}</span>`;
    const w = [];
    if (E.reducedTransparency) w.push('Your system asks for reduced transparency. This test overrides that and draws real glass.');
    if (E.battery && !E.battery.charging) w.push('Not on power. Plug in, or numbers may be low.');
    if (ios) w.push('iPhone / iPad: turn Low Power Mode off. It caps the frame rate and a web page cannot see it.');
    if (E.refresh && E.refresh.cap) w.push(E.refresh.note);
    if (E.gpuClass === 'software') w.push('SOFTWARE RENDERING: the numbers from this run only prove that the test works. They say nothing about a real GPU.');
    $('#env-warn').innerHTML = w.map(t => `<div class="note warn">${esc(t)}</div>`).join('');
  }

  /* ================================================================== stage (benchmark arena) */
  const scroll = $('#scroll'), page = $('#page'), chrome = $('#chrome'), body = document.body;
  let stageInfo = { W: 0, H: 0, top: 0, blocks: 0 }, items = [];
  const blocksFor = () => Math.ceil((innerHeight + 2400) / BLK_H);
  function stageOpen(mode, blocks, playing) {
    body.classList.add('stage');
    scroll.scrollTop = 0;
    const hr = $('#hud').getBoundingClientRect(), top = body.classList.contains('hudoff') && !body.classList.contains('scene') ? 0 : Math.ceil(hr.height);
    const W = scroll.clientWidth, H = innerHeight - top;      // glass area = below the HUD band
    page.className = playing ? 'playing' : '';
    let src = null;
    page.style.margin = page.style.width = '';
    if (mode === 'dom') { page.style.height = ''; page.replaceChildren(...Array.from({ length: blocks }, blockEl)); }
    else {
      /* the declared backdrop must contain the whole viewport (and every spring overshoot): 4 px wider on each side and 80 px taller than the content */
      page.style.height = blocks * BLK_H + 80 + 'px'; page.style.margin = '0 -4px'; page.style.width = 'calc(100% + 8px)'; src = bitmap(W + 8, blocks, 80);
      const img = new Image(); img.setAttribute('data-glass-ignore', ''); img.alt = ''; img.style.cssText = 'display:block;width:100%;height:100%'; img.src = src; page.replaceChildren(img);
    }
    stageInfo = { W, H, top, blocks, mode, src };
  }
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function planFor(n) {
    const { W, H, top } = stageInfo, [cols, rows] = n === 1 ? [1, 1] : n === 4 ? [2, 2] : W >= H ? [4, 3] : [3, 4], cw = W / cols, ch = H / rows, out = [];
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols), cell = { x: c * cw, y: top + r * ch, w: cw, h: ch };
      const bw = Math.min(cw * 0.78, 360), bh = Math.min(ch * 0.5, 150);
      out.push({ cell, base: [cell.x + (cw - bw) / 2, cell.y + (ch - bh) / 2, bw, bh], rnd: mulberry32(1000 + i), seed: 1000 + i });
    }
    return out;
  }
  /* ramp layout: n surfaces in a grid (cols from the stage shape, or fixed), no overlap. frac = share of the stage the surfaces cover together; without it each surface is 80% of its cell, max 140x84 */
  function gridPlan(n, frac, fixedCols) {
    const { W, H, top } = stageInfo, cols = fixedCols || Math.max(1, Math.ceil(Math.sqrt(n * W / H))), rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows, out = [];
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols), cell = { x: c * cw, y: top + r * ch, w: cw, h: ch };
      const s = frac ? Math.sqrt(frac * cols * rows / n) : 0, bw = frac ? cw * s : Math.min(cw * 0.8, 140), bh = frac ? ch * s : Math.min(ch * 0.8, 84);
      out.push({ cell, base: [cell.x + (cw - bw) / 2, cell.y + (ch - bh) / 2, bw, bh], rnd: mulberry32(3000 + i), seed: 3000 + i, ramp: true });
    }
    return out;
  }
  function targetFor(p) {                                     // random box inside the surface's own cell (WebGL falls back when glass overlaps)
    if (p.ramp) {                                             // ramp: size stays within 80..100% of the level's size, position wanders in the cell
      const c = p.cell, rnd = p.rnd, w = p.base[2] * (0.8 + 0.2 * rnd()), h = p.base[3] * (0.8 + 0.2 * rnd());
      return [c.x + 1 + rnd() * Math.max(0, c.w - 2 - w), c.y + 1 + rnd() * Math.max(0, c.h - 2 - h), w, h];
    }
    const c = p.cell, rnd = p.rnd, w = Math.min(c.w * (0.5 + 0.4 * rnd()), 460), h = Math.min(c.h * (0.35 + 0.45 * rnd()), 260), m = Math.min(c.w, c.h) * 0.04;
    return [c.x + m + rnd() * Math.max(0, c.w - 2 * m - w), c.y + m + rnd() * Math.max(0, c.h - 2 * m - h), w, h];
  }
  const POS = ['left', 'top', 'width', 'height'];
  function makeSurface(attr, id, label) {
    const g = document.createElement('glass-surface'); g.id = id; g.className = 'gs'; g.setAttribute('renderer', attr); g.setAttribute('radius', '28');
    g.innerHTML = '<span class="lab"></span>'; g.firstChild.textContent = label || 'Glass'; return g;
  }
  function boxSprings(g, base) {
    const sp = base.map((v, k) => new Spring(v, { response: 0.45, damping: 0.8 }, x => { g.style[POS[k]] = x + 'px'; }));
    base.forEach((v, k) => { g.style[POS[k]] = v + 'px'; }); return sp;
  }
  function mountPlan(plan, attr) {
    chrome.replaceChildren(); items = [];
    plan.forEach((p, i) => { const g = makeSurface(attr, 'b' + i, 'Glass ' + (i + 1)); chrome.append(g); items.push({ g, p, springs: boxSprings(g, p.base) }); });
  }
  const mountSurfaces = (n, attr) => mountPlan(planFor(n), attr);
  function resetSurfaces() { items.forEach(it => { it.p.rnd = mulberry32(it.p.seed); it.springs.forEach((s, k) => s.snap(it.p.base[k])); }); }
  function readyState(attr, n, idPrefix = 'b') {
    const ps = G.state().perSurface.filter(x => String(x.id).startsWith(idPrefix));
    const bad = ps.filter(x => x.renderer !== attr || x.fallback);
    if (ps.length !== n) return { ok: false, reason: 'surfaces not mounted' };
    if (!bad.length) return { ok: true };
    return { ok: false, reason: bad[0].fallback || ('drawn by ' + bad[0].renderer + ' instead of ' + attr) };
  }
  async function waitReady(attr, n, ms, prefix) {
    const t0 = performance.now(); let st = { ok: false, reason: 'timeout' };
    while (performance.now() - t0 < ms) { await frames(2); st = readyState(attr, n, prefix); if (st.ok) { await frames(10); st = readyState(attr, n, prefix); if (st.ok) return st; } if (abort) break; }
    return st;
  }
  async function clearStage() {                               // remove surfaces + backdrop + live DOM, keep the stage open
    chrome.replaceChildren(); items = [];
    G.backdrop.unregister(page);
    if (GW) GW.releaseLiveDom();
    await frames(2);
  }
  async function teardownStage() { await clearStage(); body.classList.remove('stage'); scroll.scrollTop = 0; }
  function attachBackdrop(key) {
    const K = KINDS[key];
    if (K.live) GW.adoptLiveDom(scroll);
    if (key === 'webgl-declared') G.backdrop.register(page, { type: 'image', src: stageInfo.src });
  }
  async function setupConfig(key, n) {
    stageOpen(KINDS[key].mode, blocksFor(), false);
    attachBackdrop(key);
    mountSurfaces(n, KINDS[key].attr);
  }

  /* ================================================================== low-overhead recording */
  const CAP = 150000;                                         // frames per segment, preallocated once
  const Rec = { dt: new Float32Array(CAP), bz: new Float32Array(CAP), tg: new Uint8Array(CAP), n: 0, trunc: false, meta: null, t0: 0 };
  const BARE = new Float32Array(16384), ZERO = new Float32Array(16384);
  const T = { ptr: 0, scr: 0, fb: 0, ctx: 0, vis: 0, auto: 0 };   // tag state, written by event listeners, read once per frame
  const tagWord = () => { const w = T.ptr | (T.scr << 1) | (T.fb << 2) | (T.ctx << 3) | (T.vis << 4) | (T.auto << 5); T.scr = 0; T.vis = 0; return w; };
  const EVENTS = []; let evOn = false;
  const ev = (name, extra) => { if (evOn && EVENTS.length < 3000) EVENTS.push(Object.assign({ t: Math.round(performance.now()), ev: name }, extra)); };
  function recBegin(meta) { Rec.n = 0; Rec.trunc = false; Rec.meta = meta; Rec.t0 = performance.now(); }
  function recPush(dt, b, tag) { const n = Rec.n; if (n >= CAP) { Rec.trunc = true; return; } Rec.dt[n] = dt; Rec.bz[n] = b; Rec.tg[n] = tag; Rec.n = n + 1; }
  function recEnd(keepSeries = true) {
    const n = Rec.n, meta = Rec.meta; Rec.meta = null; Rec.n = 0; if (!n || !meta) return null;
    const seg = Object.assign({}, meta, stats(Rec.dt.subarray(0, n), Rec.bz.subarray(0, n), Rec.t0, performance.now()), { t0: Math.round(Rec.t0) });
    if (keepSeries) {
      const s = new Array(n); for (let i = 0; i < n; i++) s[i] = Math.round(Rec.dt[i] * 10) / 10;
      const tags = []; let last = -1; for (let i = 0; i < n; i++) if (Rec.tg[i] !== last) { last = Rec.tg[i]; tags.push([i, last]); }
      seg.series = s; seg.tags = tags;
    }
    if (Rec.trunc) seg.trunc = true;
    return seg;
  }
  /* long-animation-frame / longtask observers, collected into small arrays */
  const obsTypes = (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
  const Obs = {
    list: {}, buf: {}, on: false,
    start() {
      if (this.on) return; this.on = true;
      for (const type of ['long-animation-frame', 'longtask']) {
        if (!obsTypes.includes(type)) continue;
        const buf = this.buf[type] = [];
        try { const o = new PerformanceObserver(l => { for (const e of l.getEntries()) buf.push([e.startTime, e.duration]); }); o.observe({ type }); this.list[type] = o; } catch (e) { delete this.buf[type]; }
      }
    },
    stop() { for (const t in this.list) this.list[t].disconnect(); this.list = {}; this.buf = {}; this.on = false; },
    stat(type, w0, w1) {
      const o = this.list[type]; if (!o) return null;
      const b = this.buf[type]; for (const e of o.takeRecords()) b.push([e.startTime, e.duration]);
      let n = 0, sum = 0, mx = 0; for (const x of b) if (x[0] >= w0 && x[0] <= w1) { n++; sum += x[1]; if (x[1] > mx) mx = x[1]; }
      return [n, r2(sum), r2(mx)];
    },
  };
  function stats(d, b, w0, w1) {
    const n = d.length, s = d.slice().sort(), bs = b.slice().sort(), lim = 1.5 * REF.ms; let sum = 0, bsum = 0, over = 0;
    for (let i = 0; i < n; i++) { sum += d[i]; bsum += b[i]; if (d[i] > lim) over++; }
    const q = (a, p) => a[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))];
    return { frames: n, fps: r2(1000 * n / sum), p50: r2(q(s, 0.5)), p95: r2(q(s, 0.95)), p99: r2(q(s, 0.99)), max: r2(s[n - 1]), over, busy: [r2(bsum / n), r2(q(bs, 0.95))], loaf: Obs.stat('long-animation-frame', w0, w1), lt: Obs.stat('longtask', w0, w1) };
  }

  /* ================================================================== live HUD (4 updates per second at most) */
  const Hud = {
    ring: new Float32Array(30), ri: 0, rn: 0, drop: 0, t0: 0, total: 0, timer: 0, els: null,
    start(totalMs, demo) {
      this.els = ['h-fps', 'h-ms', 'h-drop', 'h-time'].map(i => document.getElementById(i));
      this.t0 = performance.now(); this.total = totalMs; this.reset();
      $('#hud').classList.toggle('demo', !!demo); $('#hud-btn').textContent = 'Stop';
      $('#h-dev').textContent = deviceName() + ' · ' + (ENV.refreshHz || '?') + ' Hz · ' + ({ real: 'real GPU', software: 'SOFTWARE GPU', unknown: 'GPU ?', none: 'no WebGL' }[ENV.gpuClass] || '');
      this.resume();
    },
    resume() { clearInterval(this.timer); if (!hudOff()) { this.timer = setInterval(() => this.render(), 250); this.render(); } },
    pause() { clearInterval(this.timer); this.timer = 0; },
    stop() { this.pause(); },
    sub2: '',
    set(name, sub) { $('#h-name').textContent = name; $('#h-sub').textContent = (sub || '') + (sub && this.sub2 ? this.sub2 : ''); },
    reset() { this.ri = 0; this.rn = 0; this.drop = 0; },
    frame(dt) { this.ring[this.ri] = dt; this.ri = (this.ri + 1) % 30; if (this.rn < 30) this.rn++; if (dt > 1.5 * REF.ms) this.drop++; },
    render() {
      const [fps, ms, drop, time] = this.els, n = this.rn;
      if (n) { let s = 0; for (let i = 0; i < n; i++) s += this.ring[i]; const m = s / n; fps.textContent = Math.round(1000 / m); ms.textContent = m.toFixed(1); } else { fps.textContent = ms.textContent = '-'; }
      drop.textContent = this.drop;
      const el = performance.now() - this.t0, bar = document.getElementById('h-barfill'); if (bar && this.total) bar.style.width = Math.min(100, 100 * el / this.total) + '%';
      time.textContent = this.total ? mmss(el) + ' / ' + mmss(this.total) + ' · ' + mmss(this.total - el) + ' left' : mmss(el);
    },
  };

  /* ================================================================== events, context loss, results store */
  let abort = false, running = false, warnMsg = '';
  const Ctx = { lost: 0, restored: 0 };
  function showAlert(t) { const a = $('#alert'); a.textContent = t + ' (tap to dismiss)'; a.classList.add('on'); }
  $('#alert').addEventListener('click', () => $('#alert').classList.remove('on'));
  addEventListener('webglcontextlost', e => {
    if (!GW || e.target !== GW.canvas) return;                // probe canvases are lost on purpose
    Ctx.lost++; T.ctx = 1; ev('webgl-context-lost');
    showAlert('WebGL lost its GPU context (the system took the GPU away, often when the tab goes to the background). WebGL results from this moment are marked invalid.');
  }, true);
  addEventListener('webglcontextrestored', e => { if (GW && e.target === GW.canvas) { Ctx.restored++; T.ctx = 0; ev('webgl-context-restored'); } }, true);
  addEventListener('pointerdown', () => { T.ptr = 1; ev('pointer-down'); }, true);
  addEventListener('pointerup', () => { T.ptr = 0; ev('pointer-up'); }, true);
  addEventListener('pointercancel', () => { T.ptr = 0; }, true);
  scroll.addEventListener('scroll', () => { T.scr = 1; }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    T.vis = 1; ev(document.hidden ? 'tab-hidden' : 'tab-visible'); Awake.vis();
    if (document.hidden && running && !Scene.active) { abort = true; warnMsg = 'Tab was hidden, run stopped. Browsers slow hidden tabs, so those numbers are useless. Press RUN ALL again and stay on this tab.'; }
    Scene.prev = null;
  });

  const RES = new Map();                                      // run segments by method|count|scenario
  const MANUAL = [];                                          // recorded playground / demo segments
  let OVERHEAD = {};
  const rkey = (r, n, s, rep) => r + '|' + n + '|' + s + (rep ? '|' + rep : '');   // rep 0 (first run) keeps the old key
  const store = row => RES.set(rkey(row.r, row.n, row.s, row.rep), row);
  let segId = 0;
  function setStatus(text, cls) { const s = $('#status'); s.textContent = text; s.className = cls || ''; }

  /* ================================================================== keep the screen awake while a run is active
     A phone that goes to sleep mid-run ruins the numbers. Primary: Screen Wake Lock API. Fallback: a 2x2 px muted inline video
     playing a canvas stream (the NoSleep trick). It exists because the page may be served from a sandboxed, opaque-origin frame
     where the Wake Lock permissions policy refuses the request, and because older iOS Safari has no Wake Lock. It is only used when
     the lock is missing or rejected. Cost: one 2x2 fillRect per second, off the frame loop, so it does not disturb the measurements.
     start() must run synchronously inside the user's tap (play() and request() both want that). Nothing here runs per frame. */
  const Awake = {
    on: false, method: 'none', lock: null, video: null, cv: null, timer: 0, hidden: 0, err: '', tok: 0, pending: false,
    start() {
      this.on = true; this.hidden = 0; this.err = ''; this.method = 'none'; this.pending = true; this.tok++;
      const fp = document.featurePolicy || document.permissionsPolicy;      // skip a request the policy will refuse (avoids a console error in sandboxed frames)
      if (!(navigator.wakeLock && navigator.wakeLock.request)) { this.err = 'Screen Wake Lock API not available'; this.fallback(); }
      else if (fp && fp.allowsFeature && !fp.allowsFeature('screen-wake-lock')) { this.err = 'Screen Wake Lock blocked by permissions policy'; this.fallback(); }
      else this.request();
      this.report();
    },
    async request() {
      const tok = this.tok;
      try {
        const s = await navigator.wakeLock.request('screen');
        if (!this.on || tok !== this.tok) { s.release().catch(() => {}); return; }
        this.lock = s; this.method = 'wakeLock'; this.pending = false; this.stopVideo();
        s.addEventListener('release', () => { if (this.lock === s) this.lock = null; });
      } catch (e) {
        if (!this.on || tok !== this.tok) return;
        this.err = (e && e.name ? e.name : 'error') + (e && e.message ? ': ' + e.message : ''); this.fallback();
      }
      this.report();
    },
    fallback() {
      if (this.video) return;
      try {
        if (!HTMLCanvasElement.prototype.captureStream) throw new Error('canvas.captureStream not available');
        const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 2;
        const c = cv.getContext('2d'), stream = cv.captureStream(1), v = this.video = document.createElement('video'); let k = 0;
        v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
        v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
        v.srcObject = stream; document.body.append(v);
        const paint = () => { c.fillStyle = (k++ & 1) ? '#000' : '#010101'; c.fillRect(0, 0, 2, 2); };
        paint(); this.timer = setInterval(paint, 1000);
        const tok = this.tok, p = v.play();
        this.method = 'video'; this.pending = false;
        if (p && p.catch) p.catch(e => { if (this.video !== v || tok !== this.tok) return; this.err += (this.err ? ' | ' : '') + 'video: ' + (e && e.name ? e.name : 'error'); this.stopVideo(); this.method = 'none'; this.report(); });
      } catch (e) { this.err += (this.err ? ' | ' : '') + 'video: ' + e.message; this.stopVideo(); this.method = 'none'; this.pending = false; }
    },
    stopVideo() {
      clearInterval(this.timer); this.timer = 0;
      if (this.video) { try { this.video.pause(); } catch (e) { /* ignore */ } this.video.srcObject = null; this.video.remove(); }
      this.video = this.cv = null;
    },
    vis() {                                                   // called from visibilitychange; the OS drops a wake lock and pauses video while hidden
      if (!this.on) return;
      if (document.hidden) { this.hidden++; this.rec(); return; }
      if (this.video) { const p = this.video.play(); if (p && p.catch) p.catch(() => {}); }
      else if (!this.lock && this.method !== 'none') this.request();
    },
    stop() {
      if (!this.on) return;
      this.on = false; this.tok++; this.pending = false;
      const l = this.lock; this.lock = null; if (l) l.release().catch(() => {});
      this.stopVideo(); this.rec();
    },
    rec() { ENV.keepAwake = { method: this.method === 'wakeLock' ? 'wakeLock' : this.method === 'video' ? 'video fallback' : 'none', hiddenDuringRun: this.hidden > 0, hiddenCount: this.hidden, error: this.err || undefined }; },
    report() {
      this.rec(); ev('keep-awake', { m: ENV.keepAwake.method });
      const el = $('#h-awake'); if (!el) return;
      el.className = 'h-awake ' + (this.pending ? '' : this.method === 'none' ? 'bad' : 'ok');
      el.textContent = this.pending ? 'Screen awake: requesting...' : this.method === 'none' ? 'WARNING: screen may sleep. Keep touching the screen or set Auto-Lock to Never.' : 'Screen stays awake (' + (this.method === 'wakeLock' ? 'wake lock' : 'video fallback') + ')';
      if (!this.pending && this.method === 'none') showAlert('Could not keep the screen awake. Keep touching the screen or set Auto-Lock to Never.');
    },
  };

  /* ================================================================== scripted measuring */
  /* GPU time of the WebGL draw. Hooked into renderer-webgl via GlassWebGL.hook (begin/end around every draw).
     query: EXT_disjoint_timer_query_webgl2, real GPU time, read back a few frames later. Used during the fps measurement (cheap).
     finish: gl.finish() after the draw, wall time of the draw call + GPU wait. APPROXIMATE (includes CPU submit). It stalls the pipeline,
     so it only runs in its own calibration pass (runGpuCalib), never while fps is measured. */
  const Gpu = {
    mode: 'off', pref: 'off', ext: null, gl: null, q: null, pend: [], sum: 0, n: 0, max: 0, t0: 0,
    start(mode) { this.mode = mode; this.ext = null; this.q = null; this.pend = []; this.sum = this.n = this.max = 0; },
    add(ms) { if (ms >= 0 && ms < 1000) { this.sum += ms; this.n++; if (ms > this.max) this.max = ms; } },
    poll(gl) {
      while (this.pend.length) {
        const q = this.pend[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        this.pend.shift(); const dis = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
        if (!dis) this.add(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
      while (this.pend.length > 16) gl.deleteQuery(this.pend.shift());
    },
    begin(gl) {
      this.gl = gl;
      if (this.mode === 'query') {
        if (!this.ext) this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if (!this.ext) { this.mode = 'off'; return; }
        this.poll(gl); const q = gl.createQuery(); gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.q = q;
      } else if (this.mode === 'finish') this.t0 = performance.now();
    },
    end(gl) {
      if (this.mode === 'query' && this.q) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pend.push(this.q); this.q = null; }
      else if (this.mode === 'finish') { gl.finish(); this.add(performance.now() - this.t0); }
    },
    stop() {
      const mode = this.mode; if (mode === 'off') return null;
      try { if (this.gl && this.ext && mode === 'query') this.poll(this.gl); } catch (e) { /* context gone */ }
      const out = this.n ? { mean: r2(this.sum / this.n), max: r2(this.max), n: this.n, mode } : null;
      this.mode = 'off'; this.pend = []; this.q = null; return out;
    },
  };
  /* pixel check on the WebGL canvas: the hook reads one row of the real canvas right after a draw (before the browser composites it) */
  const Pix = { job: null, end(gl, cv) { const j = this.job; if (!j) return; try { j.res = j.fn(gl, cv); } catch (e) { j.res = { err: String(e) }; } } };
  if (GW) GW.hook = { begin: gl => Gpu.begin(gl), end: (gl, cv) => { Gpu.end(gl); Pix.end(gl, cv); } };

  function motionStep(kind, el, R, nextT) {                   // no allocation except the rare retarget
    if (kind === 'app') { if (APP.cur) APP.cur.step(el * APP.cur.speed); return; }
    if (kind === 'scroll' || kind === 'ramp') { const s = el * SPEED / 1000, m = s % (2 * R); scroll.scrollTop = m < R ? m : 2 * R - m; }
    if (kind === 'anim' || kind === 'ramp') for (let i = 0; i < items.length; i++) {
      if (el >= nextT[i]) { nextT[i] = el + 650; const it = items[i], t = targetFor(it.p), sp = it.springs; sp[0].to(t[0]); sp[1].to(t[1]); sp[2].to(t[2]); sp[3].to(t[3]); }
    }
  }
  /* mode: full = recording + HUD, hudoff = recording only, bare = one timestamp store per frame (calibration only) */
  /* durOverride / warmOverride in ms (scaled by TIMING.mult unless raw). Besides frame times it measures our own main-thread cost per frame:
     cpu = [Glass loop (renderer update, covers, measure, draw), this callback incl. motion, Glass loop max] and, for WebGL, the GPU timer (Gpu.pref). */
  function runMotion(kind, mode, meta, durOverride, warmOverride, raw) {
    return new Promise(resolve => {
      const mu = raw ? 1 : TIMING.mult, warm = (warmOverride != null ? warmOverride : TIMING.warm) * mu, dur = (durOverride || TIMING[kind]) * mu, bare = mode === 'bare';
      const R = Math.max(1, stageInfo.blocks * BLK_H - innerHeight), nextT = new Float64Array(items.length);
      for (let i = 0; i < nextT.length; i++) nextT[i] = i * 80;
      let start = null, prev = null, w0 = 0, began = false, finished = false, bn = 0, mt = 0, mn = 0;
      const lost0 = Ctx.lost, wantGpu = !bare && Gpu.pref !== 'off' && meta && KINDS[meta.r] && KINDS[meta.r].attr === 'webgl';
      scroll.scrollTop = 0; if (kind !== 'anim' && kind !== 'ramp') resetSurfaces();
      if (mode === 'full') { Hud.reset(); Hud.resume(); } else Hud.pause();
      const guard = setInterval(() => { if (abort || document.hidden) finish(false); }, 400);
      function finish(ok) {
        if (finished) return; finished = true; clearInterval(guard);
        const pf = G.prof; G.prof = null; const gp = Gpu.stop();
        if (!ok) { Rec.meta = null; Rec.n = 0; resolve(null); return; }
        let seg;
        if (bare) seg = bn ? Object.assign({}, meta, stats(BARE.subarray(0, bn), ZERO.subarray(0, bn), w0, performance.now())) : null;
        else seg = recEnd(!meta.noSeries);
        if (seg && Ctx.lost !== lost0) seg.lost = true;
        if (seg && !bare) { if (pf && pf.n) seg.cpu = [r2(pf.ms / pf.n), mn ? r2(mt / mn) : 0, r2(pf.max)]; if (gp) seg.gpu = gp; }
        resolve(seg);
      }
      const f = ts => {
        if (finished) return;
        if (abort || document.hidden) return finish(false);
        const b = performance.now() - ts;
        if (start === null) start = ts;
        const el = ts - start, m0 = began && !bare ? performance.now() : 0;
        motionStep(kind, el, R, nextT);
        if (m0) { mt += performance.now() - m0; mn++; }
        if (prev !== null) {
          const dt = ts - prev;
          if (mode === 'full') Hud.frame(dt);
          if (el >= warm) {
            if (!began) { began = true; w0 = prev; if (!bare) { recBegin(meta); G.prof = { n: 0, ms: 0, max: 0 }; if (wantGpu) Gpu.start(Gpu.pref); } }
            if (bare) { if (bn < BARE.length) BARE[bn++] = dt; } else recPush(dt, b > 0 ? b : 0, tagWord());
          }
        }
        prev = ts;
        if (el >= warm + dur) return finish(true);
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  }
  const runMode = () => (hudOff() ? 'hudoff' : 'full');
  const estConfig = () => 1300 + SCEN.reduce((a, s) => a + (TIMING.warm + TIMING[s]) * TIMING.mult, 0);
  const estCalib = () => 1300 + 3 * (TIMING.warm + TIMING.calib) * TIMING.mult;

  async function runConfig(key, n, idx, total, rep = 0) {
    const K = KINDS[key], pre = `${idx}/${total} · `;
    Hud.set(K.label, pre + 'starting · ' + n + ' glass' + (rep ? ' · repeat ' + (rep + 1) : ''));
    await setupConfig(key, n);
    const rd = await waitReady(K.attr, n, 4500);
    if (!rd.ok) { SCEN.forEach(s => store({ id: ++segId, kind: 'run', r: key, n, s, rep, ok: false, note: 'cannot render with this method: ' + rd.reason })); return; }
    await sleep(300);
    for (const s of SCEN) {
      if (abort) return;
      Hud.set(K.label, `${pre}${SCEN_LABEL[s]} · ${n} glass` + (rep ? ' · repeat ' + (rep + 1) : ''));
      const seg = await runMotion(s, runMode(), { id: ++segId, kind: 'run', r: key, n, s, rep });
      if (!seg) return;
      const chk = readyState(K.attr, n), lost = !!seg.lost; delete seg.lost;
      seg.ok = chk.ok && !lost; seg.note = lost ? 'WebGL context lost during test' : chk.ok ? '' : 'fell back during test: ' + chk.reason;
      store(seg);
    }
  }
  /* A/B/C instrument cost: same scripted motion, three ways of observing it */
  async function runCalib(key, idx, total) {
    const K = KINDS[key], n = 4;
    Hud.set(K.label, `${idx}/${total} · measuring the cost of measuring`);
    await setupConfig(key, n);
    const rd = await waitReady(K.attr, n, 4500);
    if (!rd.ok) { OVERHEAD[key] = { note: 'cannot render: ' + rd.reason }; return; }
    await sleep(300);
    const out = {}, hudWas = body.classList.contains('hudoff');
    for (const [mode, name] of [['bare', 'bare'], ['hudoff', 'rec'], ['full', 'recHud']]) {
      if (abort) return;
      resetSurfaces();
      if (mode === 'full') body.classList.remove('hudoff');
      const seg = await runMotion('anim', mode, { id: 0, kind: 'calib', r: key, n, s: 'anim', noSeries: true }, TIMING.calib);
      if (hudWas) body.classList.add('hudoff');
      if (!seg) return;
      out[name] = { mean: r2(1000 / seg.fps), p95: seg.p95, frames: seg.frames };
    }
    out.dRec = { mean: r2(out.rec.mean - out.bare.mean), p95: r2(out.rec.p95 - out.bare.p95) };
    out.dRecHud = { mean: r2(out.recHud.mean - out.bare.mean), p95: r2(out.recHud.p95 - out.bare.p95) };
    OVERHEAD[key] = out;
  }

  /* separate calibration pass for WebGL GPU time where the browser has no timer query: gl.finish() after every draw. Approximate. */
  async function runGpuCalib(key, idx, total) {
    const K = KINDS[key], n = 12;
    Hud.set(K.label, `${idx}/${total} · approximate GPU time (gl.finish pass, not an fps test)`);
    await setupConfig(key, n);
    const rd = await waitReady(K.attr, n, 4500);
    if (!rd.ok) { GPUCAL[key] = { note: 'cannot render: ' + rd.reason }; return; }
    await sleep(300);
    const was = Gpu.pref; Gpu.pref = 'finish';
    let seg; try { seg = await runMotion('anim', 'hudoff', { id: 0, kind: 'calib', r: key, n, s: 'anim', noSeries: true }, TIMING.calib); } finally { Gpu.pref = was; }
    if (!seg) return;
    GPUCAL[key] = seg.gpu ? { mode: 'finish', approx: true, n, mean: seg.gpu.mean, max: seg.gpu.max, samples: seg.gpu.n, fps: seg.fps } : { note: 'no WebGL draws happened' };
  }

  /* ================================================================== ramp: raise the load until the frame budget is lost */
  function stepLost(seg) {
    if (!seg) return { lost: true, why: 'no data' };
    if (seg.frames < RAMP.t.minFrames) return { lost: true, why: 'only ' + seg.frames + ' frames' };
    const lim = RAMP.lostP95 * REF.ms;
    if (seg.p95 > lim) return { lost: true, why: 'p95 ' + fmt(seg.p95) + ' ms over ' + fmt(lim) + ' ms' };
    if (seg.over / seg.frames > RAMP.lostDrop) return { lost: true, why: Math.round(100 * seg.over / seg.frames) + '% of frames dropped' };
    return { lost: false };
  }
  const stepRow = (level, seg) => ({ l: level, fps: seg.fps, p50: seg.p50, p95: seg.p95, p99: seg.p99, drop: r2(100 * seg.over / seg.frames), frames: seg.frames, cpu: seg.cpu, gpu: seg.gpu, loaf: seg.loaf, lt: seg.lt, series: seg.series });
  async function rampMeasure(key, dim, level, measMs) {      // one measured step: mount the level, wait until the method really draws, record
    const K = KINDS[key], D = RAMP.dims[dim], n = D.n || level;
    G.opts.blur = dim === 'blur' ? level : null;
    mountPlan(gridPlan(n, dim === 'area' ? level : D.frac, D.n ? 2 : 0), K.attr);
    const rd = await waitReady(K.attr, n, 4500);
    if (abort) return { aborted: true };
    if (!rd.ok) return { fail: 'cannot draw: ' + rd.reason };
    await sleep(Math.round(150 * RAMP.t.scale));
    const seg = await runMotion('ramp', runMode(), { id: 0, kind: 'ramp', r: key, n, s: 'ramp' }, measMs, rtime('warm'), true);
    if (!seg) return { aborted: true };
    const chk = readyState(K.attr, n);
    if (!chk.ok) return { fail: 'fell back during the step: ' + chk.reason, seg };
    if (seg.lost) return { fail: 'WebGL context lost during the step', seg };
    return { seg };
  }
  async function rampSetup(key) {                            // open the stage, declare the backdrop, prove one surface really draws. Up to 3 tries with a full reset in between.
    const K = KINDS[key]; let why = 'unknown';
    for (let t = 0; t < 3 && !abort; t++) {
      if (t) { await clearStage(); bitmapCache.clear(); await sleep(350 * t); }
      stageOpen(K.mode, blocksFor(), false); attachBackdrop(key);
      mountPlan(gridPlan(1, 0, 0), K.attr);
      const rd = await waitReady(K.attr, 1, 4500);
      if (rd.ok) return { ok: true, tries: t + 1 };
      why = rd.reason;
    }
    return { ok: false, why, tries: 3 };
  }
  async function rampRun(key, dim, rep, deadline, left, passNo) {
    const K = KINDS[key], D = RAMP.dims[dim], res = { r: key, dim, rep, unit: D.unit, levels: D.levels.slice(), max: null, maxIdx: -1, stop: '', steps: [] };
    RAMPS.set(rampKey(key, dim, rep), res);
    const su = await rampSetup(key); res.setup = { tries: su.tries };           // every ramp sets up and proves its own backdrop first
    if (!su.ok) { res.stop = abort ? 'aborted' : 'setup'; res.why = 'setup error: ' + su.why + ' (not a renderer limit)'; G.opts.blur = null; return; }
    const setup = rtime('setup'), warm = rtime('warm'), full = rtime('meas'), minM = rtime('minMeas');
    // time share: this ramp may use about 2x its fair share (most ramps stop early and give time back); the pass cap is hard
    const rem = Math.max(0, deadline - performance.now()), per = m => setup + warm + m;
    const allow = Math.max(per(minM) * 2, Math.min(RAMP.optimism * rem / left, rem - (left - 1) * per(minM) * 3));   // never more than leaves 3 minimal steps for each ramp still to come: every renderer gets every dimension
    let idxs = D.levels.map((_, i) => i), meas = full;
    if (allow < idxs.length * per(full)) meas = Math.max(minM, allow / idxs.length - setup - warm);
    if (allow < idxs.length * per(meas)) { const k = Math.max(3, Math.floor(allow / per(meas))); idxs = idxs.filter((_, j) => j === idxs.length - 1 || Math.floor(j * k / idxs.length) !== Math.floor((j - 1) * k / idxs.length)); }
    let keepPass = null, keepFail = null;
    for (let j = 0; j < idxs.length && !abort; j++) {
      const i = idxs[j], level = D.levels[i];
      if (res.steps.length && performance.now() + per(minM) > deadline) { res.stop = 'time'; res.why = 'suite time cap reached'; break; }
      Hud.sub2 = ` · ramp cap ${mmss(deadline - performance.now())} left`;
      Hud.set(K.label, `Ramp ${D.short} ${lvl(dim, level)}${D.unit && dim !== 'area' ? ' ' + D.unit : ''} · step ${j + 1}/${idxs.length} · run ${passNo}`);
      let a = await rampMeasure(key, dim, level, meas); if (a.aborted) break;
      if (a.fail && /^cannot draw/.test(a.fail)) {              // could be our setup (backdrop lost), not the renderer: rebuild the stage once and try again
        await clearStage(); const s2 = await rampSetup(key); if (abort) break;
        if (s2.ok) { a = await rampMeasure(key, dim, level, meas); if (a.aborted) break; }
        if (a.fail && /^cannot draw/.test(a.fail) && K.attr === 'webgl' && /backdrop|context|not ready|live DOM|covers/i.test(a.fail)) {
          res.stop = 'setup'; res.why = 'setup error at ' + lvl(dim, level) + ': ' + a.fail + ' (not a renderer limit)'; break;
        }
      }
      let row, L;
      if (a.fail) { row = a.seg ? stepRow(level, a.seg) : { l: level }; L = { lost: true, why: a.fail }; }
      else {
        row = stepRow(level, a.seg); L = stepLost(a.seg);
        if (L.lost) {                                          // repeat once so a one-off hitch does not end the ramp
          const first = [a.seg.fps, a.seg.p95, r2(100 * a.seg.over / a.seg.frames)], why1 = L.why;
          Hud.set(K.label, `Ramp ${D.short} ${lvl(dim, level)} · confirming the loss`);
          const b = await rampMeasure(key, dim, level, meas); if (b.aborted) break;
          if (b.fail) { row = b.seg ? stepRow(level, b.seg) : { l: level }; L = { lost: true, why: b.fail }; }
          else { row = stepRow(level, b.seg); L = stepLost(b.seg); if (!L.lost) row.note = 'one-off hitch rejected (first try: ' + why1 + ')'; }
          row.a = first;
        }
      }
      row.lost = L.lost; if (L.lost) row.why = L.why;
      res.steps.push(row);
      if (L.lost) { keepFail = row; res.stop = res.steps.length === 1 && /^(cannot draw|fell back)/.test(L.why) ? 'cannot' : 'lost'; res.why = L.why; break; }
      keepPass = row; res.max = level; res.maxIdx = i;
    }
    if (!res.stop) res.stop = abort ? 'aborted' : 'top';
    for (const r of res.steps) if (r !== keepPass && r !== keepFail) delete r.series;   // export size: raw series only for the last passing and the first failing step
    for (const r of res.steps) { if (!r.series) delete r.series; if (!r.gpu) delete r.gpu; if (!r.cpu) delete r.cpu; if (!r.loaf) delete r.loaf; if (!r.lt) delete r.lt; }
    G.opts.blur = null; Hud.sub2 = '';
  }
  async function runRampPass(keys, rep) {
    const deadline = performance.now() + rtime('pass'), list = RAMP.order.flatMap(d => keys.map(k => [k, d])), t0 = performance.now();
    for (let i = 0; i < list.length && !abort; i++) {
      const [k, d] = list[i];
      if (performance.now() >= deadline + 0.15 * rtime('pass') - per2()) { RAMPS.set(rampKey(k, d, rep), { r: k, dim: d, rep, unit: RAMP.dims[d].unit, levels: RAMP.dims[d].levels.slice(), max: null, maxIdx: -1, stop: 'time', why: 'suite time cap reached', steps: [] }); continue; }
      try { await rampRun(k, d, rep, deadline, list.length - i, rep + 1); }
      catch (e) { RAMPS.set(rampKey(k, d, rep), { r: k, dim: d, rep, unit: RAMP.dims[d].unit, levels: RAMP.dims[d].levels.slice(), max: null, maxIdx: -1, stop: 'cannot', why: 'error: ' + e.message, steps: [] }); }
      await teardownStage();
    }
    const unused = deadline - performance.now(); if (!abort && unused > 0) Hud.total -= unused;   // the HUD time left was planned with the cap
    return performance.now() - t0;
  }
  const per2 = () => rtime('setup') + rtime('warm') + rtime('minMeas');
  const estRamp = reps => reps * (rtime('pass') + 3000);

  /* ================================================================== automatic "can it see the page" check for WebGL (reads its own canvas) */
  function rowStats(gl, cv, x0, x1, y) {
    const k = cv.width / Math.max(1, cv.clientWidth), px = Math.max(0, Math.round(x0 * k)), w = Math.max(1, Math.round((x1 - x0) * k)), py = Math.max(0, cv.height - 1 - Math.round(y * k));
    const buf = new Uint8Array(w * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(px, py, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let amin = 255, amax = 0, lmin = 255, lmax = 0;
    for (let i = 0; i < w; i++) {
      const a = buf[i * 4 + 3]; if (a < amin) amin = a; if (a > amax) amax = a;
      if (a > 0) { const l = Math.min(255, (0.299 * buf[i * 4] + 0.587 * buf[i * 4 + 1] + 0.114 * buf[i * 4 + 2]) * 255 / a); if (l < lmin) lmin = l; if (l > lmax) lmax = l; }
    }
    return { w, a: [amin, amax], lum: lmax >= lmin ? [Math.round(lmin), Math.round(lmax)] : [0, 0] };
  }
  function judgePixels(m, live) {
    const inn = m.inside, out = m.outside, ir = inn.lum[1] - inn.lum[0], or = out.lum[1] - out.lum[0];
    const base = { how: 'readPixels', metrics: { insideAlphaMin: inn.a[0], insideContrast: ir, outsideAlphaMax: out.a[1], outsideContrast: or } };
    if (inn.a[0] < 250) return Object.assign(base, { status: 'fail', reason: 'nothing is drawn inside the glass panel (alpha ' + inn.a[0] + ')' });
    if (ir > 200) return Object.assign(base, { status: 'fail', reason: 'stripes behind the panel are not blurred (contrast ' + ir + ' of 255)' });
    if (live) { if (out.a[0] < 250 || or < 150) return Object.assign(base, { status: 'fail', reason: 'the live page is not visible around the glass (alpha ' + out.a[0] + ', contrast ' + or + ')' }); }
    else if (out.a[1] > 8) return Object.assign(base, { status: 'fail', reason: 'the canvas is not clear outside the glass (alpha ' + out.a[1] + ')' });
    return Object.assign(base, { status: 'ok', reason: 'glass drawn: panel opaque, stripes blurred (contrast ' + ir + ' of 255)' + (live ? ', live page sharp around it (contrast ' + or + ')' : ', canvas clear around it') });
  }
  /* g = a mounted WebGL glass surface over the stripes; reads the canvas row through the middle of the panel, inside and outside */
  async function pixelProbe(g, live) {
    const { W } = stageInfo, q = g.getBoundingClientRect(), cy = (q.top + q.bottom) / 2;
    const sy = scroll.scrollTop, k = Math.max(0, Math.round((cy + sy - 112) / BLK_H)), y = 112 + k * BLK_H - sy;   // the scroller starts at screen y 0 (the HUD covers its top); stripes sit 84..140 px into every 300 px block
    if (y < q.top + 24 || y > q.bottom - 24) return { status: 'cannot', how: 'readPixels', reason: 'the panel does not cover a stripe row' };
    const left = q.left - 26 - 14, right = W - 14 - (q.right + 26), o = left >= right ? [14, q.left - 26] : [q.right + 26, W - 14];
    const job = Pix.job = { res: null, last: null, fn: (gl, cv) => ({ inside: rowStats(gl, cv, q.left + 30, q.right - 30, y), outside: rowStats(gl, cv, o[0], o[1], y) }) };
    const h0 = g.style.height; let out = null;
    try {
      for (let i = 0; i < 45 && !abort; i++) {
        g.style.height = (q.height + (i & 1)) + 'px'; await frames(1);   // a 1 px change forces a new draw every frame
        if (job.res) { if (job.res.err) { out = { status: 'cannot', how: 'readPixels', reason: 'readPixels failed: ' + job.res.err }; break; } out = judgePixels(job.res, live); job.res = null; if (out.status === 'ok') break; }
      }
    } finally { Pix.job = null; g.style.height = h0; }
    return out || { status: 'cannot', how: 'readPixels', reason: 'WebGL drew no frame in 45 frames' };
  }
  async function verifyWebgl(key) {
    const K = KINDS[key];
    if (!K.ok()) return { status: 'cannot', how: 'api', reason: K.why() };
    stageOpen(K.mode, blocksFor(), false); attachBackdrop(key);
    chrome.replaceChildren(); items = [];
    const { W, top } = stageInfo, g = makeSurface('webgl', 'p0', 'Check'), sy = 112 + Math.max(0, Math.ceil((top + 60 - 112) / BLK_H)) * BLK_H;   // first stripe row below the HUD
    g.style.cssText = `left:${Math.round(W * 0.2)}px;top:${sy - 48}px;width:${Math.round(W * 0.6)}px;height:96px`; g.setAttribute('radius', '36'); chrome.append(g);
    const rd = await waitReady('webgl', 1, 4500, 'p');
    if (!rd.ok) return { status: 'cannot', how: 'api', reason: rd.reason };
    return pixelProbe(g, !!K.live);
  }
  async function runVerify(keys) {
    for (const k of keys.filter(x => KINDS[x].attr === 'webgl' && KINDS[x].ok())) {
      if (abort) return;
      Hud.set(KINDS[k].label, 'Checking that it really draws (reads its own pixels)');
      try { Visual.auto[k] = await verifyWebgl(k); } catch (e) { Visual.auto[k] = { status: 'cannot', how: 'readPixels', reason: 'check failed: ' + e.message }; }
      await teardownStage();
    }
  }

  /* ================================================================== full app: a busy, realistic app on every renderer
     Built from the glass-switch components only (glass-button / toggle / tabbar / toolbar / sheet / menu + plain <glass-surface>). The scene knows nothing
     about renderers: after building, every <glass-surface> (also inside the components' shadow roots) gets the renderer attribute.
     Honesty: after the run we count how many surfaces the wanted renderer really drew and how many fell back, and why. A WebGL fps is never
     credited to WebGL for surfaces that CSS drew. */
  const APP = {
    configs: [{ dom: 300, glass: 8 }, { dom: 1000, glass: 8 }, { dom: 3000, glass: 8 }, { dom: 1000, glass: 40 }, { dom: 1000, glass: 150 }, { dom: 1000, glass: 400 }],
    quick: [0, 3], timeline: 20000, speed: 6, quickSpeed: 7, cur: null, wallEl: null, quickRun: false,
  };
  const APPR = [                                              // renderers in the app test
    { id: 'css', label: 'CSS', base: 'css', attr: 'css' },
    { id: 'svg', label: 'SVG', base: 'svg', attr: 'svg' },
    { id: 'webgl-dom', label: 'WebGL, page not visible to it', base: 'webgl-declared', attr: 'webgl', note: 'what a browser without html-in-canvas gets: WebGL cannot see the page DOM, expect fallbacks' },
    { id: 'webgl-live', label: 'WebGL live DOM', base: 'webgl-live', attr: 'webgl', live: true },
    { id: 'webgl-wall', label: 'WebGL best case (wallpaper)', base: 'webgl-declared', attr: 'webgl', wall: true, note: 'BEST CASE: glass blurs a declared wallpaper image, not the list' },
  ];
  const appRenderers = () => APPR.filter(r => KINDS[r.base].ok());
  const APPS = [];                                            // results
  const deep = (root, fn) => { for (const el of root.querySelectorAll('*')) { fn(el); if (el.shadowRoot) deep(el.shadowRoot, fn); } };
  const appVerdict = r => (r.err ? 'not usable' : r.pct60 >= 90 ? 'smooth (60)' : r.pct30 >= 90 ? 'acceptable (30 to 60)' : 'not usable (<30)');
  function appCounts(attr) {
    let total = 0, visible = 0, drew = 0, drewVis = 0, settling = 0; const fell = {}, reasons = {};
    const sr = scroll.getBoundingClientRect();
    for (const s of G.surfaces) {
      total++; const q = s.getBoundingClientRect(), inS = scroll.contains(s), t0 = inS ? Math.max(0, sr.top) : 0, b0 = inS ? Math.min(innerHeight, sr.bottom) : innerHeight;
      const vis = q.width > 1 && q.height > 1 && q.bottom > t0 && q.top < b0 && q.right > 0 && q.left < innerWidth; if (vis) visible++;
      if (s._cur === attr && !s._fb) { drew++; if (vis) drewVis++; } else {
        fell[s._cur || 'none'] = (fell[s._cur || 'none'] || 0) + 1;
        let why = vis ? ((s._fb || 'not drawn').split(': ').slice(1).join(': ').slice(0, 70) || s._fb || 'not drawn') : 'off screen (no cost, not drawn)';
        const WR = vis && attr === 'webgl' && G.renderers.webgl;
        if (WR && WR.covers) {                                 // ask WebGL directly, right now: the exact cause, free of the 10-frame switch delay (slow frame rates delay the switch)
          try { if (WR.covers(s, q)) { why = 'WebGL covers it now, switch still pending (10-frame delay, slow frames)'; settling++; } else why = WR.coverReason || 'no declared backdrop under it'; } catch (e) { /* keep the recorded reason */ }
        }
        reasons[why] = (reasons[why] || 0) + 1;
      }
    }
    return { total, visible, drew, drewVis, settling, fell, reasons };
  }
  function buildApp(cfg, attr, wall) {
    const { W, top } = stageInfo, wide = W >= 800, base = wide ? 12 : 11, extra = Math.max(0, cfg.glass - base);
    const rows = Math.max(25, Math.min(900, Math.round((cfg.dom - 180 - extra * 6) / 7.6)));
    const types = ['<glass-toggle></glass-toggle>', '<glass-button>Open</glass-button>', '<glass-surface class="abadge" radius="capsule" variant="clear"><b>New</b></glass-surface>'];
    let h = '<div class="app-feed" data-glass-ignore style="padding-top:' + (top + 76) + 'px;' + (wide ? 'margin-left:236px' : '') + '"><div class="app-cards"><div class="acard" style="background:linear-gradient(135deg,#ff5f6d,#ffc371)"><glass-surface class="abadge" radius="capsule"><b>Hot</b></glass-surface>Today</div><div class="acard" style="background:linear-gradient(135deg,#36d1dc,#5b86e5)"><glass-surface class="abadge" radius="capsule"><b>New</b></glass-surface>Mix</div></div>';
    let g = 0;
    for (let i = 0; i < rows; i++) {
      const n = Math.floor((i + 1) * extra / rows) - Math.floor(i * extra / rows); let gl = '';
      for (let k = 0; k < n; k++) gl += types[(g++) % 3];
      h += `<div class="arow" data-i="${i}"><i class="av" style="background:hsl(${(i * 47) % 360} 70% 60%)"></i><div class="tx"><b>Contact ${i + 1}</b><span>Message preview text number ${i + 1}, a little longer than a line</span><small>${(i % 12) + 1}:${String(i % 60).padStart(2, '0')}</small></div><span class="cnt">${(i % 9) + 1}</span><button class="amini">Reply</button>${gl ? '<div class="gl">' + gl + '</div>' : ''}</div>`;
    }
    page.replaceChildren(); page.style.height = '';
    page.insertAdjacentHTML('beforeend', h + '</div>');
    chrome.innerHTML = `<div class="app-top" style="top:${top + 6}px"><glass-toolbar><glass-button round>&#8249;</glass-button><span class="grow"></span><glass-button round>+</glass-button><glass-menu><span slot="trigger">&#8943;</span><div>Share</div><div>Duplicate</div><div>Rename</div><div>Delete</div></glass-menu></glass-toolbar></div>
      <div class="app-bottom"><glass-tabbar selected="0"></glass-tabbar></div>
      ${wide ? `<glass-surface class="side" radius="28" style="top:${top + 76}px"><div class="si">Inbox</div><div class="si">Sent</div><div class="si">Drafts</div><div class="si">Archive</div></glass-surface>` : ''}
      <glass-surface class="toast" radius="22"><b>Saved</b> to your library</glass-surface>
      <glass-sheet detent="1"><div class="sheet-body"><h3>Sheet</h3><p>Some sheet content.</p><p>More content here.</p></div></glass-sheet>`;
    deep(chrome, el => { if (el.localName === 'glass-surface') el.setAttribute('renderer', attr); });
    deep(page, el => { if (el.localName === 'glass-surface') el.setAttribute('renderer', attr); });
    const A = { rows, toggles: [...page.querySelectorAll('glass-toggle')], buttons: [...page.querySelectorAll('glass-button')], rowEls: [...page.querySelectorAll('.arow')], tabbar: chrome.querySelector('glass-tabbar'), sheet: chrome.querySelector('glass-sheet'), menu: chrome.querySelector('glass-menu'),
      toast: chrome.querySelector('.toast'), ev: 0, counts: null, row: 0, toastSpring: null };
    A.toastSpring = new Spring(-90, { response: 0.45, damping: 0.8 }, y => { A.toast.style.transform = `translateY(${y}px)`; });
    A.toast.style.top = top + 8 + 'px'; A.toastSpring.snap(-120);
    const vis = list => list.filter(e => { const q = e.getBoundingClientRect(); return q.bottom > top && q.top < innerHeight; });
    const press = (b, ms) => { if (b.grow) { b.grow.to(1); setTimeout(() => b.grow.to(0), ms); } };
    const T = APP.timeline, ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
    let mS = -1; const maxS = () => (mS >= 0 ? mS : (mS = Math.max(0, scroll.scrollHeight - scroll.clientHeight)));
    const ev = [                                              // [timeline ms, action]: everything overlaps like in a real app
      [800, () => { A.tabbar.selected = 1; }], [2600, () => { A.tabbar.selected = 2; }], [6000, () => { A.tabbar.selected = 3; }], [9200, () => { A.tabbar.selected = 0; }], [14500, () => { A.tabbar.selected = 2; }], [17500, () => { A.tabbar.selected = 1; }],
      [2800, () => { A.sheet.open = true; A.sheet.detent = 1; }], [4300, () => { A.sheet.detent = 2; }], [5600, () => { A.sheet.detent = 0; }], [7200, () => { A.sheet.open = false; }],
      [8200, () => { A.menu.open = true; }], [9800, () => { A.menu.open = false; }], [15000, () => { A.menu.open = true; }], [16400, () => { A.menu.open = false; }],
      [4700, () => { A.toastSpring.to(0); }], [7700, () => { A.toastSpring.to(-120); }], [12500, () => { A.toastSpring.to(0); }], [15500, () => { A.toastSpring.to(-120); }],
    ];
    for (let k = 0; k < 14; k++) ev.push([1200 + k * 1200, () => { const v = vis(A.toggles); const t = v[k % Math.max(1, v.length)]; if (t) { t.grow.to(1); t.checked = !t.checked; setTimeout(() => t.grow.to(0), 120); } }]);
    for (let k = 0; k < 14; k++) ev.push([1700 + k * 1150, () => { const v = vis(A.buttons); const b = v[k % Math.max(1, v.length)]; if (b) press(b, 180); }]);
    for (let k = 0; k < 50; k++) ev.push([k * 400, () => { for (let j = 0; j < 6; j++) { const e = A.rowEls[(A.row++) % A.rowEls.length]; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); } }]);
    ev.sort((a, b) => a[0] - b[0]);
    A.step = tl => {                                          // tl = timeline ms
      const s1 = ease((tl - 200) / 9000) * maxS() * 0.8, s2 = ease((tl - 11000) / 7000) * maxS() * 0.5;
      scroll.scrollTop = tl < 11000 ? s1 : s1 - s2;
      while (A.ev < ev.length && ev[A.ev][0] <= tl) { try { ev[A.ev][1](); } catch (e) { G.error('app event', e); } A.ev++; }
      if (!A.counts && tl >= 7800) A.counts = appCounts(attr);   // sheet closing, menu about to open, toast out: a typical busy moment
    };
    return A;
  }
  function wallpaper() {
    const w = document.createElement('div'); w.id = 'appwall'; w.style.cssText = 'position:fixed;inset:0;z-index:0;background:linear-gradient(180deg,#2b2f7a,#7a3fa0 30%,#ee6a7b 60%,#ffe3a1)';
    document.body.append(w);
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
    [[0, '#2b2f7a'], [0.3, '#7a3fa0'], [0.6, '#ee6a7b'], [1, '#ffe3a1']].forEach(s => g.addColorStop(s[0], s[1])); c.fillStyle = g; c.fillRect(0, 0, 64, 256);
    G.backdrop.register(w, { type: 'image', src: cv.toDataURL('image/png') }); APP.wallEl = w; return w;
  }
  function appCleanup() {
    APP.cur = null; scroll.style.background = ''; scroll.style.top = scroll.style.bottom = '';
    if (APP.wallEl) { try { G.backdrop.unregister(APP.wallEl); } catch (e) { /* ignore */ } APP.wallEl.remove(); APP.wallEl = null; }
  }
  async function runAppConfig(R, cfg, idx, total, speed) {
    const K = KINDS[R.base], tag = `${idx}/${total} · ${cfg.dom} DOM · ${cfg.glass} glass`;
    Hud.set(R.label, 'Full app · ' + tag + ' · building');
    stageOpen('dom', 1, false); scroll.style.background = R.wall ? 'transparent' : '';
    const t0 = performance.now(); let A, rec, seg = null;
    try {
      A = APP.cur = buildApp(cfg, R.attr, R.wall);
      if (R.wall) { wallpaper(); scroll.style.top = stageInfo.top + 66 + 'px'; scroll.style.bottom = 92 + 'px'; }   // best case: the list scrolls BETWEEN the bars, so list glass never lies under bar glass
      if (R.live) GW.adoptLiveDom(scroll);
      await frames(2); await sleep(300); await frames(12);
      const nodes = (() => { let n = 0; deep(page, () => n++); deep(chrome, () => n++); return n; })(), setupMs = Math.round(performance.now() - t0);
      Hud.set(R.label, 'Full app · ' + tag);
      const warm = 300, dur = APP.timeline / speed - warm;
      A.speed = speed;
      rec = { r: R.id, label: R.label, dom: cfg.dom, glassWanted: cfg.glass, nodes, rows: A.rows, speed, timelineMs: APP.timeline, wall: !!R.wall, setupMs };
      try { seg = await runMotion('app', runMode(), { id: 0, kind: 'app', r: R.base, n: cfg.glass, s: 'app' }, dur, warm, true); } catch (e) { rec.err = 'error: ' + e.message; }
    } finally {
      if (!rec) rec = { r: R.id, label: R.label, dom: cfg.dom, glassWanted: cfg.glass, err: 'error while building the app' };
    }
    const cnt = (A && A.counts) || appCounts(R.attr);
    Object.assign(rec, { glass: cnt.total, glassVisible: cnt.visible, drew: cnt.drew, drewVisible: cnt.drewVis, coverPending: cnt.settling, fell: cnt.fell, reasons: cnt.reasons });
    if (seg) {
      const s = seg.series || [], n = s.length, ok60 = s.filter(x => x <= 20).length, ok30 = s.filter(x => x <= 36.7).length;
      let worst = null; for (let i = 0, j = 0, sum = 0; i < n; i++) { sum += s[i]; while (sum - s[j] >= 1000) sum -= s[j++]; if (sum >= 1000) { const f = (i - j + 1) * 1000 / sum; if (worst == null || f < worst) worst = f; } }
      Object.assign(rec, { frames: seg.frames, fps: seg.fps, p50: seg.p50, p95: seg.p95, p99: seg.p99, max: seg.max, pct60: r2(100 * ok60 / n), pct30: r2(100 * ok30 / n), worst1s: worst == null ? seg.fps : r2(worst), cpu: seg.cpu, gpu: seg.gpu, loaf: seg.loaf, lt: seg.lt });
      if (seg.frames < 12) rec.note = 'only ' + seg.frames + ' frames in the run: too few for a firm number';
      if (seg.lost) { rec.lost = true; rec.err = 'WebGL context lost during the test: result invalid'; ev('webgl-context-lost-app', { r: R.id }); }
    } else if (!rec.err) rec.err = abort ? 'aborted' : 'no data';
    rec.verdict = appVerdict(rec); APPS.push(rec);
    appCleanup();
    return rec;
  }
  async function runAppSuite(quick) {
    const rs = appRenderers(), cfgs = (quick ? APP.quick : APP.configs.map((_, i) => i)).map(i => APP.configs[i]), speed = quick ? APP.quickSpeed : APP.speed;
    const total = rs.length * cfgs.length, dead = new Set(); let idx = 0;
    APPS.length = 0; APP.quickRun = !!quick;
    for (const cfg of cfgs) for (const R of rs) {
      idx++; if (abort) return;
      if (dead.has(R.id)) continue;
      try { const rec = await runAppConfig(R, cfg, idx, total, speed); if (rec.lost) dead.add(R.id); }
      catch (e) { APPS.push({ r: R.id, label: R.label, dom: cfg.dom, glassWanted: cfg.glass, err: 'error: ' + e.message, verdict: 'not usable' }); }
      appCleanup(); await teardownStage();
    }
  }
  async function appPreview(i, id, tl) {                      // test aid: build the scene, jump the script to tl ms, leave it standing (no measuring)
    const R = APPR.find(r => r.id === id), cfg = APP.configs[i]; if (!R || !cfg) return null;
    Visual.unmount(); body.classList.add('stage'); stageOpen('dom', 1, false); scroll.style.background = R.wall ? 'transparent' : '';
    const A = APP.cur = buildApp(cfg, R.attr, R.wall); A.speed = 1;
    if (R.wall) wallpaper(); if (R.live) GW.adoptLiveDom(scroll);
    await frames(15); A.step(tl || 0); await frames(25);
    return { counts: appCounts(R.attr) };
  }
  const appPreviewEnd = async () => { appCleanup(); await teardownStage(); };
  const estApp = quick => appRenderers().length * (quick ? APP.quick.length : APP.configs.length) * (APP.timeline / (quick ? APP.quickSpeed : APP.speed) + 2500);

  /* opt: { reps (fixed matrix repeats), ramp: [method keys], rampReps, verify: [method keys], verifyOnly, app: 'full' | 'quick' } */
  async function runPlan(plan, opt = {}) {
    if (running) return;
    if (document.hidden) { setStatus('This tab is hidden. Bring it to the front and press again.', 'bad'); return; }
    if (!plan.length && !(opt.ramp && opt.ramp.length) && !opt.verifyOnly && !opt.app) { setStatus('Nothing to run: no method is available or selected.', 'bad'); return; }
    running = true; abort = false; warnMsg = ''; evOn = true; Awake.start();
    setButtons(); Visual.unmount(); Obs.start();
    G.opts.opaque = G.opts.contrast = false;                  // real glass even when the OS asks for reduced transparency
    const t0 = performance.now(), reps = Math.max(1, opt.reps || 1), rkeys = opt.ramp || [], rreps = Math.max(1, opt.rampReps || 1);
    const vkeys = opt.verify || [...new Set(plan.map(p => p[0]).concat(rkeys))], total = plan.length * reps;
    setStatus('Running... keep this tab in front and do not touch the screen.', 'warn');
    body.classList.toggle('hudoff', hudOff());
    const passWas = RAMP.t.pass;
    if (opt.budget && !FAST) RAMP.t.pass = Math.max(80000, Math.min(150000, rkeys.length * 40000));   // run-all: the ramp share grows with the number of renderers
    const rampReps0 = opt.budget ? 1 : rreps;                 // with a time budget only run 1 is planned; run 2+ follow only if time is left
    const est = reps * plan.reduce((a, p) => a + (p[2] === 'calib' ? estCalib() : p[2] === 'gpucal' ? estCalib() / 3 : estConfig()), 0) + (rkeys.length ? estRamp(rampReps0) : 0) + (opt.app ? estApp(opt.app === 'quick') : 0) + vkeys.length * 4000;
    const want = { verify: vkeys.length > 0, matrix: plan.length > 0, ramp: rkeys.length > 0, app: !!opt.app };
    SECTIONS = {}; for (const n in want) SECTIONS[n] = want[n] ? { ran: false, why: 'not reached: the run stopped or ran out of time' } : { ran: false, why: 'not requested in this run' };
    const done = (n, note) => { SECTIONS[n] = Object.assign({ ran: true }, note ? { note } : {}); };
    try {
      body.classList.add('stage'); Hud.start(est + 1500); Hud.set('Getting ready', 'measuring the screen refresh'); await frames(3);
      setRefresh(await measureRefresh());
      Hud.start(est + 500);
      await runVerify(vkeys); if (want.verify && !abort) done('verify');
      if (!opt.verifyOnly) {
        for (let rep = 0; rep < reps && !abort; rep++) {
          for (let i = 0; i < plan.length && !abort; i++) {
            const [key, n, what] = plan[i], idx = rep * plan.length + i + 1;
            if (rep && what) continue;                           // calibrations run once
            try { if (what === 'calib') await runCalib(key, idx, total); else if (what === 'gpucal') await runGpuCalib(key, idx, total); else await runConfig(key, n, idx, total, rep); }
            catch (e) { store({ id: ++segId, kind: 'run', r: key, n, s: 'idle', rep, ok: false, note: 'error: ' + e.message }); }
            await teardownStage();
          }
        }
        if (want.matrix && !abort) done('matrix');
        if (rkeys.length && !abort) { await runRampPass(rkeys, 0); if (!abort) done('ramp', rreps > 1 ? 'run 1 of ' + rreps : ''); }
        if (opt.app && !abort) { await runAppSuite(opt.app === 'quick'); if (!abort) done('app'); }
        for (let rep = 1; rkeys.length && rep < rreps && !abort; rep++) {   // optional repeats: dropped first when time is short (never a renderer)
          if (opt.budget && performance.now() - t0 + rtime('pass') + 3000 > opt.budget) { SECTIONS.ramp.note = `run ${rep + 1} of ${rreps} not run: time budget (${mmss(opt.budget)}) would be exceeded`; break; }
          Hud.total += rtime('pass') + 3000; await runRampPass(rkeys, rep); if (!abort) SECTIONS.ramp.note = `${rep + 1} of ${rreps} runs`;
        }
      }
    } finally {
      RAMP.t.pass = passWas;
      for (const n in SECTIONS) if (!SECTIONS[n].ran && want[n] && abort) { SECTIONS[n].why = warnMsg || 'run stopped before this part'; if ((n === 'ramp' && RAMPS.size) || (n === 'matrix' && RES.size) || (n === 'app' && APPS.length)) SECTIONS[n].partial = true; }
      appCleanup();
      try { await teardownStage(); } catch (e) { /* ignore */ }
      G.opts.blur = null; G.prof = null; Gpu.stop();
      if (document.hidden && !abort) abort = true;
      running = false; evOn = false; Hud.stop(); Obs.stop(); Awake.stop(); body.classList.remove('hudoff');
      renderEnv(); Visual.mount(); exportNow(); renderResults(); setButtons();
    }
    const secs = Math.round((performance.now() - t0) / 1000);
    if (abort) setStatus(warnMsg || 'Stopped. Partial results are kept below.', 'warn');
    else if (opt.verifyOnly) setStatus('Pixel check done. See part 2.', 'good');
    else setStatus(`Done in ${secs} s. Sending the results now. If that fails, press DOWNLOAD.`, 'good');
    if ((RES.size || RAMPS.size || APPS.length) && !opt.verifyOnly) { $('#summary').scrollIntoView({ block: 'start' }); sendResults(); }
  }
  const selected = () => KEYS.filter(k => { const c = document.querySelector(`#chips input[value="${k}"]`); return KINDS[k].ok() && c && c.checked; });
  const needGpuCal = k => KINDS[k].attr === 'webgl' && !(ENV.gpuTimer && ENV.gpuTimer.supported);
  const planFull = keys => keys.flatMap(k => COUNTS.map(n => [k, n]).concat(wantCost() ? [[k, 4, 'calib']] : []).concat(needGpuCal(k) ? [[k, 12, 'gpucal']] : []));
  const numOpt = (id, d) => { const e = $(id); return e ? Math.max(1, Math.min(3, parseInt(e.value, 10) || d)) : d; };
  const runOpts = ramp => ({ reps: numOpt('#reps-m', 1), ramp: ramp ? selected() : null, rampReps: numOpt('#reps-r', 2) });

  /* ================================================================== playground + demo (shared scene) */
  const Scene = { active: false, mode: 'play', key: null, auto: false, recOn: false, switching: false, parts: null, prev: null, auto0: 0, next: null, demo: null, raf: 0, phase0: 0, drag: null, rs: null };
  const sceneKeys = () => KEYS.filter(k => KINDS[k].ok());
  const demoKeys = () => ['css', 'svg', KINDS['webgl-live'].ok() ? 'webgl-live' : 'webgl-declared'].filter(k => KINDS[k].ok());
  function buildScene(attr) {
    chrome.replaceChildren(); items = [];
    const { W, H, top } = stageInfo, barW = Math.min(W - 24, 420), barH = 64, barX = (W - barW) / 2, barY = innerHeight - barH - 14 - SAFE.b;
    const bandY = top + H * 0.03, bandH = H * 0.36, P = { floats: [] };
    for (let i = 0; i < 2; i++) {
      const cell = { x: i * W / 2, y: bandY, w: W / 2, h: bandH }, base = [cell.x + cell.w * 0.1, bandY + bandH * 0.15, cell.w * 0.8, bandH * 0.7];
      const g = makeSurface(attr, 'd-f' + i, 'Drag me'); g.classList.add('live', 'drag'); chrome.append(g);
      P.floats.push({ g, p: { cell, base, rnd: mulberry32(2000 + i), seed: 2000 + i }, springs: boxSprings(g, base) });
    }
    const sb = barY - 12, closedH = 56, openH = Math.max(90, Math.min(320, sb - (top + H * 0.43)));
    const sheet = makeSurface(attr, 'd-sheet', ''); sheet.setAttribute('radius', '32'); sheet.classList.add('live'); sheet.firstChild.replaceWith(mk('div', 'grab')); sheet.append(mk('span', 'lab sheet-lab', 'Sheet. Tap to open or close.'));
    const sBase = [12, sb - closedH, W - 24, closedH]; chrome.append(sheet);
    P.sheet = { g: sheet, springs: boxSprings(sheet, sBase), open: false, closed: [sb - closedH, closedH], opened: [sb - openH, openH] };
    const bar = makeSurface(attr, 'd-bar', ''); bar.setAttribute('radius', 'capsule'); bar.classList.add('live'); bar.firstChild.remove();
    const tabW = (barW - 12) / 3;
    bar.innerHTML = '<div class="tabs"><glass-surface id="d-pill" radius="capsule" variant="clear" tint="255,255,255,.3" renderer="' + attr + '" style="position:absolute;top:6px;height:52px"></glass-surface><span class="tab">Home</span><span class="tab">Search</span><span class="tab">Library</span></div>';
    const pill = bar.querySelector('#d-pill'); pill.style.width = tabW + 'px';
    Object.assign(bar.style, { left: barX + 'px', top: barY + 'px', width: barW + 'px', height: barH + 'px' }); chrome.append(bar);
    const ps = new Spring(6, { response: 0.45, damping: 0.8 }, x => { pill.style.left = x + 'px'; }); pill.style.left = '6px';
    P.bar = { g: bar, barX }; P.pill = { g: pill, spring: ps, tabW, i: 0 };
    return P;
  }
  function setTab(i) { const p = Scene.parts && Scene.parts.pill; if (!p) return; p.i = i; p.spring.to(6 + i * p.tabW); }
  function toggleSheet() {
    const sh = Scene.parts && Scene.parts.sheet; if (!sh) return; sh.open = !sh.open; const t = sh.open ? sh.opened : sh.closed;
    sh.springs[1].to(t[0]); sh.springs[3].to(t[1]);
  }
  function sceneHud(sub) {
    const K = KINDS[Scene.key];
    Hud.set(K ? K.label : '-', sub != null ? sub : Scene.demo ? `Demo ${Scene.demo.i + 1}/${Scene.demo.keys.length}` : (Scene.recOn ? 'RECORDING' : 'Playground, not recording'));
    const rec = $('#h-rec'); if (rec) { rec.textContent = Scene.recOn ? 'Stop + save' : 'Start recording'; rec.classList.toggle('on', Scene.recOn); }
    const au = $('#h-auto'); if (au) au.setAttribute('aria-pressed', String(Scene.auto));
    document.querySelectorAll('#h-ctl [data-sw]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sw === Scene.key)));
  }
  const segMeta = () => ({ id: ++segId, kind: Scene.mode === 'demo' ? 'demo' : 'manual', r: Scene.key, n: 5, s: Scene.mode === 'demo' ? 'demo' : 'manual', ok: !!(Scene.rs && Scene.rs.ok), note: Scene.rs && !Scene.rs.ok ? Scene.rs.reason : '' });
  function startRec() { if (Scene.recOn) return; Scene.recOn = true; recBegin(segMeta()); ev('rec-start', { r: Scene.key }); sceneHud(); }
  function endRec() {
    if (!Scene.recOn) return null; Scene.recOn = false; ev('rec-stop', { r: Scene.key });
    const seg = recEnd(); if (seg) { MANUAL.push(seg); } return seg;
  }
  async function sceneSwitch(key) {
    if (Scene.switching) return; Scene.switching = true;
    const wasRec = Scene.recOn; endRec();
    const K = KINDS[key], st = scroll.scrollTop;
    sceneHud('switching...'); Scene.key = key; ev('renderer-switch', { r: key });
    await clearStage();
    if (!Scene.active) return;
    stageOpen(K.mode, blocksFor(), true); scroll.scrollTop = st; attachBackdrop(key);
    Scene.parts = buildScene(K.attr); Scene.next = { f: [0, 450], pill: 1000, sheet: 2500 }; Scene.auto0 = performance.now();
    Scene.rs = await waitReady(K.attr, 5, 4500, 'd');
    if (!Scene.active) return;
    T.fb = Scene.rs.ok ? 0 : 1;
    if (wasRec) { Scene.recOn = true; recBegin(segMeta()); }
    Scene.phase0 = performance.now(); Scene.prev = null; Scene.switching = false;
    sceneHud(Scene.rs.ok ? null : 'CANNOT DRAW HERE: ' + Scene.rs.reason);
  }
  function sceneMotion(ts) {
    const P = Scene.parts; if (!P) return;
    const el = ts - Scene.auto0, A = Scene.next, R = Math.max(1, stageInfo.blocks * BLK_H - innerHeight);
    const s = el * 0.35, m = s % (2 * R); scroll.scrollTop = m < R ? m : 2 * R - m;
    for (let i = 0; i < 2; i++) if (el >= A.f[i] && !(Scene.drag && Scene.drag.i === i)) { A.f[i] = el + 900; const t = targetFor(P.floats[i].p), sp = P.floats[i].springs; sp[0].to(t[0]); sp[1].to(t[1]); sp[2].to(t[2]); sp[3].to(t[3]); }
    if (el >= A.pill) { A.pill = el + 1500; setTab((P.pill.i + 1) % 3); }
    if (el >= A.sheet) { A.sheet = el + 4000; toggleSheet(); }
  }
  function sceneFrame(ts) {
    if (!Scene.active) return;
    Scene.raf = requestAnimationFrame(sceneFrame);
    if (Scene.switching || document.hidden) { Scene.prev = null; return; }
    const p = Scene.prev; Scene.prev = ts;
    if (p !== null) {
      const dt = ts - p; if (!hudOff()) Hud.frame(dt);
      if (Scene.recOn) { const b = performance.now() - ts; recPush(dt, b > 0 ? b : 0, tagWord()); }
    }
    if (Scene.auto) { T.auto = 1; sceneMotion(ts); } else T.auto = 0;
    if (Scene.demo && ts - Scene.phase0 > Scene.demo.per) demoNext();
  }
  async function demoNext() {
    const d = Scene.demo; if (Scene.switching) return;
    if (d.i + 1 >= d.keys.length) { closeScene(); return; }
    d.i++; await sceneSwitch(d.keys[d.i]);
  }
  async function openScene(mode) {
    if (running || Live.active || Scene.active) return;
    const keys = sceneKeys(); if (!keys.length) { setStatus('No glass method works in this browser.', 'bad'); return; }
    if (document.hidden) { setStatus('This tab is hidden. Bring it to the front and press again.', 'bad'); return; }
    running = true; abort = false; evOn = true; Scene.active = true; Scene.mode = mode; Scene.auto = mode === 'demo'; Scene.recOn = false; Scene.switching = true; Scene.parts = null; Awake.start();
    setButtons(); Visual.unmount(); Obs.start(); G.opts.opaque = G.opts.contrast = false;
    body.classList.toggle('hudoff', hudOff()); body.classList.add('scene', mode === 'demo' ? 'scene-demo' : 'scene-play');
    const dk = demoKeys(); Scene.demo = mode === 'demo' ? { keys: dk, i: 0, per: Math.min(20000, 56000 / Math.max(1, dk.length)) } : null;
    Hud.start(mode === 'demo' ? dk.length * (Scene.demo.per + 1500) : 0, mode === 'demo'); Hud.set('Getting ready', 'measuring the screen refresh');
    body.classList.add('stage'); await frames(3);
    setRefresh(await measureRefresh()); Hud.start(Hud.total, mode === 'demo');
    Scene.switching = false;
    const first = mode === 'demo' ? dk[0] : keys[0];
    await sceneSwitch(first);
    if (mode === 'demo') startRec();
    Scene.prev = null; Scene.raf = requestAnimationFrame(sceneFrame);
    window.addEventListener('resize', onSceneResize);
  }
  let rzTimer = 0;
  function onSceneResize() { clearTimeout(rzTimer); rzTimer = setTimeout(() => { if (Scene.active && !Scene.switching && Scene.key) sceneSwitch(Scene.key); }, 500); }
  async function closeScene() {
    if (!Scene.active) return; Scene.active = false; Scene.switching = true; cancelAnimationFrame(Scene.raf); window.removeEventListener('resize', onSceneResize);
    const seg = endRec(); const demo = Scene.mode === 'demo';
    await teardownStage();
    body.classList.remove('scene', 'scene-demo', 'scene-play', 'hudoff'); Scene.parts = null; Scene.drag = null; Scene.demo = null;
    running = false; evOn = false; Hud.stop(); Obs.stop(); Awake.stop(); $('#hud-btn').textContent = 'Stop';
    Visual.mount(); if (MANUAL.length) exportNow(); renderResults(); setButtons();
    if (MANUAL.length) setStatus((demo ? 'Demo finished. ' : seg ? 'Recording saved. ' : '') + 'Press DOWNLOAD or SHARE to send the file.', 'good'); else setStatus('Closed. Nothing was recorded.', '');
    if (MANUAL.length) $('#summary').scrollIntoView({ block: 'start' });
  }
  function bindSceneInput() {
    chrome.addEventListener('pointerdown', e => {
      if (!Scene.active || !Scene.parts) return;
      const g = e.target.closest && e.target.closest('.drag'); if (!g) return;
      const i = g.id === 'd-f0' ? 0 : 1, f = Scene.parts.floats[i];
      Scene.drag = { i, ox: e.clientX - f.springs[0].x, oy: e.clientY - f.springs[1].y, id: e.pointerId }; try { g.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      e.preventDefault();
    });
    chrome.addEventListener('pointermove', e => {
      const d = Scene.drag; if (!d) return; const f = Scene.parts.floats[d.i], sp = f.springs;
      sp[0].to(Math.max(0, Math.min(stageInfo.W - sp[2].x, e.clientX - d.ox))); sp[1].to(Math.max(stageInfo.top, Math.min(innerHeight - sp[3].x, e.clientY - d.oy)));
    });
    const up = () => { Scene.drag = null; };
    chrome.addEventListener('pointerup', up); chrome.addEventListener('pointercancel', up);
    chrome.addEventListener('click', e => {
      if (!Scene.active || !Scene.parts) return;
      const g = e.target.closest && e.target.closest('.live'); if (!g) return;
      if (g.id === 'd-sheet') toggleSheet();
      else if (g.id === 'd-bar' || g.closest('#d-bar')) { const p = Scene.parts.pill, x = e.clientX - Scene.parts.bar.barX - 6; setTab(Math.max(0, Math.min(2, Math.floor(x / p.tabW)))); }
    });
    $('#h-ctl').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b || !Scene.active) return;
      if (b.dataset.sw) { if (b.dataset.sw !== Scene.key) await sceneSwitch(b.dataset.sw); }
      else if (b.id === 'h-auto') { Scene.auto = !Scene.auto; Scene.auto0 = performance.now(); Scene.next = { f: [0, 450], pill: 1000, sheet: 2500 }; ev('auto-motion', { on: Scene.auto }); sceneHud(); }
      else if (b.id === 'h-rec') {
        if (Scene.recOn) { endRec(); exportNow(); sceneHud('Saved. Sending... Press Close, then check SEND RESULTS.'); sendResults(); } else startRec();
      }
    });
  }

  /* ================================================================== export, download, share, keep last */
  let LAST = null;                                            // { name, text }
  const LS_KEY = 'glass-bench.export.v2', LS_NAME = 'glass-bench.export.v2.name';
  const idb = {
    open() { return new Promise((res, rej) => { const r = indexedDB.open('glass-bench', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    async put(k, v) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); },
    async get(k) { const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
    async del(k) { const db = await this.open(); return new Promise(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = res; }); },
  };
  async function keepLast() {
    if (!LAST) return;
    try { localStorage.setItem(LS_KEY, LAST.text); localStorage.setItem(LS_NAME, LAST.name); try { await idb.del('last'); } catch (e) { /* ignore */ } return; } catch (e) { /* too big or blocked: try IndexedDB */ }
    try { localStorage.removeItem(LS_KEY); await idb.put('last', { name: LAST.name, text: LAST.text }); } catch (e) { setStatus('Could not keep a copy in this browser. Download the file now.', 'warn'); }
  }
  async function loadLast() {
    try { const t = localStorage.getItem(LS_KEY); if (t) return { name: localStorage.getItem(LS_NAME) || 'glass-bench.json', text: t }; } catch (e) { /* ignore */ }
    try { const o = await idb.get('last'); if (o && o.text) return o; } catch (e) { /* ignore */ }
    return null;
  }
  const fileName = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `glass-bench_${deviceShort()}_${browserShort()}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`; };
  function buildExport() {
    const segs = [...RES.values()].concat(MANUAL).map(r => { const o = {}; for (const k in r) if (r[k] !== '' && r[k] != null) o[k] = r[k]; return o; });
    return {
      fmt: 'glass-bench', ver: 3, when: new Date().toISOString(), refreshMs: r2(REF.ms), env: ENV,
      settings: {
        hudOff: hudOff(), instrumentCost: wantCost(), longer: TIMING.mult > 1, fast: FAST, reps: { matrix: numOpt('#reps-m', 1), ramp: numOpt('#reps-r', 2) },
        timingMs: { warm: TIMING.warm * TIMING.mult, idle: TIMING.idle * TIMING.mult, scroll: TIMING.scroll * TIMING.mult, anim: TIMING.anim * TIMING.mult, calib: TIMING.calib * TIMING.mult }, scrollPxPerS: SPEED,
        ramp: { lost: 'p95 > ' + RAMP.lostP95 + 'x refresh or > ' + RAMP.lostDrop * 100 + '% frames over ' + RAMP.lostP95 + 'x refresh, confirmed by one repeat', passCapMs: rtime('pass'), warmMs: rtime('warm'), measMs: rtime('meas'), minMeasMs: rtime('minMeas'), minFrames: RAMP.t.minFrames, dims: Object.fromEntries(RAMP.order.map(d => [d, { levels: RAMP.dims[d].levels, unit: RAMP.dims[d].unit, note: RAMP.dims[d].note }])) },
      },
      keys: 'ms values; over = frames > 1.5x refresh; busy = [mean,p95] script ms before the bench callback in a frame; loaf/lt = [count,total ms,max ms]; cpu = [Glass loop ms/frame, bench callback ms/frame, Glass loop max ms]; gpu = GPU ms per WebGL draw; series = frame times in ms (0.1); tags = [[frameIndex,bits]] bits 1 pointer,2 scrolled,4 fallback,8 ctx lost,16 visibility,32 auto motion; ramp steps: l = level, drop = % of frames over 1.5x refresh',
      visual: Visual.json(), headroom: { gpuTimer: ENV.gpuTimer, gpuApprox: GPUCAL, longFrames: { loaf: obsTypes.includes('long-animation-frame'), longtask: obsTypes.includes('longtask') } },
      sections: SECTIONS, overhead: OVERHEAD, events: EVENTS, ramp: [...RAMPS.values()], app: APPS.length ? { preset: APP.quickRun ? 'quick' : 'full', timelineMs: APP.timeline, speedFull: APP.speed, speedQuick: APP.quickSpeed, scene: 'glass-button, glass-toggle, glass-tabbar, glass-toolbar, glass-menu, glass-sheet, plain glass-surface (badges, side panel, toast) over a feed of rows', results: APPS } : null, segments: segs,
    };
  }
  const newRunId = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); let r = ''; for (let i = 0; i < 4; i++) r += 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]; return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${r}`; };
  function exportNow(keepId) { const text = JSON.stringify(buildExport()), id = keepId && LAST && LAST.runId; LAST = { name: fileName(), text, runId: id || newRunId() }; $('#json').value = text; keepLast(); setButtons(); }
  function restoreFrom(text) {
    const o = JSON.parse(text); if (!o || o.fmt !== 'glass-bench' || !Array.isArray(o.segments)) return null;
    RES.clear(); MANUAL.length = 0; RAMPS.clear(); APPS.length = 0; SECTIONS = o.sections || {};
    if (o.app && Array.isArray(o.app.results)) { o.app.results.forEach(r => APPS.push(r)); APP.quickRun = o.app.preset === 'quick'; }
    o.segments.forEach(s => { if (s.kind === 'run') { store(s); segId = Math.max(segId, s.id || 0); } else { MANUAL.push(s); segId = Math.max(segId, s.id || 0); } });
    OVERHEAD = o.overhead || {}; (o.events || []).forEach(e => EVENTS.push(e));
    (o.ramp || []).forEach(r => RAMPS.set(rampKey(r.r, r.dim, r.rep), r));
    GPUCAL = (o.headroom && o.headroom.gpuApprox) || {};
    if (o.visual) for (const k in o.visual) {
      const v = o.visual[k], h = v.human || ({ right: 'yes', wrong: 'wrong', nothing: 'no' }[v.owner]);
      if (h) Visual.human[k] = h;
      if (v.how === 'human' && v.status === 'ok') Visual.attached[k] = true;
      if (v.how === 'readPixels') Visual.auto[k] = { status: v.status === 'disputed' ? 'ok' : v.status, how: v.how, reason: v.reason, metrics: v.metrics };
    }
    return o;
  }
  /* ---- hand the file over: link download, then share sheet, then new tab, then the text box. Each step runs inside the tap. */
  const dlNote = t => { $('#dlnote').textContent = t; };
  const kb = n => Math.round(n / 1024) + ' KB';
  function anchorDownload() {
    const a = document.createElement('a');
    if (!('download' in a)) return false;
    const url = URL.createObjectURL(new Blob([LAST.text], { type: 'application/json' }));
    a.href = url; a.download = LAST.name; a.rel = 'noopener'; a.style.display = 'none';
    body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  async function shareFile() {                                // true = shared, false = not possible, throws AbortError when cancelled
    if (!navigator.share || !window.File) return false;
    const file = new File([LAST.text], LAST.name, { type: 'application/json' });
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return false;
    await navigator.share({ files: [file], title: 'Glass benchmark' });
    return true;
  }
  function openTab() {
    const url = URL.createObjectURL(new Blob([LAST.text], { type: 'application/json' }));
    const w = window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return !!w;
  }
  function showText(why) {
    const ta = $('#json'); $('#raw').open = true; ta.value = LAST.text; ta.focus(); ta.select(); try { ta.setSelectionRange(0, LAST.text.length); } catch (e) { /* ignore */ }
    setStatus(why + ' The text is selected in the box below.', 'warn'); dlNote('Method used: text box (select and copy by hand).'); ta.scrollIntoView({ block: 'center' });
  }
  async function download() {
    if (!LAST) return;
    try { if (anchorDownload()) { dlNote('Method used: file download link (Blob). If no file appears in Downloads, press SHARE FILE or OPEN IN NEW TAB.'); setStatus('Saved ' + LAST.name + '. On a phone it goes to Downloads or Files.', 'good'); return; } } catch (e) { /* next */ }
    await tryShare(true);
  }
  async function tryShare(chain) {
    try { if (await shareFile()) { dlNote('Method used: share sheet (file).'); setStatus('Shared ' + LAST.name + '.', 'good'); return; } }
    catch (e) { if (e && e.name === 'AbortError') { dlNote('Share cancelled.'); return; } }
    if (chain) openTabFlow(); else { dlNote('Share of a file is not available here.'); setStatus('Share is not available here. Try OPEN IN NEW TAB or SEND RESULTS.', 'warn'); }
  }
  function openTabFlow() {
    let ok = false; try { ok = openTab(); } catch (e) { /* next */ }
    if (ok) { dlNote('Method used: opened in a new tab (save from there, or select all and copy).'); setStatus('Opened the JSON in a new tab.', 'good'); } else showText('A new tab was blocked.');
  }
  async function copyJson() {
    if (!LAST) return; const txt = LAST.text, ta = $('#json'), big = txt.length > 100000;
    const note = big ? ' It is large (' + kb(txt.length) + '): copy may be cut off on phones. Prefer SEND RESULTS or DOWNLOAD.' : ' Now paste it back to us.';
    const pp = document.permissionsPolicy || document.featurePolicy, allowed = !pp || !pp.allowsFeature || pp.allowsFeature('clipboard-write');   // avoid a console violation in frames that block it
    try { if (allowed) { await navigator.clipboard.writeText(txt); setStatus('Copied.' + note, big ? 'warn' : 'good'); return; } } catch (e) { /* fall back below */ }
    $('#raw').open = true; ta.value = txt; ta.readOnly = false; ta.focus(); ta.select(); try { ta.setSelectionRange(0, txt.length); } catch (e) { /* ignore */ }
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
    setStatus(ok ? 'Copied.' + note : 'Copy was blocked. The text is selected in the box below: copy it by hand.' + (big ? ' It is large: copy may be cut off on phones.' : ''), ok && !big ? 'good' : 'warn');
    ta.scrollIntoView({ block: 'center' });
  }
  $('#copy').addEventListener('click', copyJson);
  $('#share').addEventListener('click', () => { if (LAST) tryShare(false); });
  $('#opentab').addEventListener('click', () => { if (LAST) openTabFlow(); });
  $('#download').addEventListener('click', download);

  /* ---- upload to the artifacts server store (window.pa.data) */
  const CHUNK_BYTES = 48 * 1024, FULL_LIMIT = 150 * 1024, WRITE_GAP = 1100, BRIDGE_FIRST_MS = 6000, BRIDGE_MS = 20000;
  /* pa.data.set with a timeout: in-app / non-Safari iOS browsers can leave the storage bridge unanswered ("WKWebView API client did not respond"), which would hang forever */
  function paSet(key, val, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { const e = new Error('the storage bridge did not answer within ' + Math.round(ms / 1000) + ' s'); e.bridge = true; reject(e); }, ms);
      let p; try { p = pa.data.set(key, val); } catch (e) { clearTimeout(t); e.bridge = true; return reject(e); }
      Promise.resolve(p).then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); if (e && /did not respond|post message|bridge|webkit/i.test(String(e.message || e))) e.bridge = true; reject(e); });
    });
  }
  const enc = new TextEncoder();
  const jsonBytes = s => enc.encode(JSON.stringify(s)).length;
  function splitText(text) {                                  // pieces whose JSON-encoded size is <= CHUNK_BYTES
    const out = []; let i = 0;
    while (i < text.length) {
      let n = Math.min(CHUNK_BYTES, text.length - i), piece = text.slice(i, i + n);
      while (jsonBytes(piece) > CHUNK_BYTES) { n = Math.floor(n * (CHUNK_BYTES / jsonBytes(piece)) * 0.98) || 1; piece = text.slice(i, i + n); }
      const c = piece.charCodeAt(piece.length - 1); if (piece.length > 1 && c >= 0xD800 && c <= 0xDBFF) piece = piece.slice(0, -1);   // do not split a surrogate pair
      out.push(piece); i += piece.length;
    }
    return out;
  }
  function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  async function checksum(text) {
    try { if (window.crypto && crypto.subtle) { const d = await crypto.subtle.digest('SHA-256', enc.encode(text)); return { sum: [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''), alg: 'sha256' }; } } catch (e) { /* fall back */ }
    return { sum: fnv1a(text), alg: 'fnv1a' };
  }
  function compactText(text) {                                // same file without raw series, tags and most events
    const o = JSON.parse(text), ev0 = (o.events || []).length;
    (o.segments || []).forEach(s => { delete s.series; delete s.tags; });
    (o.ramp || []).forEach(r => (r.steps || []).forEach(s => { delete s.series; }));
    if (o.events && o.events.length > 100) o.events = o.events.slice(0, 100);
    o.reduced = { series: 'dropped', tags: 'dropped', events: ev0 > 100 ? 'first 100 of ' + ev0 : 'all' };
    return JSON.stringify(o);
  }
  const sendNote = (t, cls) => { const n = $('#sendnote'); n.textContent = t; n.className = cls || ''; };
  let sending = false;
  const apiErr = e => { const st = e && e.status; return st === 413 || (e && e.code === 'quota_exceeded') ? 413 : st === 429 ? 429 : 0; };
  async function sendResults() {
    if (sending || !LAST) return;
    if (!(window.pa && pa.data)) { sendNote('Sending is not available here (opened as a file or locally). Use DOWNLOAD LAST RESULTS.', 'warn'); return; }
    sending = true; setButtons();
    try {
      if (!LAST.runId) LAST.runId = newRunId();
      const runId = LAST.runId; let text = LAST.text, reduced = false;
      if (text.length > FULL_LIMIT) { text = compactText(text); reduced = true; }
      const parts = splitText(text), cs = await checksum(text);
      const meta = { fmt: 'glass-bench-upload', ver: 1, runId, name: LAST.name, device: deviceShort(), browser: browserShort(), when: new Date().toISOString(), parts: parts.length, bytes: enc.encode(text).length, chars: text.length, sum: cs.sum, sumAlg: cs.alg, exportFmt: 'glass-bench', exportVer: 3, reduced };
      if (reduced) meta.note = 'reduced: raw series and tags dropped, events cut; full file only by DOWNLOAD';
      sendNote('Sending... 0 of ' + (parts.length + 1), 'warn');
      for (let i = 0; i < parts.length; i++) {
        if (i) await sleep(WRITE_GAP);
        await paSet(`bench:${runId}:p${String(i).padStart(3, '0')}`, parts[i], i === 0 ? BRIDGE_FIRST_MS : BRIDGE_MS);
        sendNote(`Sending... ${i + 1} of ${parts.length + 1}`, 'warn');
      }
      await sleep(WRITE_GAP); await paSet(`bench:${runId}:meta`, meta, BRIDGE_MS);           // meta last = upload is complete
      LAST.sent = runId;
      sendNote(`Sent: ${runId.slice(-8)}${reduced ? ' (reduced)' : ''}. Tell us this code. (${kb(meta.bytes)}, ${parts.length} part${parts.length > 1 ? 's' : ''}. Full run id ${runId})`, 'good');
    } catch (e) {
      const c = apiErr(e), m = e && e.message ? ' (' + e.message + ')' : '';
      if (e && e.bridge) sendNote('Upload not available in this browser. Use SHARE FILE or DOWNLOAD LAST RESULTS below, or open this page in Safari. (' + e.message + ')', 'bad');
      else if (c === 413) sendNote('Not sent: the server store is full. Press DOWNLOAD LAST RESULTS and send us the file instead.', 'bad');
      else if (c === 429) sendNote('Not sent: too many writes in a minute. Wait one minute, then press SEND RESULTS again.', 'bad');
      else sendNote('Not sent' + m + '. Check your connection and press SEND RESULTS again, or use DOWNLOAD LAST RESULTS.', 'bad');
    } finally { sending = false; setButtons(); }
  }
  $('#send').addEventListener('click', sendResults);
  $('#clear-saved').addEventListener('click', async () => {
    try { localStorage.removeItem(LS_KEY); localStorage.removeItem(LS_NAME); } catch (e) { /* ignore */ }
    try { await idb.del('last'); } catch (e) { /* ignore */ }
    RES.clear(); MANUAL.length = 0; EVENTS.length = 0; OVERHEAD = {}; RAMPS.clear(); APPS.length = 0; GPUCAL = {}; Visual.auto = {}; Visual.human = {}; LAST = null; $('#json').value = ''; renderResults(); setButtons(); setStatus('Saved results cleared.', '');
  });

  /* ================================================================== controls */
  function setButtons() {
    const idle = !running && !Live.active, ready = G.ready_ === true;
    $('#run-all').disabled = !idle || !ready; $('#run-ramp').disabled = !idle || !ready; $('#run-matrix').disabled = !idle || !ready; $('#run-app').disabled = !idle || !ready; $('#run-app-quick').disabled = !idle || !ready; $('#verify').disabled = !idle || !ready; $('#demo').disabled = !idle || !ready; $('#play').disabled = !idle || !ready;
    const any = !!LAST; $('#copy').disabled = !any || !idle; $('#download').disabled = !any || !idle; $('#share').disabled = !any || !idle; $('#share').hidden = !navigator.share; $('#opentab').disabled = !any || !idle; $('#send').disabled = !any || !idle || sending;
    document.querySelectorAll('#runtable button').forEach(b => { b.disabled = !idle || !ready || b.dataset.off === '1'; });
    document.querySelectorAll('#vgrid button.live-open').forEach(b => { b.disabled = !idle || !ready; });
  }
  function buildChips() {
    $('#chips').innerHTML = KEYS.map(k => {
      const K = KINDS[k], ok = K.ok();
      return `<label class="chip"><input type="checkbox" value="${k}" ${ok ? 'checked' : 'disabled'}><span class="sw" style="background:${K.color}"></span>${esc(K.label)}${ok ? '' : ' (not here)'}</label>`;
    }).join('');
    $('#runtable').innerHTML = '<tr><th>Method</th><th>Run only this</th></tr>' + KEYS.map(k => {
      const K = KINDS[k], ok = K.ok();
      const btns = COUNTS.map(n => `<button class="btn small sec" data-k="${k}" data-n="${n}" ${ok ? '' : 'data-off="1" disabled'}>${n} glass</button>`).join(' ') + ` <button class="btn small" data-k="${k}" data-n="all" ${ok ? '' : 'data-off="1" disabled'}>all 3</button> <button class="btn small sec" data-k="${k}" data-n="cost" ${ok ? '' : 'data-off="1" disabled'}>cost of measuring</button> <button class="btn small" data-k="${k}" data-n="ramp" ${ok ? '' : 'data-off="1" disabled'}>ramp (find the limit)</button>`;
      return `<tr><td><span class="sw" style="background:${K.color}"></span>${esc(K.label)}</td><td class="${ok ? '' : 'off'}">${ok ? btns : 'not available: ' + esc(K.why())}</td></tr>`;
    }).join('');
    $('#hud-ctl-sw').innerHTML = sceneKeys().map(k => `<button data-sw="${k}" aria-pressed="false">${esc(short[k])}</button>`).join('');
  }
  $('#runtable').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k, n = b.dataset.n;
    if (n === 'ramp') return runPlan([], { ramp: [k], rampReps: numOpt('#reps-r', 2) });
    runPlan(n === 'all' ? COUNTS.map(c => [k, c]) : n === 'cost' ? [[k, 4, 'calib']] : [[k, +n]], { reps: n === 'all' ? numOpt('#reps-m', 1) : 1 });
  });
  /* the two human questions (CSS, SVG) come BEFORE the timed run: Run all is blocked until each is answered or skipped */
  function gate() {
    const miss = ['css', 'svg'].filter(k => KINDS[k].ok() && !Visual.human[k]);
    for (const k of ['css', 'svg']) { const c = Visual.cards[k] && Visual.cards[k].el; if (c) c.classList.toggle('ask', miss.includes(k)); }
    if (!miss.length) return true;
    setStatus('Answer the question under ' + miss.map(k => VINFO[k].title).join(' and ') + ' first (Yes, No, Looks wrong, or Skip). Then press RUN ALL again.', 'bad');
    $('#vgrid').scrollIntoView({ block: 'start' });
    return false;
  }
  const RUN_BUDGET = 345000;                                  // run all: stay under 6 minutes, ramp repeats are dropped first
  const planQuick = keys => keys.flatMap(k => [1, 12].map(n => [k, n]).concat(needGpuCal(k) ? [[k, 12, 'gpucal']] : []));
  $('#run-all').addEventListener('click', () => { if (gate()) runPlan(planQuick(selected()), Object.assign(runOpts(true), { app: 'quick', budget: RUN_BUDGET })); });
  $('#run-app').addEventListener('click', () => runPlan([], { app: 'full' }));
  $('#run-app-quick').addEventListener('click', () => runPlan([], { app: 'quick' }));
  $('#run-ramp').addEventListener('click', () => runPlan([], { ramp: selected(), rampReps: numOpt('#reps-r', 2) }));
  $('#run-matrix').addEventListener('click', () => runPlan(planFull(selected()), runOpts(false)));
  $('#verify').addEventListener('click', () => runPlan([], { verify: selected(), verifyOnly: true }));
  $('#demo').addEventListener('click', () => openScene('demo'));
  $('#play').addEventListener('click', () => openScene('play'));
  $('#longer').addEventListener('change', e => { TIMING.mult = e.target.checked ? 2 : 1; });
  $('#hud-btn').addEventListener('click', () => { if (Live.active) Live.close(); else if (Scene.active) closeScene(); else abort = true; });
  const etaMatrix = () => { const keys = selected(), n = keys.length; return Math.round(numOpt('#reps-m', 1) * (n * COUNTS.length * estConfig() + (wantCost() ? n * estCalib() : 0)) / 1000 + 4); };
  const etaRamp = () => Math.round(numOpt('#reps-r', 2) * (rtime('pass') + 3000) / 1000);
  const readyMsg = () => {
    const keys = selected(), tm = etaMatrix(), tr = etaRamp(), f = s => Math.floor(s / 60) + ' min ' + (s % 60 ? s % 60 + ' s' : '');
    setStatus(keys.length ? `Ready. RUN ALL: up to ${f(tm + tr + keys.length * 8)} (ramp up to ${f(tr)}, it stops early when a method breaks). RAMP ONLY: up to ${f(tr)}.` : 'Select at least one method.', keys.length ? '' : 'bad');
  };

  /* ================================================================== full app results */
  const APPNAME = { css: 'CSS', svg: 'SVG', 'webgl-dom': 'WebGL (page DOM)', 'webgl-live': 'WebGL live DOM', 'webgl-wall': 'WebGL best case' };
  const APPCOL = { css: KINDS.css.color, svg: KINDS.svg.color, 'webgl-dom': KINDS['webgl-declared'].color, 'webgl-live': KINDS['webgl-live'].color, 'webgl-wall': '#5b6770' };
  const preLabel = r => r.dom + ' / ' + r.glassWanted;
  const fellText = r => { const f = r.fell || {}, k = Object.keys(f); return k.length ? k.map(n => f[n] + ' on ' + n).join(', ') : ''; };
  const whyText = r => { const w = r.reasons || {}; return Object.keys(w).map(n => w[n] + 'x ' + n).join('; '); };
  function appSummaryData() {                                 // per renderer: how far the presets go, and what was really drawn
    const by = {}; APPS.forEach(r => { (by[r.r] = by[r.r] || []).push(r); });
    return Object.keys(by).map(id => {
      const rows = by[id], order = rows.slice().sort((a, b) => APP.configs.findIndex(c => c.dom === a.dom && c.glass === a.glassWanted) - APP.configs.findIndex(c => c.dom === b.dom && c.glass === b.glassWanted));
      const upTo = fn => { let last = null; for (const r of order) { if (fn(r)) last = r; else break; } return last; };
      const hv = order[order.length - 1];
      return { id, name: APPNAME[id] || id, rows: order, smooth: upTo(r => !r.err && r.pct60 >= 90), ok: upTo(r => !r.err && r.pct30 >= 90), heavy: hv, wall: order.some(r => r.wall) };
    });
  }
  function appHeadline() {
    const S = appSummaryData(); if (!S.length) return '';
    const w = S.find(s => s.id === 'webgl-live') || S.find(s => s.id === 'webgl-dom'), wall = S.find(s => s.wall);
    let txt = 'Full app test: a busy app (list, tab bar, sheet, menu, toasts) on each renderer.';
    if (w && w.heavy && w.heavy.glass != null) txt += ` ${esc(w.name)} really drew ${w.heavy.drew} of ${w.heavy.glass} glass surfaces (${w.heavy.drewVisible} of ${w.heavy.glassVisible} on screen) at ${esc(preLabel(w.heavy))}; the rest fell back to another renderer.`;
    if (wall && wall.heavy && wall.heavy.glass != null) txt += ` Best case (declared wallpaper): ${wall.heavy.drew} of ${wall.heavy.glass} drawn by WebGL (${wall.heavy.drewVisible} of ${wall.heavy.glassVisible} on screen).`;
    return txt;
  }
  function renderApp() {
    const t = $('#app-table'), has = APPS.length; $('#app-title').hidden = $('#app-note').hidden = !has; if (!has) { t.innerHTML = ''; return; }
    $('#app-note').textContent = `Preset ${APP.quickRun ? 'QUICK (2 of 6 sizes)' : 'FULL'}: a scripted ${APP.timeline / 1000} s of app use (tab switches, sheet, menu, toasts, toggles, scrolling, row animation) played ${APP.quickRun ? APP.quickSpeed : APP.speed}x faster so everything overlaps. Smooth = 90% of frames at 60 fps or better; usable = 90% at 30 fps or better. "Drew" counts surfaces the wanted renderer really drew in the busy moment (sheet, menu and toast active); the rest fell back. A WebGL speed is only credited to WebGL for the surfaces it drew.`;
    t.innerHTML = '<tr><th>Renderer</th><th class="n">DOM / glass</th><th class="n">nodes</th><th class="n">drew</th><th class="n">fps</th><th class="n">p95</th><th class="n">p99</th><th class="n">60+ %</th><th class="n">30+ %</th><th class="n">worst 1 s</th><th class="n">main ms</th><th class="n">GPU ms</th><th>Verdict</th></tr>' + APPS.map(r => {
      const nm = `<span class="sw" style="background:${APPCOL[r.r] || '#888'}"></span>${esc(r.label || r.r)}`, ft = fellText(r), why = whyText(r);
      if (r.err && r.fps == null) return `<tr class="lostrow"><td>${nm}</td><td class="n">${preLabel(r)}</td><td colspan="10">${esc(r.err)}</td><td>${esc(r.verdict || '')}</td></tr>`;
      return `<tr class="${r.verdict && r.verdict.startsWith('not') ? 'lostrow' : ''}"><td>${nm}</td><td class="n">${preLabel(r)}</td><td class="n">${r.nodes}</td><td class="n">${r.drew} of ${r.glass}<br><small>on screen ${r.drewVisible} of ${r.glassVisible}</small>${ft ? `<br><small>${esc(ft)}</small>` : ''}${why ? `<br><small>${esc(why)}</small>` : ''}</td><td class="n">${fmt(r.fps, 0)}</td><td class="n">${fmt(r.p95)}</td><td class="n">${fmt(r.p99)}</td><td class="n">${fmt(r.pct60, 0)}</td><td class="n">${fmt(r.pct30, 0)}</td><td class="n">${fmt(r.worst1s, 0)}</td><td class="n">${r.cpu ? fmt(r.cpu[0] + r.cpu[1]) : '-'}</td><td class="n">${r.gpu ? fmt(r.gpu.mean) : '-'}</td><td>${esc(r.verdict || '')}${r.err ? '<br><small>' + esc(r.err) + '</small>' : ''}${r.note ? '<br><small>' + esc(r.note) + '</small>' : ''}</td></tr>`;
    }).join('');
  }
  function renderAppSummary() {
    const S = appSummaryData(), box = $('#sum-app'); box.hidden = !S.length; if (!S.length) return;
    $('#sum-app-head').innerHTML = appHeadline();
    const pre = r => (r ? preLabel(r) : 'none');
    $('#sum-app-table').innerHTML = '<tr><th>Full app (DOM / glass)</th><th>smooth up to</th><th>usable up to</th><th class="n">drew, heaviest</th></tr>' + S.map(s => `<tr><td><span class="sw" style="background:${APPCOL[s.id] || '#888'}"></span>${esc(s.name)}</td><td>${esc(pre(s.smooth))}</td><td>${esc(pre(s.ok))}</td><td class="n">${s.heavy && s.heavy.glass != null ? s.heavy.drew + ' of ' + s.heavy.glass + ' (' + s.heavy.drewVisible + ' of ' + s.heavy.glassVisible + ' on screen)' : '-'}</td></tr>`).join('');
  }

  /* short plain-text summary of the last run: shown on the page so the numbers are not lost when the upload is not possible */
  function shortText() {
    const L = [`Glass bench · ${deviceName()} · engine ${ENV.engine || '?'} · ${ENV.refreshHz || '?'} Hz · DPR ${ENV.dpr} · ${ENV.gpuClass === 'software' ? 'SOFTWARE GPU' : 'GPU ' + (ENV.gpu || '?')}`];
    const parts = Object.keys(SECTIONS).map(n => n + ': ' + (SECTIONS[n].ran ? 'ran' + (SECTIONS[n].note ? ' (' + SECTIONS[n].note + ')' : '') : 'NOT RUN: ' + SECTIONS[n].why + (SECTIONS[n].partial ? ' (partial data kept)' : '')));
    if (parts.length) L.push('Parts: ' + parts.join(' | '));
    const A = rampAgg();
    for (const k of KEYS) if (A[k]) L.push('Ramp ' + short[k] + ': ' + RAMP.order.map(d => (A[k][d] ? RAMP.dims[d].short + ' ' + A[k][d].text : '')).filter(Boolean).join(', '));
    for (const r of RAMPS.values()) if (r.stop === 'setup') L.push('  setup error: ' + short[r.r] + ' ' + r.dim + ' run ' + ((r.rep || 0) + 1) + ': ' + r.why);
    for (const s of appSummaryData()) L.push('App ' + s.name + ': smooth to ' + (s.smooth ? preLabel(s.smooth) : 'none') + ', usable to ' + (s.ok ? preLabel(s.ok) : 'none') + (s.heavy && s.heavy.glass != null ? ', drew ' + s.heavy.drew + ' of ' + s.heavy.glass : ''));
    const v = Visual.json(); L.push('Visual: ' + VKEYS.map(k => short[k] + ' ' + v[k].status).join(', '));
    return L.join('\n');
  }
  function renderShort() { const el = $('#shorttext'); if (!el) return; const t = RES.size || RAMPS.size || APPS.length ? shortText() : ''; el.textContent = t; el.hidden = !t; }

  /* ================================================================== results rendering */
  function renderResults() {
    renderShort();
    const have = KEYS.filter(k => [...RES.keys()].some(x => x.startsWith(k + '|')) || [...RAMPS.values()].some(r => r.r === k));
    $('#legend').innerHTML = have.map(k => `<span><span class="sw" style="background:${KINDS[k].color}"></span>${esc(short[k])}</span>`).join('');
    renderVerdicts($('#verdicts'), false); renderRampCharts(); renderRampTable(); renderHeadroom(); renderSpread(); renderApp(); renderCharts(have); renderTable(have); renderOverhead(); renderRecordings(); renderSummary(have);
    VKEYS.forEach(k => { if (Visual.cards[k] && Visual.cards[k].el) Visual.paintAuto(k); });
  }

  /* ================================================================== ramp results: aggregate, verdict, charts, tables */
  const COMPLETE = r => r.stop === 'lost' || r.stop === 'top';
  const lname = (dim, i) => (i < 0 ? '<' + lvl(dim, RAMP.dims[dim].levels[0]) : lvl(dim, RAMP.dims[dim].levels[i]));
  function rampAgg() {                                        // A[method][dim] = { runs, n, idx[], lo, hi, mean, spread, capped, text }
    const A = {};
    for (const r of RAMPS.values()) { const o = (A[r.r] = A[r.r] || {}); (o[r.dim] = o[r.dim] || { runs: [] }).runs.push(r); }
    for (const k in A) for (const dim in A[k]) {
      const a = A[k][dim], done = a.runs.filter(COMPLETE), idx = done.map(r => r.maxIdx), top = RAMP.dims[dim].levels.length - 1;
      a.n = done.length; a.idx = idx; a.lo = idx.length ? Math.min(...idx) : null; a.hi = idx.length ? Math.max(...idx) : null;
      a.mean = idx.length ? idx.reduce((x, y) => x + y, 0) / idx.length : null; a.spread = idx.length ? a.hi - a.lo : 0;
      a.capped = !!done.length && done.every(r => r.stop === 'top');
      a.text = !idx.length ? (a.runs[0].stop === 'time' ? 'no time' : a.runs[0].stop === 'cannot' ? 'cannot' : a.runs[0].stop === 'setup' ? 'setup error' : '-')
        : a.capped ? '≥' + lname(dim, top) : a.lo === a.hi ? lname(dim, a.lo) : lname(dim, a.lo) + '–' + lname(dim, a.hi);
    }
    return A;
  }
  function headroomAt(A) {                                    // main-thread and GPU cost at the biggest surface count that every method held
    const rs = Object.keys(A).filter(r => A[r].count && A[r].count.n); if (!rs.length) return null;
    const ci = Math.max(0, Math.min(...rs.map(r => A[r].count.lo))), level = RAMP.dims.count.levels[ci], per = {};
    for (const r of rs) {
      const rows = A[r].count.runs.map(x => x.steps.find(s => s.l === level)).filter(Boolean), ms = rows.filter(s => s.cpu).map(s => s.cpu[0] + s.cpu[1]), gp = rows.filter(s => s.gpu).map(s => s.gpu.mean);
      per[r] = { ms: ms.length ? ms.reduce((x, y) => x + y, 0) / ms.length : null, spread: ms.length > 1 ? Math.max(...ms) - Math.min(...ms) : null, n: ms.length, gpu: gp.length ? gp.reduce((x, y) => x + y, 0) / gp.length : null };
    }
    return { level, per };
  }
  function cpuVerdict(H) {
    const rows = Object.entries(H.per).filter(([, v]) => v.ms != null).sort((a, b) => a[1].ms - b[1].ms); if (rows.length < 2) return null;
    const [a, b] = rows, floor = Math.max(0.15, 0.1 * a[1].ms), noise = Math.max(floor, a[1].spread || 0, b[1].spread || 0), list = rows.map(([r, v]) => `${short[r]} ${fmt(v.ms, 2)}`).join(', ');
    const at = `${H.level} surface${H.level > 1 ? 's' : ''}`;
    return (b[1].ms - a[1].ms > noise ? `Lowest main-thread cost at ${at}: <b>${esc(short[a[0]])}</b> (${list} ms per frame)` : `Main-thread cost at ${at}: no measurable difference (${list} ms per frame)`);
  }
  function rampVerdict() {
    const A = rampAgg(), rs = Object.keys(A); if (!rs.length) return null;
    const lines = [], wins = {}, dimsWon = {}, bys = {}, ties = []; let broke = false;
    for (const dim of RAMP.order) {
      const rows = rs.map(r => (A[r][dim] && A[r][dim].n ? Object.assign({ r }, A[r][dim]) : null)).filter(Boolean).sort((a, b) => b.mean - a.mean), D = RAMP.dims[dim];
      if (!rows.length) continue;
      const list = rows.map(x => `${short[x.r]} ${x.text}`).join(', ');
      if (rows.every(x => x.capped)) { lines.push(`${D.label}: nothing broke up to the top level (${list})`); continue; }
      broke = true;
      if (rows.length < 2) { lines.push(`${D.label}: ${list} (one method only)`); continue; }
      const [a, b] = rows, noise = Math.max(a.spread, b.spread, a.n < 2 || b.n < 2 ? 1 : 0);
      if (a.mean - b.mean > noise) {
        wins[a.r] = (wins[a.r] || 0) + 1; (dimsWon[a.r] = dimsWon[a.r] || []).push(D.short); (bys[a.r] = bys[a.r] || []).push(`${D.short} ${a.text} vs ${b.text} (${short[b.r]})`);
        lines.push(`${D.label}: <b>${esc(short[a.r])}</b> holds the most (${list})`);
      } else { ties.push(D.short); lines.push(`${D.label}: no measurable difference (${list})`); }
    }
    const H = headroomAt(A), cv = H && cpuVerdict(H), ws = Object.keys(wins).sort((x, y) => wins[y] - wins[x]), soft = ENV.gpuClass === 'software' ? ' (software rendering: not representative)' : '';
    const single = ws.length === 1 || (ws.length > 1 && wins[ws[0]] > wins[ws[1]]), noRep = [...RAMPS.values()].every(r => (r.rep || 0) === 0);
    let head;
    if (!broke) head = 'No method broke under the heaviest load tested, so load cannot rank them here.' + (cv ? ' ' + cv + '.' : '');
    else if (!ws.length) head = 'On this device: no measurable difference between the methods under load.';
    else if (single) head = `On this device: fastest = <b>${esc(short[ws[0]])}</b>, by ${esc(bys[ws[0]].join('; '))}.` + (ties.length ? ` No measurable difference in: ${esc(ties.join(', '))}.` : '') + (noRep ? ' One run only: not confirmed.' : '');
    else head = 'On this device: no single winner. ' + ws.map(r => `${esc(short[r])} wins ${esc(dimsWon[r].join(', '))}`).join('; ') + '.';
    if (cv && broke) lines.push(cv);
    return { head: head + soft, lines, A, H };
  }
  function gpuText(r, H) {                                    // timer query value when we have it, else the approximate gl.finish pass
    const q = H && H.per[r] && H.per[r].gpu; if (q != null) return fmt(q, 2);
    const c = GPUCAL[r]; if (c && c.mean != null) return '~' + fmt(c.mean, 2);
    return KINDS[r] && KINDS[r].attr === 'webgl' ? '-' : 'n/a';
  }
  const rampColors = k => (KINDS[k] ? KINDS[k].color : '#555');
  function rampChartSvg(dim) {
    const D = RAMP.dims[dim], runs = [], seen = new Set();
    for (const r of [...RAMPS.values()].sort((a, b) => (a.rep || 0) - (b.rep || 0))) if (r.dim === dim && r.steps.length && !seen.has(r.r)) { seen.add(r.r); runs.push(r); }
    if (!runs.length) return '';
    const W = 400, Hh = 250, L = 44, Rr = 10, T0 = 30, B = 46, pw = W - L - Rr, ph = Hh - T0 - B, nL = D.levels.length, p95s = runs.flatMap(r => r.steps.map(s => s.p95)).filter(v => v != null);
    const ymax = niceMax(Math.max(REF.ms * 3, Math.min(Math.max(...p95s, 1), REF.ms * 8))), x = i => L + pw * (i + 0.5) / nL, y = v => T0 + ph * (1 - Math.min(v, ymax) / ymax);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="p95 frame time per ramp step, ${esc(D.label)}">`;
    s += `<text x="${L}" y="20" font-size="15" font-weight="700" fill="#111">${esc(D.label)}${D.unit ? ' (' + esc(D.unit) + ')' : ''}: p95 per step</text>`;
    for (let i = 0; i <= 4; i++) { const v = ymax * i / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e3e8"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#555">${fmt(v, v < 10 ? 1 : 0)}</text>`; }
    D.levels.forEach((l, i) => { s += `<text x="${x(i)}" y="${Hh - B + 14}" font-size="${nL > 8 ? 9 : 10}" text-anchor="middle" fill="#111">${lvl(dim, l)}</text>`; });
    const lim = RAMP.lostP95 * REF.ms;
    s += `<line x1="${L}" x2="${W - Rr}" y1="${y(lim)}" y2="${y(lim)}" stroke="#b3261e" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - Rr - 2}" y="${y(lim) - 4}" font-size="10" text-anchor="end" fill="#b3261e">budget lost above ${fmt(lim)} ms</text>`;
    for (const r of runs) {
      const col = rampColors(r.r), pts = r.steps.filter(st => st.p95 != null).map(st => [x(D.levels.indexOf(st.l)), y(st.p95), st]);
      if (pts.length > 1) s += `<polyline fill="none" stroke="${col}" stroke-width="2" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>`;
      for (const [px, py, st] of pts) {
        const tip = `<title>${esc(short[r.r])}, ${lvl(dim, st.l)}: p95 ${fmt(st.p95)} ms, ${fmt(st.fps, 0)} fps${st.lost ? ', LOST: ' + esc(st.why || '') : ''}</title>`;
        s += st.lost ? `<path d="M${px - 4} ${py - 4}l8 8m0 -8l-8 8" stroke="${col}" stroke-width="2.5">${tip}</path>` : `<circle cx="${px}" cy="${py}" r="3.5" fill="${col}">${tip}</circle>`;
      }
    }
    return s + `<text x="${L}" y="${Hh - 6}" font-size="10" fill="#555">x = budget lost (confirmed). Dots = held. ${esc(D.note).slice(0, 70)}</text></svg>`;
  }
  function renderRampCharts() {
    const box = $('#ramp-charts'); box.innerHTML = RAMPS.size ? RAMP.order.map(rampChartSvg).join('') : '';
    $('#ramp-title').hidden = !RAMPS.size;
  }
  function renderRampTable() {
    const box = $('#ramp-table'); if (!RAMPS.size) { box.innerHTML = ''; return; }
    const rows = [...RAMPS.values()].sort((a, b) => RAMP.order.indexOf(a.dim) - RAMP.order.indexOf(b.dim) || KEYS.indexOf(a.r) - KEYS.indexOf(b.r) || (a.rep || 0) - (b.rep || 0));
    box.innerHTML = rows.map(r => {
      const D = RAMP.dims[r.dim], res = r.stop === 'top' ? `held the top level (${lname(r.dim, r.maxIdx)}${D.unit && r.dim !== 'area' ? ' ' + D.unit : ''})` : r.stop === 'lost' ? `max ${r.maxIdx < 0 ? 'none, even ' + lvl(r.dim, D.levels[0]) + ' failed' : lname(r.dim, r.maxIdx)}${D.unit && r.dim !== 'area' && r.maxIdx >= 0 ? ' ' + D.unit : ''}` : r.stop + (r.why ? ': ' + r.why : '');
      const head = `<span class="sw" style="background:${rampColors(r.r)}"></span>${esc(short[r.r])} · ${esc(D.label)} · run ${(r.rep || 0) + 1}: <b>${esc(res)}</b>`;
      const t = '<table><tr><th>Level</th><th class="n">fps</th><th class="n">p50</th><th class="n">p95</th><th class="n">dropped %</th><th class="n">main ms</th><th class="n">GPU ms</th><th class="n">long frames</th><th>Note</th></tr>' + r.steps.map(s =>
        `<tr${s.lost ? ' class="lostrow"' : ''}><td>${esc(lvl(r.dim, s.l))}</td><td class="n">${fmt(s.fps, 0)}</td><td class="n">${fmt(s.p50)}</td><td class="n">${fmt(s.p95)}</td><td class="n">${fmt(s.drop, 0)}</td><td class="n">${s.cpu ? fmt(s.cpu[0] + s.cpu[1], 2) : '-'}</td><td class="n">${s.gpu ? fmt(s.gpu.mean, 2) : '-'}</td><td class="n">${s.loaf ? s.loaf[0] : s.lt ? s.lt[0] : 'n/a'}</td><td>${esc((s.lost ? 'LOST: ' + (s.why || '') : '') + (s.note || '') + (s.a ? ' [1st try ' + fmt(s.a[0], 0) + ' fps, p95 ' + fmt(s.a[1]) + ']' : ''))}</td></tr>`).join('') + '</table>';
      return `<details class="rampd"><summary>${head}</summary><div style="overflow:auto">${t}</div></details>`;
    }).join('');
  }
  function renderHeadroom() {
    const t = $('#head-table'), A = rampAgg(), H = headroomAt(A);
    const ks = KEYS.filter(k => [...RES.values()].some(r => r.r === k && r.cpu) || (H && H.per[k]) || GPUCAL[k]);
    $('#head-title').hidden = $('#head-note').hidden = !ks.length; if (!ks.length) { t.innerHTML = ''; return; }
    t.innerHTML = `<tr><th>Method</th><th class="n">main ms, 12 moving</th><th class="n">main ms${H ? ' @' + H.level + ' surfaces (ramp)' : ''}</th><th class="n">GPU ms</th><th class="n">long frames (12 moving)</th></tr>` + ks.map(k => {
      const m = RES.get(rkey(k, 12, 'anim')), per = H && H.per[k];
      return `<tr><td><span class="sw" style="background:${KINDS[k].color}"></span>${esc(short[k])}</td><td class="n">${m && m.cpu ? fmt(m.cpu[0] + m.cpu[1], 2) + ' (' + fmt(m.cpu[0], 2) + ' + ' + fmt(m.cpu[1], 2) + ')' : '-'}</td><td class="n">${per && per.ms != null ? fmt(per.ms, 2) : '-'}</td><td class="n">${m && m.gpu ? fmt(m.gpu.mean, 2) : gpuText(k, H)}</td><td class="n">${m && m.loaf ? m.loaf[0] + ' / ' + fmt(m.loaf[1], 0) + ' ms' : m && m.lt ? m.lt[0] + ' / ' + fmt(m.lt[1], 0) + ' ms' : 'n/a'}</td></tr>`;
    }).join('');
  }
  function renderSpread() {                                   // run-to-run noise of the fixed matrix
    const t = $('#spread-table'), rows = [];
    for (const k of KEYS) for (const n of COUNTS) for (const s of SCEN) {
      const runs = [0, 1, 2, 3].map(rp => RES.get(rkey(k, n, s, rp))).filter(r => r && r.ok && r.p95 != null); if (runs.length < 2) continue;
      const p = runs.map(r => r.p95), f = runs.map(r => r.fps), c = runs.filter(r => r.cpu).map(r => r.cpu[0] + r.cpu[1]);
      rows.push(`<tr><td>${esc(short[k])}</td><td>${n} · ${esc(SCEN_LABEL[s])}</td><td class="n">${runs.length}</td><td class="n">${fmt(Math.min(...p))}–${fmt(Math.max(...p))}</td><td class="n">${fmt(Math.min(...f), 0)}–${fmt(Math.max(...f), 0)}</td><td class="n">${c.length > 1 ? fmt(Math.min(...c), 2) + '–' + fmt(Math.max(...c), 2) : '-'}</td></tr>`);
    }
    $('#spread-title').hidden = !rows.length; t.innerHTML = rows.length ? '<tr><th>Method</th><th>Cell</th><th class="n">runs</th><th class="n">p95 ms range</th><th class="n">fps range</th><th class="n">main ms range</th></tr>' + rows.join('') : '';
  }
  function verdictLines(compact) {
    const out = []; if (!RES.size) return out;
    for (const s of SCEN) {
      const per = {}, byN = {};
      for (const n of COUNTS) {
        let best = null;
        for (const k of KEYS) { const r = RES.get(rkey(k, n, s)); if (r && r.ok && r.p95 != null) { (per[k] = per[k] || []).push(r.p95); if (!best || r.p95 < best.p95) best = r; } }
        if (best) byN[n] = best.r;
      }
      const maxc = Math.max(0, ...Object.values(per).map(a => a.length));
      const mean = Object.entries(per).filter(([, a]) => a.length === maxc).map(([k, a]) => [k, a.reduce((x, y) => x + y, 0) / a.length]).sort((a, b) => a[1] - b[1]);
      if (!mean.length) { out.push(`${SCEN_LABEL[s]}: no valid result`); continue; }
      const [bk, bv] = mean[0], second = mean[1], tie = second && second[1] <= bv * 1.05 + 0.3;
      let t = `${SCEN_LABEL[s]}: fastest here: <b>${esc(tie ? short[bk] + ' / ' + short[second[0]] + ' (tie)' : short[bk])}</b> (p95 ${fmt(bv)} ms)`;
      if (bv > 1.5 * REF.ms) t += ' - none kept up';
      if (!compact) t += ` <span class="mute">by glass count: ${Object.entries(byN).map(([n, k]) => n + ' ' + short[k]).join(', ')}</span>`;
      out.push(t);
    }
    return out;
  }
  function seesLine() {
    const v = Visual.json(), word = { ok: 'yes', cannot: 'NO', fail: 'FAILED', disputed: 'DISPUTED', wait: '?' };
    return 'Does it render: ' + KEYS.map(k => v[k] ? `${short[k]} ${word[v[k].status] || '?'}${v[k].status === 'ok' ? (v[k].how === 'readPixels' ? ' (pixels)' : ' (you)') : ''}` : '').filter(Boolean).join(', ');
  }
  function renderVerdicts(ul) {
    const RV = rampVerdict();
    if (!RES.size && !RV) { ul.innerHTML = '<li class="mute">No results yet. Press RUN ALL.</li>'; return; }
    const out = []; if (RV) { out.push(`<li class="head">${RV.head}</li>`); RV.lines.forEach(t => out.push(`<li>${t}</li>`)); }
    verdictLines(false).forEach(t => out.push(`<li>${t}</li>`)); out.push(`<li>${esc(seesLine())}</li>`);
    const bad = [...RES.values()].filter(r => !r.ok);
    if (bad.length) out.push(`<li style="border-color:#9a5b00">${bad.length} cells are not valid (method fell back, lost its context, or could not draw). See the table.</li>`);
    ul.innerHTML = out.join('');
  }
  const niceMax = v => { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
  const yMax = () => niceMax(Math.max(REF.ms * 1.6, ...[...RES.values()].filter(r => r.ok && r.p95 != null).map(r => r.p95), 1));
  function chartSvg(n, ks, ymax) {
    const W = 400, Hh = 270, L = 46, Rr = 12, T0 = 34, B = 54, pw = W - L - Rr, ph = Hh - T0 - B, gw = pw / SCEN.length, bw = Math.min(30, (gw - 14) / ks.length);
    const y = v => T0 + ph * (1 - Math.min(v, ymax) / ymax);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="p95 frame time with ${n} glass surfaces">`;
    s += `<text x="${L}" y="20" font-size="16" font-weight="700" fill="#111">${n} glass ${n === 1 ? 'surface' : 'surfaces'}: p95 frame time</text>`;
    for (let i = 0; i <= 4; i++) { const v = ymax * i / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e3e8"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#555">${fmt(v, v < 10 ? 1 : 0)}</text>`; }
    s += `<text x="12" y="${T0 + ph / 2}" font-size="11" fill="#555" transform="rotate(-90 12 ${T0 + ph / 2})" text-anchor="middle">ms, lower is better</text>`;
    SCEN.forEach((sc, gi) => {
      const gx = L + gi * gw + (gw - bw * ks.length) / 2;
      ks.forEach((k, bi) => {
        const r = RES.get(rkey(k, n, sc)), x = gx + bi * bw; if (!r) return;
        if (!r.ok || r.p95 == null) { s += `<text x="${x + bw / 2}" y="${y(0) - 4}" font-size="12" text-anchor="middle" fill="#b3261e" font-weight="700">x</text>`; return; }
        s += `<rect x="${x}" y="${y(r.p95)}" width="${bw - 2}" height="${y(0) - y(r.p95)}" fill="${KINDS[k].color}"><title>${esc(short[k])}, ${SCEN_LABEL[sc]}, ${n} glass: p95 ${fmt(r.p95)} ms</title></rect>`;
        s += `<text x="${x + (bw - 2) / 2}" y="${y(r.p95) - 3}" font-size="10" text-anchor="middle" fill="#111">${fmt(r.p95)}</text>`;
      });
      s += `<text x="${L + gi * gw + gw / 2}" y="${Hh - B + 18}" font-size="12" text-anchor="middle" fill="#111">${SCEN_LABEL[sc]}</text>`;
    });
    s += `<line x1="${L}" x2="${W - Rr}" y1="${y(0)}" y2="${y(0)}" stroke="#555"/>`;
    s += `<line x1="${L}" x2="${W - Rr}" y1="${y(REF.ms)}" y2="${y(REF.ms)}" stroke="#b3261e" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - Rr - 2}" y="${y(REF.ms) - 4}" font-size="11" text-anchor="end" fill="#b3261e">refresh ${fmt(REF.ms)} ms</text>`;
    return s + `<text x="${L}" y="${Hh - 6}" font-size="11" fill="#555">x = could not draw. Bars above the scale are cut.</text></svg>`;
  }
  function renderCharts(have) {
    const box = $('#charts'); box.replaceChildren(); if (!have.length) return;
    const ymax = yMax();
    for (const n of COUNTS) { const ks = have.filter(k => SCEN.some(s => RES.has(rkey(k, n, s)))); if (ks.length) box.insertAdjacentHTML('beforeend', chartSvg(n, ks, ymax)); }
  }
  function renderTable(have) {
    const t = $('#results');
    if (!RES.size) { t.innerHTML = ''; return; }
    let h = '<tr><th>Test</th><th class="n">Glass</th><th>Method</th><th class="n">fps</th><th class="n">p50 ms</th><th class="n">p95 ms</th><th class="n">p99 ms</th><th class="n">slow frames</th><th class="n">busy ms</th><th class="n">long frames (n / ms)</th><th>Note</th></tr>';
    for (const s of SCEN) for (const n of COUNTS) {
      const rows = have.map(k => RES.get(rkey(k, n, s))).filter(Boolean), okp = rows.filter(r => r.ok && r.p95 != null).map(r => r.p95), best = okp.length ? Math.min(...okp) : null;
      for (const r of rows) {
        const cls = r.ok && r.p95 === best && okp.length > 1 ? ' class="n best"' : ' class="n"';
        if (r.p95 == null) { h += `<tr><td>${SCEN_LABEL[s]}</td><td class="n">${n}</td><td>${esc(short[r.r])}</td><td colspan="8" style="color:#b3261e">${esc(r.note)}</td></tr>`; continue; }
        h += `<tr><td>${SCEN_LABEL[s]}</td><td class="n">${n}</td><td><span class="sw" style="background:${KINDS[r.r].color}"></span>${esc(short[r.r])}</td><td class="n">${fmt(r.fps)}</td><td class="n">${fmt(r.p50)}</td><td${cls}>${fmt(r.p95)}</td><td class="n">${fmt(r.p99)}</td><td class="n">${r.over} / ${r.frames}</td><td class="n">${fmt(r.busy[0])}</td><td class="n">${r.loaf ? r.loaf[0] + ' / ' + fmt(r.loaf[1], 0) : 'n/a'}</td><td>${esc(r.note || '')}</td></tr>`;
      }
    }
    t.innerHTML = h;
  }
  const sgn = v => (v == null ? '-' : (v >= 0 ? '+' : '') + v.toFixed(2));
  function renderOverhead() {
    const t = $('#oh-table'), ks = Object.keys(OVERHEAD);
    if (!ks.length) { t.innerHTML = ''; $('#oh-title').hidden = true; return; }
    $('#oh-title').hidden = false;
    t.innerHTML = '<tr><th>Method</th><th class="n">recording, mean</th><th class="n">recording, p95</th><th class="n">+ HUD, mean</th><th class="n">+ HUD, p95</th></tr>' + ks.map(k => {
      const o = OVERHEAD[k]; if (!o.dRec) return `<tr><td>${esc(short[k])}</td><td colspan="4">${esc(o.note || 'not measured')}</td></tr>`;
      return `<tr><td>${esc(short[k])}</td><td class="n">${sgn(o.dRec.mean)} ms</td><td class="n">${sgn(o.dRec.p95)} ms</td><td class="n">${sgn(o.dRecHud.mean)} ms</td><td class="n">${sgn(o.dRecHud.p95)} ms</td></tr>`;
    }).join('');
  }
  function renderRecordings() {
    const t = $('#rec-table'); $('#rec-title').hidden = !MANUAL.length;
    if (!MANUAL.length) { t.innerHTML = ''; return; }
    t.innerHTML = '<tr><th>Kind</th><th>Method</th><th class="n">frames</th><th class="n">fps</th><th class="n">p50</th><th class="n">p95</th><th class="n">p99</th><th class="n">slow</th><th>Note</th></tr>' + MANUAL.map(r => `<tr><td>${esc(r.kind)}</td><td>${esc(short[r.r] || r.r)}</td><td class="n">${r.frames}</td><td class="n">${fmt(r.fps)}</td><td class="n">${fmt(r.p50)}</td><td class="n">${fmt(r.p95)}</td><td class="n">${fmt(r.p99)}</td><td class="n">${r.over}</td><td>${esc(r.note || '')}</td></tr>`).join('');
  }
  function renderSummary(have) {
    const sec = $('#summary'); sec.hidden = !(RES.size || MANUAL.length || RAMPS.size || APPS.length); if (sec.hidden) return;
    renderAppSummary();
    const soft = ENV.gpuClass === 'software', rf = ENV.refresh || {};
    $('#sum-dev').innerHTML = `${esc(deviceName())} · ${ENV.refreshHz} Hz · <span class="mini ${ENV.gpuClass}">${esc(gpuLabel[ENV.gpuClass].replace(/ \(.*/, ''))}</span>`;
    $('#sum-soft').hidden = !soft;
    $('#sum-refresh').hidden = !rf.cap; $('#sum-refresh').textContent = rf.cap ? (rf.cap === 'low-power-30' ? 'Capped at 30 fps. ' : 'Animation runs at 60 Hz here. ') + rf.note : '';
    const V = rampVerdict();
    $('#sum-headline').innerHTML = V ? V.head : RES.size ? (verdictLines(true)[0] || '') : APPS.length ? 'Full app test only. See the table below.' : 'Only recordings so far. See "Recordings" below.';
    $('#sum-verdicts').innerHTML = (V ? V.lines.map(t => `<li>${t}</li>`).join('') : '') + (RES.size ? verdictLines(true).map(t => `<li>${t}</li>`).join('') : '') + `<li>${esc(seesLine())}</li>`;
    // ramp table: one row per method, fits a phone (6 short columns)
    const A = V ? V.A : {}, H = V ? V.H : null, rs = KEYS.filter(k => A[k]);
    $('#sum-table').innerHTML = rs.length ? `<tr><th>Max load held</th><th class="n">surfaces</th><th class="n">area</th><th class="n">blur px</th><th class="n">main ms</th><th class="n">GPU ms</th></tr>` + rs.map(k => {
      const c = d => (A[k][d] ? A[k][d].text : '-'), per = H && H.per[k];
      return `<tr><td><span class="sw" style="background:${KINDS[k].color}"></span>${esc(short[k])}</td><td class="n">${esc(c('count'))}</td><td class="n">${esc(c('area'))}</td><td class="n">${esc(c('blur'))}${k.startsWith('webgl') && A[k].blur && A[k].blur.capped ? '*' : ''}</td><td class="n">${per && per.ms != null ? fmt(per.ms, 2) : '-'}</td><td class="n">${esc(gpuText(k, H))}</td></tr>`;
    }).join('') : '';
    $('#sum-tnote').textContent = rs.length ? `Main ms = our script time per frame at ${H ? H.level : '?'} surface${H && H.level > 1 ? 's' : ''} (same load for every method). GPU ms: ~ = approximate, - = unknown, n/a = browser compositor, not measurable. ≥ = nothing broke. * = WebGL clamps blur at 28 px.` : '';
    const nmax = Math.max(0, ...[...RES.values()].map(r => r.n)), ks = have.filter(k => SCEN.some(s => RES.has(rkey(k, nmax, s))));
    const shown = ks.flatMap(k => SCEN.map(s => RES.get(rkey(k, nmax, s)))).filter(r => r && r.ok && r.p95 != null).map(r => r.p95);
    $('#sum-chart').innerHTML = RAMPS.size ? rampChartSvg('count') + `<div class="legend" style="font-size:13px">${rs.map(k => `<span><span class="sw" style="background:${KINDS[k].color}"></span>${esc(short[k])}</span>`).join('')}</div>` : RES.size && ks.length ? chartSvg(nmax, ks, niceMax(Math.max(REF.ms * 1.6, ...shown, 1))) : '';
    const cell = (k, s) => { const r = RES.get(rkey(k, nmax, s)); return !r ? '-' : r.ok && r.p95 != null ? fmt(r.p95) : 'x'; };
    $('#sum-matrix').innerHTML = ks.length ? `<tr><th>p95 ms, ${nmax} glass</th><th class="n">Idle</th><th class="n">Scroll</th><th class="n">Move</th><th class="n">fps scroll</th></tr>` + ks.map(k => { const r = RES.get(rkey(k, nmax, 'scroll')); return `<tr><td><span class="sw" style="background:${KINDS[k].color}"></span>${esc(short[k])}</td><td class="n">${cell(k, 'idle')}</td><td class="n">${cell(k, 'scroll')}</td><td class="n">${cell(k, 'anim')}</td><td class="n">${r && r.ok ? fmt(r.fps, 0) : '-'}</td></tr>`; }).join('') : '';
    const oh = Object.entries(OVERHEAD).filter(([, o]) => o.dRec).map(([k, o]) => `${short[k]} ${sgn(o.dRec.mean)}/${sgn(o.dRecHud.mean)}`);
    $('#sum-note').textContent = (oh.length ? 'Measuring cost per frame (recording / with HUD, ms): ' + oh.join(' · ') + '. ' : '') + 'x = could not draw. Dashed line = budget.';
  }

  /* ================================================================== "can it see the page" */
  const VKEYS = ['css', 'svg', 'webgl-declared', 'webgl-live'];
  const VINFO = {
    css: { title: 'CSS', hint: 'Live blur of the real page.', ok: 'Sees the real page, blurred.', q: 'Do you see the stripes blur behind this panel?', auto: 'No automatic check is possible: a page cannot read the pixels the browser composites for backdrop-filter. Your answer decides.' },
    svg: { title: 'SVG', hint: 'Blur plus a lens: stripes should bend at the rim. Chromium only.', ok: 'Sees the real page, blurred and bent at the rim (check by eye).', q: 'Do you see the stripes blur and bend at the panel rim?', auto: 'No automatic check is possible (composited pixels cannot be read). Your answer decides.' },
    'webgl-declared': { title: 'WebGL, declared backdrop', hint: 'The app draws this scene itself and tells WebGL. WebGL cannot see any other page content.', ok: 'Sees only the scene the app declares (a canvas), not the real DOM.', q: 'Optional: does the panel look like frosted glass over the stripes?', auto: 'Automatic: press "Run the pixel check" (or RUN ALL does it) and the page reads the WebGL canvas itself.' },
    'webgl-live': { title: 'WebGL, live DOM', hint: 'Needs html-in-canvas. Opens full screen, the page moves into a canvas.', ok: 'Sees the real page (html-in-canvas).', q: 'Optional: did the stripes blur and bend behind the panel?', auto: 'Automatic: runs when you close the full-screen test.' },
  };
  const Visual = {
    cards: {}, state: {}, human: {}, auto: {}, attached: {}, live: null, mounted: false, timer: 0, raf: 0, draws: [],
    build() {
      const grid = $('#vgrid');
      for (const k of VKEYS) {
        const c = mk('div', 'vcard'), I = VINFO[k];
        c.innerHTML = `<h3><span class="sw" style="background:${KINDS[k].color}"></span>${esc(I.title)}</h3><p class="hint">${esc(I.hint)}</p><div class="vstage"></div><div class="vstate wait">checking...</div><div class="vauto"></div><p class="vq">${esc(I.q)}</p><div class="own"></div>`;
        const own = c.querySelector('.own');
        if (k === 'webgl-live') own.insertAdjacentHTML('beforebegin', '<div class="bar"><button class="btn small live-open">Open full-screen test</button></div>');
        [['yes', 'Yes'], ['no', 'No'], ['wrong', 'Looks wrong']].concat(k === 'css' || k === 'svg' ? [['skipped', 'Skip']] : []).forEach(([v, t]) => {
          const b = mk('button', '', t); b.dataset.v = v; b.setAttribute('aria-pressed', String(this.human[k] === v));
          b.addEventListener('click', () => {
            this.human[k] = this.human[k] === v ? null : v; c.classList.remove('ask'); own.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(this.human[k] === x.dataset.v)));
            this.paintAuto(k); if (LAST) { exportNow(true); if (!running) setStatus('Answer saved in the results. Press SEND RESULTS again to upload it.', 'good'); }
          });
          own.append(b);
        });
        grid.append(c); this.cards[k] = { el: c, stage: c.querySelector('.vstage'), stateEl: c.querySelector('.vstate') };
      }
      grid.addEventListener('click', e => { if (e.target.closest('.live-open')) Live.open(); });
    },
    mount() {
      if (this.mounted || running || Live.active) return; this.mounted = true;
      for (const k of ['css', 'svg', 'webgl-declared']) {
        const C = this.cards[k], st = C.stage; st.replaceChildren(); st.dataset.k = k;
        if (!KINDS[k].ok()) { this.state[k] = { status: 'cannot', reason: KINDS[k].why() }; this.paint(k); continue; }
        if (k === 'webgl-declared') {
          const bd = mk('div', 'bd'), cv = document.createElement('canvas'); cv.setAttribute('data-glass-ignore', ''); bd.append(cv); st.append(bd);
          const w = Math.max(1, Math.round(st.clientWidth)); cv.width = w; cv.height = BLK_H;
          const ctx = cv.getContext('2d'), draw = (c2, ww, hh, t) => { c2.save(); c2.scale(ww / w, hh / BLK_H); drawBlock(c2, w, 0, t); c2.restore(); };
          this.draws.push(() => draw(ctx, w, BLK_H, performance.now() / 1000));
          G.backdrop.register(bd, { type: 'canvas', draw }); C.bd = bd;
        } else { const b = blockEl(); b.classList.add('playing'); b.style.cssText = 'position:absolute;inset:0;height:auto'; st.append(b); }
        const g = makeSurface(KINDS[k].attr, 'v-' + k, 'Glass panel'); g.style.cssText = 'left:12%;right:12%;top:62px;height:160px'; g.setAttribute('radius', '40');
        st.append(g); C.g = g; this.state[k] = { status: 'wait' };
      }
      this.paintLive();
      const loop = () => { for (let i = 0; i < this.draws.length; i++) this.draws[i](); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
      clearInterval(this.timer); this.timer = setInterval(() => this.evaluate(), 500); setTimeout(() => this.evaluate(), 250);
    },
    unmount() {
      if (!this.mounted) return; this.mounted = false; clearInterval(this.timer); cancelAnimationFrame(this.raf); this.draws = [];
      for (const k of ['css', 'svg', 'webgl-declared']) { const C = this.cards[k]; if (C.bd) { G.backdrop.unregister(C.bd); C.bd = null; } C.stage.replaceChildren(); C.g = null; }
    },
    evaluate() {
      if (!this.mounted) return;
      for (const k of ['css', 'svg', 'webgl-declared']) {
        const C = this.cards[k]; if (!C.g) continue;
        if (KINDS[k].attr === 'webgl') {                    // the WebGL canvas is viewport-sized: a panel below the fold cannot be judged
          const q = C.g.getBoundingClientRect();
          if (q.bottom < 8 || q.top > innerHeight - 8) { this.state[k] = { status: 'wait', off: true }; this.paint(k); continue; }
        }
        const rs = readyState(KINDS[k].attr, 1, 'v-' + k);
        const since = this.state[k].since || performance.now();
        if (rs.ok) { this.state[k] = { status: 'ok' }; this.attached[k] = true; }
        else { this.state[k] = { status: performance.now() - since > 2000 ? 'cannot' : 'wait', since, reason: rs.reason }; if (this.state[k].status === 'cannot') this.attached[k] = false; }
        this.paint(k);
      }
      this.paintLive(); VKEYS.forEach(k => this.paintAuto(k));
    },
    paintAuto(k) {                                          // what the export will say for this card, in words
      const C = this.cards[k], el = C.el.querySelector('.vauto'), r = this.result(k);
      const txt = { ok: 'Result: OK', fail: 'Result: FAILED', cannot: 'Result: cannot render here', disputed: 'Result: DISPUTED (pixels say ok, you say it looks wrong)', skipped: 'Result: skipped by you', wait: 'Result: not decided yet' }[r.status];
      el.className = 'vauto ' + r.status; el.textContent = txt + (r.reason ? ' - ' + r.reason : '') + (r.status === 'wait' ? ' ' + VINFO[k].auto : '');
    },
    /* the definite result per method. WebGL: pixels read from its own canvas. CSS / SVG: a page cannot read composited backdrop-filter pixels, so the human answer decides. */
    result(k) {
      const h = this.human[k] || null, I = VINFO[k];
      if (!KINDS[k].ok()) return { status: 'cannot', how: 'api', reason: KINDS[k].why() };
      if (KINDS[k].attr === 'webgl') {
        let a = this.auto[k] || (k === 'webgl-live' && this.live ? { status: this.live.status === 'ok' ? 'wait' : 'cannot', how: 'api', reason: this.live.status === 'ok' ? 'attached, pixels not read' : this.live.reason } : null);
        a = a ? Object.assign({}, a) : { status: 'wait', how: 'readPixels', reason: '' };
        if (h && (h === 'no' || h === 'wrong') && a.status === 'ok') { a.status = 'disputed'; a.reason = (a.reason ? a.reason + '; ' : '') + 'but you said: ' + (h === 'no' ? 'no' : 'looks wrong'); }
        return a;
      }
      if (this.attached[k] === false) return { status: 'cannot', how: 'api', reason: (this.state[k] && this.state[k].reason) || 'not attached' };
      if (h === 'skipped') return { status: 'skipped', how: 'human', reason: 'you skipped this question' };
      if (!h) return { status: 'wait', how: 'human', reason: 'not answered yet. ' };
      if (h === 'yes') return this.attached[k] ? { status: 'ok', how: 'human', reason: 'you saw it: ' + I.q.replace(/\?$/, '') } : { status: 'wait', how: 'human', reason: 'you said yes, but the method was never confirmed attached (check again)' };
      return { status: 'fail', how: 'human', reason: h === 'no' ? 'you did not see the effect' : 'you said it looks wrong' };
    },
    paint(k) {
      const C = this.cards[k], s = this.state[k], el = C.stateEl;
      let ov = C.stage.querySelector('.vcannot');
      if (s.status === 'cannot') {
        if (C.g) C.g.style.visibility = 'hidden';
        if (!ov) { ov = mk('div', 'vcannot'); C.stage.append(ov); }
        ov.innerHTML = 'CANNOT SEE THE PAGE<small>in this browser: ' + esc(s.reason || '') + '</small>';
        el.className = 'vstate cannot'; el.textContent = 'Cannot see the page here: ' + (s.reason || '');
      } else {
        if (ov) ov.remove(); if (C.g) C.g.style.visibility = '';
        el.className = 'vstate ' + (s.status === 'ok' ? 'ok' : 'wait'); el.textContent = s.status === 'ok' ? VINFO[k].ok : s.off ? 'Scroll this panel into view to test it.' : 'checking...';
      }
    },
    paintLive() {
      const C = this.cards['webgl-live'], st = C.stage, el = C.stateEl;
      if (!KINDS['webgl-live'].ok()) {
        this.state['webgl-live'] = { status: 'cannot', reason: KINDS['webgl-live'].why() };
        st.innerHTML = `<div class="vcannot">CANNOT SEE THE PAGE<small>in this browser: ${esc(KINDS['webgl-live'].why())}</small></div>`;
        el.className = 'vstate cannot'; el.textContent = 'Cannot see the live page here: ' + KINDS['webgl-live'].why(); return;
      }
      const l = this.live;
      if (!l) { st.innerHTML = '<div class="vcannot" style="background:#eef3fd;color:#0a63d8">Not tested yet<small>Press "Open full-screen test"</small></div>'; el.className = 'vstate wait'; el.textContent = 'Not tested yet.'; this.state['webgl-live'] = { status: 'wait' }; return; }
      this.state['webgl-live'] = l;
      st.innerHTML = l.status === 'ok' ? '<div class="vcannot" style="background:#e7f6ec;color:#0b7a3b">Tested: it saw the live page<small>' + esc(l.reason || '') + '</small></div>' : `<div class="vcannot">CANNOT SEE THE PAGE<small>${esc(l.reason || '')}</small></div>`;
      el.className = 'vstate ' + (l.status === 'ok' ? 'ok' : 'cannot'); el.textContent = l.status === 'ok' ? VINFO['webgl-live'].ok : 'Cannot see the live page: ' + (l.reason || '');
    },
    json() {                                                // results are kept apart from the card state: mount() resets the cards, which made every method "wait" in the old exports
      const o = {};
      for (const k of VKEYS) {
        const r = this.result(k), h = this.human[k];
        o[k] = { status: r.status, how: r.how, reason: r.reason ? r.reason.trim() : undefined, metrics: r.metrics, human: h || undefined, owner: h ? { yes: 'right', no: 'nothing', wrong: 'wrong' }[h] : undefined };
      }
      return o;
    },
  };

  /* full-screen live-DOM test: same stage, one big WebGL glass, page moved into the canvas */
  const Live = {
    active: false, timer: 0,
    async open() {
      if (running || this.active) return;
      if (!KINDS['webgl-live'].ok()) { Visual.paintLive(); return; }
      this.active = true; abort = false; setButtons(); Visual.unmount();
      Hud.start(0); Hud.pause(); Hud.set('Live page test', 'waiting for WebGL...');
      stageOpen('dom', 3, true); GW.adoptLiveDom(scroll);
      chrome.replaceChildren(); const g = makeSurface('webgl', 'l0', 'WebGL glass over the live page');
      const { W, H, top } = stageInfo;
      g.style.cssText = `left:${Math.round(W * 0.12)}px;top:${Math.round(top + H * 0.15)}px;width:${Math.round(W * 0.76)}px;height:${Math.round(Math.min(H * 0.5, 320))}px`; g.setAttribute('radius', '48');
      chrome.append(g);
      $('#hud-btn').textContent = 'Close';
      const upd = () => { const rs = readyState('webgl', 1, 'l'); Hud.set('Live page test', rs.ok ? 'WebGL sees the page. Stripes bend at the rim?' : (rs.reason || 'waiting')); };
      this.timer = setInterval(upd, 400); upd();
    },
    async close() {
      if (!this.active) return; clearInterval(this.timer);
      const rs = readyState('webgl', 1, 'l');
      Visual.live = { status: rs.ok ? 'ok' : 'cannot', reason: rs.ok ? 'drawn by WebGL over the moved live page' : rs.reason };
      if (rs.ok) { try { Hud.set('Live page test', 'reading its own pixels...'); Visual.auto['webgl-live'] = await pixelProbe(chrome.querySelector('#l0'), true); } catch (e) { /* keep the api-level result */ } }
      await teardownStage(); $('#hud-btn').textContent = 'Stop'; this.active = false; abort = false; Hud.stop();
      Visual.mount(); setButtons(); renderResults();
    },
  };

  /* ================================================================== boot */
  Visual.build(); bindSceneInput();
  (async function boot() {
    try { await G.ready; } catch (e) { console.error(e); }
    await Promise.all(Object.values(G.renderers).map(r => r.ready));
    G.opts.opaque = G.opts.contrast = false;
    await gatherEnv();
    Gpu.pref = ENV.gpuTimer && ENV.gpuTimer.supported ? 'query' : 'off';
    LAST = await loadLast(); let restored = null;
    if (LAST) { try { restored = restoreFrom(LAST.text); } catch (e) { restored = null; } if (!restored) LAST = null; else $('#json').value = LAST.text; }
    buildChips(); G.ready_ = true;
    Visual.mount(); renderResults(); setButtons();
    const none = !sceneKeys().length;
    if (none) setStatus('No glass method works in this browser.', 'bad');
    else if (restored) setStatus('Restored your last results (' + new Date(restored.when).toLocaleString() + '). Press DOWNLOAD to get the file again.', 'good');
    else readyMsg();
    $('#chips').addEventListener('change', readyMsg); $('#longer').addEventListener('change', readyMsg); $('#instr').addEventListener('change', readyMsg); $('#reps-m').addEventListener('change', readyMsg); $('#reps-r').addEventListener('change', readyMsg);
  })();

  /* test hook: shortened timing so the whole suite finishes in about a minute (numbers are then only a functional check) */
  function setFast(on) {
    FAST = !!on; RAMP.t.scale = FAST ? 0.2 : 1; RAMP.t.minFrames = FAST ? 3 : 12; TIMING.mult = FAST ? 0.25 : 1; RAMP.t.pass = FAST ? 60000 : 150000;
    if (FAST) $('#longer').checked = false;
    readyMsg();
  }
  window.__bench = { APP, APPS, APPR, runAppSuite, estApp, appCounts, appPreview, appPreviewEnd, setFast, RAMP, RAMPS, GPUCAL: () => GPUCAL, Gpu, Pix, rampAgg, rampVerdict, runVerify, verifyWebgl, runOpts, Awake, RES, MANUAL, ENV, REF, OVERHEAD, runPlan, planFull, selected, Visual, Live, Scene, KINDS, TIMING, openScene, closeScene, sceneSwitch, exportNow, buildExport, last: () => LAST, errors: () => (window.__glassErrors || []).slice() };
})();
