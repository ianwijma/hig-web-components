/* Glass core: renderer registry, <glass-surface>, one frame loop, switching, auto-detect, bench, watchdog. */
(function () {
  'use strict';
  const errors = window.__glassErrors = window.__glassErrors || [];
  const LADDER = ['webgl', 'svg', 'css'];                  // best fidelity first
  const R = {};                                            // registered renderers by name
  const surfaces = new Set();
  const G = window.Glass = { renderers: R, ladder: LADDER, surfaces, opts: { opaque: false, contrast: false, blur: null }, fps: 0, reasons: [], prof: null };
  let active = 'css', override = null, detecting = false, benching = false, raf = 0, nSurf = 0;

  G.error = (where, e) => { const m = where + ': ' + ((e && e.message) || e); errors.push(m); console.error('[glass] ' + m); };
  G.notify = () => window.dispatchEvent(new Event('glass-change'));
  G.dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  Object.defineProperties(G, { active: { get: () => active }, mode: { get: () => override || 'auto' }, detecting: { get: () => detecting } });

  /* ---------- backdrop registry (read by renderers that cannot see the DOM, i.e. webgl) ---------- */
  const list = [];
  G.backdrop = {
    register(element, source) { this.unregister(element); list.push({ element, source }); G.notify(); },
    unregister(element) { const i = list.findIndex(b => b.element === element); if (i >= 0) list.splice(i, 1); },
    clear() { list.length = 0; },
    list() { return list.slice(); },
  };

  /* ---------- capabilities (facts only, computed once) ---------- */
  let capsCache;
  function probeCaps() {
    const c = {}, brands = ((navigator.userAgentData && navigator.userAgentData.brands) || []).map(b => b.brand);
    c.backdrop = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
    /* engine, by features and platform, never by UA tokens alone: every iOS browser (Brave, Chrome, Firefox...) is WebKit, and some inject window.chrome or Chrome-like tokens */
    const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const gecko = !ios && ('MozAppearance' in document.documentElement.style || typeof window.InstallTrigger !== 'undefined');
    const blink = !ios && !gecko && (brands.some(b => /Chromium|Google Chrome|Microsoft Edge/i.test(b)) || (!!window.chrome && 'webkitRequestFileSystem' in window));
    c.engine = ios ? 'WebKit' : gecko ? 'Gecko' : blink ? 'Blink' : /AppleWebKit/.test(ua) ? 'WebKit' : 'unknown';
    c.chromium = c.engine === 'Blink';
    c.svgUrl = CSS.supports('backdrop-filter', 'url(#x)');             // lies in Firefox/WebKit, so never used alone
    c.svg = c.backdrop && c.chromium && c.svgUrl;
    c.gl2 = false; c.gpu = 'none';
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (gl) {
        c.gl2 = true;
        const e = gl.getExtension('WEBGL_debug_renderer_info');
        c.gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown (no debug info)';
        const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      }
    } catch (e) { /* no webgl */ }
    c.software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(c.gpu);
    c.noGpu = !c.gl2 || c.software;
    const cv = document.createElement('canvas'); cv.setAttribute('content', 'drawable');
    c.hic = cv.content === 'drawable' && typeof WebGL2RenderingContext !== 'undefined' &&
      'texElementSubImage2D' in WebGL2RenderingContext.prototype && typeof cv.requestPaint === 'function';
    return c;
  }
  Object.defineProperty(G, 'caps', { get: () => capsCache || (capsCache = probeCaps()) });

  /* ---------- registry ---------- */
  G.sheet = new CSSStyleSheet();
  const BASE = `:host{display:block;position:relative}
.layer{position:absolute;inset:0;pointer-events:none}
.c{position:relative;height:100%;border-radius:inherit}
.fb{display:none;position:absolute;top:-8px;right:-8px;z-index:9;padding:2px 5px;border-radius:7px;background:#ff9f0a;color:#000;font:700 9px/1.2 system-ui,sans-serif;pointer-events:none;white-space:nowrap}
:host([data-fallback]) .fb{display:block}`;
  G.register = r => {
    R[r.name] = r; r.res = null; r.broken = false;
    r.ready = Promise.resolve().then(() => r.probe()).then(v => { r.res = v; }, e => { G.error(r.name + '.probe', e); r.res = { ok: false, reason: String(e) }; });
    G.sheet.replaceSync(BASE + Object.values(R).map(x => x.css || '').join('\n'));
    G.notify();
  };
  const avail = n => !!(R[n] && R[n].res && R[n].res.ok && !R[n].broken);
  G.available = avail;
  function safe(r, fn, ...a) { try { if (r[fn]) return r[fn](...a); } catch (e) { G.error(r.name + '.' + fn, e); r.broken = true; } }

  /* ---------- <glass-surface> ---------- */
  class GlassSurface extends HTMLElement {
    static get observedAttributes() { return ['radius', 'tint', 'variant', 'renderer']; }
    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = '<div class="layer" part="layer"></div><div class="c"><slot></slot></div><div class="fb"></div>';
      root.adoptedStyleSheets = [G.sheet];
      this.layer = root.firstChild; this.fbEl = root.lastChild;
      this.state = {}; this.gid = 'gs' + (++nSurf); this._press = 0; this._cur = null; this._fb = ''; this._cv = {};
    }
    get press() { return this._press; }
    set press(v) { this._press = v; this._key = null; }
    connectedCallback() { surfaces.add(this); start(); }
    disconnectedCallback() { surfaces.delete(this); this.release(); }
    attributeChangedCallback() { this._key = null; }
    release() {
      if (this._cur) { safe(R[this._cur], 'detach', this); this.layer.replaceChildren(); this.layer.removeAttribute('style'); }
      this._cur = null; this.state = {}; this._key = null;
    }
    params() {
      const w = this.offsetWidth, h = this.offsetHeight, a = this.getAttribute('radius');
      const clear = this.getAttribute('variant') === 'clear', dark = G.dark();
      let tint = this.getAttribute('tint') || null;
      if (G.opts.opaque) tint = G.opts.contrast ? (dark ? '0,0,0,1' : '255,255,255,1') : (dark ? '28,28,30,.96' : '250,250,252,.96');
      const radius = Math.min(a == null || a === 'capsule' ? Math.min(w, h) / 2 : parseFloat(a) || 0, w / 2, h / 2);
      return { radius, tint, variant: clear ? 'clear' : 'regular', press: +this._press.toFixed(3), blur: G.opts.blur != null ? G.opts.blur : clear ? 2 : 8, refraction: clear ? 0.5 : 0.8, dark };   // opts.blur: bench hook (blur ramp), null in the demo
    }
  }
  customElements.define('glass-surface', GlassSurface);

  /* ---------- renderer choice per surface (ladder walk, covers() with 10-frame hysteresis) ---------- */
  function covered(s, r, rect) {
    const c = !!r.covers(s, rect), h = s._cv[r.name] || (s._cv[r.name] = { last: c, n: 0, val: c });
    if (c === h.last) h.n++; else { h.last = c; h.n = 1; }
    if (h.n >= 10) h.val = c;
    return h.val;
  }
  function choose(s, rect) {
    let want = s.getAttribute('renderer'); if (!want || want === 'auto') want = active;
    let why = '';
    for (let i = Math.max(0, LADDER.indexOf(want)); i < LADDER.length; i++) {
      const n = LADDER[i], r = R[n];
      if (!avail(n)) { why = why || (r && r.res && r.res.reason) || 'not available'; continue; }
      if (r.covers && !covered(s, r, rect)) { why = why || r.coverReason || 'backdrop unknown'; continue; }
      return { name: n, fb: n === want ? '' : `${want}->${n}: ${why}` };
    }
    return { name: null, fb: '' };
  }
  function sync(s, rect) {
    const c = choose(s, rect);
    if (c.name !== s._cur) {
      s.release(); s._cur = c.name;
      if (c.name) safe(R[c.name], 'attach', s);
      G.notify();                                         // the page may need to adopt/release live DOM
    }
    if (c.fb !== s._fb) {
      s._fb = c.fb;
      if (c.fb) { s.setAttribute('data-fallback', c.fb); s.fbEl.textContent = c.fb.split(':')[0].replace('->', '→'); } else s.removeAttribute('data-fallback');
    }
  }
  const syncAll = () => surfaces.forEach(s => sync(s, s.getBoundingClientRect()));

  /* ---------- the one frame loop + fps + watchdog ---------- */
  let last = 0, fpsN = 0, fpsT = 0, prevUsed = new Set(), ring = [], slowSince = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const pf = G.prof, t0 = pf ? performance.now() : 0;      // bench hook: G.prof = {n, ms, max} collects the main-thread time of this loop
    if (last) {
      const dt = now - last;
      if (dt < 1000) { ring.push(dt); if (ring.length > 60) ring.shift(); }
      fpsN++; if (now - fpsT > 500) { G.fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
      watchdog(now);
    } else fpsT = now;
    last = now;
    const used = new Set();
    for (const s of surfaces) {
      const rect = s.getBoundingClientRect();
      sync(s, rect);
      const r = s._cur && R[s._cur]; if (!r) continue;
      used.add(r);
      const p = s.params(), key = [rect.x, rect.y, rect.width, rect.height].map(v => Math.round(v * 10)).join() + JSON.stringify(p);
      if (key !== s._key || r.everyFrame) {
        s._key = key; s.layer.style.borderRadius = p.radius + 'px';
        safe(r, 'update', s, rect, p);
      }
    }
    for (const r of new Set([...used, ...prevUsed])) safe(r, 'endFrame');
    prevUsed = used;
    if (pf) { const d = performance.now() - t0; pf.n++; pf.ms += d; if (d > pf.max) pf.max = d; }
  }
  function start() { if (!raf) raf = requestAnimationFrame(frame); }

  const p90 = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)] || 0;
  function watchdog(now) {
    if (benching || detecting || override || ring.length < 60) { slowSince = 0; return; }
    const v = p90(ring);
    if (v <= 28) { slowSince = 0; return; }
    if (!slowSince) { slowSince = now; return; }
    if (now - slowSince < 2000) return;
    const next = LADDER.slice(LADDER.indexOf(active) + 1).find(avail);
    slowSince = 0; ring = [];
    if (!next) return;
    row('watchdog @' + (now / 1000).toFixed(1) + 's', `${active} p90 ${v.toFixed(1)} ms > 28 ms for 2 s`, `step down to ${next}`);
    active = next; syncAll(); G.notify();
  }

  /* ---------- reasons table, bench, detection ---------- */
  function row(step, result, effect) { G.reasons.push({ step, result, effect }); G.notify(); }
  const nextFrame = () => new Promise(res => { const t = setTimeout(() => res(null), 3000); requestAnimationFrame(n => { clearTimeout(t); res(n); }); });
  async function measure(name) {
    active = name; syncAll(); benching = true; G.notify();
    window.dispatchEvent(new CustomEvent('glass-bench', { detail: true }));   // page may animate its backdrop meanwhile
    const d = []; let prev = await nextFrame();
    for (let i = 0; i < 35 && prev !== null; i++) {
      const t = await nextFrame(); if (t === null) { prev = null; break; }
      if (i >= 5) d.push(t - prev); prev = t;
    }
    window.dispatchEvent(new CustomEvent('glass-bench', { detail: false }));
    benching = false; ring = [];
    if (!d.length) return null;
    return { mean: d.reduce((a, b) => a + b, 0) / d.length, p90: p90(d) };
  }

  async function autoDetect() {
    detecting = true; active = avail('css') ? 'css' : active; G.notify();
    await Promise.all(Object.values(R).map(r => r.ready));
    const c = G.caps, mq = q => matchMedia(q).matches, yn = v => (v ? 'yes' : 'no');
    const done = (name, why) => { active = name; detecting = false; syncAll(); row('pick', name, why); };
    row('1 manual override', 'none (URL ?renderer= or toggle)', 'automatic');
    if (mq('(prefers-reduced-transparency: reduce)')) {
      G.opts.opaque = true; row('2 accessibility', 'prefers-reduced-transparency: reduce', 'CSS with near-opaque tint');
      return done('css', 'reduced transparency');
    }
    if (mq('(prefers-contrast: more)')) {
      G.opts.opaque = G.opts.contrast = true; row('2 accessibility', 'prefers-contrast: more', 'CSS with solid tint and visible border');
      return done('css', 'increased contrast');
    }
    row('2 accessibility', 'no reduced-transparency / more-contrast', 'glass allowed');
    row('3 backdrop-filter', yn(c.backdrop), c.backdrop ? 'css renderer possible' : 'css renderer has no glass');
    row('3 Chromium + url() filter', `${yn(c.chromium)} + ${yn(c.svgUrl)}`, c.svg ? 'svg lens possible' : 'svg lens dropped (CSS.supports alone is not trusted)');
    row('3 WebGL2 / GPU', c.gl2 ? c.gpu : 'no WebGL2', c.noGpu ? 'no GPU: webgl dropped (software rendering)' : 'webgl possible');
    row('3 html-in-canvas', yn(c.hic), c.hic ? 'live DOM backdrop possible' : 'declared backdrops only');
    let webgl = avail('webgl') && !c.noGpu;
    if (webgl) {
      const cov = () => [...surfaces].filter(s => !R.webgl.covers || R.webgl.covers(s, s.getBoundingClientRect())).length;
      let n = cov(); for (let i = 0; i < 12 && n < surfaces.size && c.hic; i++) { await nextFrame(); n = cov(); }   // live DOM needs a few frames to paint once
      const all = [...surfaces];
      webgl = n === all.length;
      row('4 backdrop coverage', `${n}/${all.length} surfaces covered`, webgl ? 'webgl is a global candidate' : 'webgl would fall back per surface: not global');
    } else row('4 backdrop coverage', 'skipped: ' + (avail('webgl') ? 'webgl already dropped at step 3 (no GPU)' : 'webgl not available (' + ((R.webgl && R.webgl.res && R.webgl.res.reason) || 'not loaded') + ')'), 'webgl not a candidate');
    const cands = LADDER.filter(n => (n === 'webgl' ? webgl : avail(n)));
    row('5 candidates', cands.join(' > ') || 'none', 'by fidelity');
    const res = [], tag = c.noGpu ? ' (software rendering, not real GPU)' : '';
    let pick = null;
    for (const n of cands) {
      const m = await measure(n);
      res.push({ n, m });
      row('6 bench ' + n, m ? `mean ${m.mean.toFixed(1)} ms, p90 ${m.p90.toFixed(1)} ms${tag}` : 'not measured (page hidden?)', m && m.p90 <= 20 ? 'passes (p90 <= 20 ms)' : 'too slow or unknown');
      if (m && m.p90 <= 20) { pick = n; break; }
    }
    if (!pick) {
      const ok = res.filter(x => x.m).sort((a, b) => a.m.p90 - b.m.p90)[0];
      pick = ok ? ok.n : cands[cands.length - 1] || 'css';
    }
    done(pick, res.length > 1 || (res[0] && res[0].m && res[0].m.p90 > 20) ? 'first candidate with p90 <= 20 ms, else cheapest measured' : 'best candidate, bench passed');
  }

  function detect() {
    G.reasons.length = 0; G.opts.opaque = G.opts.contrast = false;
    if (override && override !== 'auto') {                    // sync: switching must be visible in the same tick
      active = override; detecting = false;
      row('1 manual override', override, `${override} for every surface (per-surface covers() fallback still applies)`);
      syncAll(); G.notify(); return Promise.resolve();
    }
    return autoDetect().catch(e => { G.error('detect', e); detecting = false; }).then(G.notify);
  }
  G.use = name => {
    override = name === 'auto' ? null : name;
    try { override ? localStorage.setItem('glass.renderer', override) : localStorage.removeItem('glass.renderer'); } catch (e) { /* file:// storage may be blocked */ }
    return detect();
  };
  G.bench = measure;

  /* ---------- test hook ---------- */
  G.state = () => {
    const components = {};
    for (const el of document.querySelectorAll('*')) {
      const t = el.localName;
      if (t.startsWith('glass-') && 'glassState' in el && !components[t.slice(6)]) components[t.slice(6)] = el.glassState;
    }
    return {
      active, mode: G.mode, detecting, fps: G.fps, caps: G.caps,
      perSurface: [...surfaces].map(s => ({ id: s.id || s.gid, renderer: s._cur, fallback: s._fb })),
      reasons: G.reasons.slice(), components, inFlight: !!(window.Spring && Spring.busy()),
    };
  };

  /* ---------- startup: URL param / stored choice, else auto ---------- */
  try { override = new URLSearchParams(location.search).get('renderer') || localStorage.getItem('glass.renderer') || null; } catch (e) { /* ignore */ }
  if (override === 'auto') override = null;
  G.ready = new Promise(res => addEventListener('load', () => detect().then(res)));
})();
