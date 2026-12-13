/* Demo components. Built ONLY on <glass-surface> + Spring. They know nothing about how glass is drawn. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const FONT = 'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';

  /* ---------- button: press = grow + lighter glass ---------- */
  class GlassButton extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-block;outline:none;-webkit-tap-highlight-color:transparent}
        glass-surface{display:grid;place-items:center;min-width:44px;height:44px;padding:0 20px;box-sizing:border-box;${FONT};
          font-size:15px;font-weight:600;color:var(--glass-ink,CanvasText);cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;white-space:nowrap}
        :host([round]) glass-surface{width:44px;padding:0;font-size:20px}
        :host(:focus-visible) glass-surface{outline:2px solid #0a84ff;outline-offset:3px}
      </style><glass-surface radius="capsule"><slot></slot></glass-surface>`;
      this.surface = this.shadowRoot.querySelector('glass-surface');
      this.grow = new Spring(0, { response: 0.32, damping: 0.55 }, x => {
        this.surface.press = clamp(x, 0, 1);
        this.surface.style.transform = `scale(${1 + 0.06 * x})`;
      });
    }
    connectedCallback() {
      if (this.wired) return; this.wired = true;                          // elements get moved (re-connected): wire once
      this.tabIndex = this.tabIndex < 0 ? 0 : this.tabIndex;
      this.setAttribute('role', 'button');
      const up = () => this.grow.to(0);
      this.addEventListener('pointerdown', () => this.grow.to(1));
      this.addEventListener('pointerup', up);
      this.addEventListener('pointercancel', up);
      this.addEventListener('pointerleave', up);
      this.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); this.grow.snap(0.8); this.grow.to(0); }
      });
    }
    get glassState() { return { press: this.surface.press }; }
  }

  /* ---------- toggle: plain track, glass knob that slides and stretches while pressed ---------- */
  class GlassToggle extends HTMLElement {
    static get observedAttributes() { return ['checked']; }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-block;width:62px;height:34px;outline:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
        .track{position:relative;width:100%;height:100%;border-radius:17px;background:rgb(120 120 128/.32);transition:background .25s}
        .track.on{background:#34c759}
        glass-surface{position:absolute;top:3px;left:0;height:28px;width:38px}
        :host(:focus-visible) .track{outline:2px solid #0a84ff;outline-offset:3px}
      </style><div class="track"><glass-surface radius="capsule" tint="255,255,255,.55"></glass-surface></div>`;
      this.track = this.shadowRoot.querySelector('.track');
      this.knob = this.shadowRoot.querySelector('glass-surface');
      this.pos = new Spring(0, { response: 0.4, damping: 0.7 }, () => this.layout());
      this.grow = new Spring(0, { response: 0.3, damping: 0.6 }, () => this.layout());
    }
    layout() {
      const w = 38 + 10 * clamp(this.grow.x, 0, 1.3), left = 3 + this.pos.x * (56 - w);
      this.knob.style.width = w + 'px';
      this.knob.style.transform = `translateX(${left}px)`;
      this.knob.press = clamp(this.grow.x, 0, 1);
    }
    get checked() { return this.hasAttribute('checked'); }
    set checked(v) { this.toggleAttribute('checked', !!v); }
    get glassState() { return { checked: this.checked }; }
    attributeChangedCallback() {
      this.track.classList.toggle('on', this.checked);
      this.setAttribute('aria-checked', String(this.checked));
      this.pos.to(this.checked ? 1 : 0);
    }
    connectedCallback() {
      this.layout(); this.pos.snap(this.checked ? 1 : 0);
      if (this.wired) return; this.wired = true;                          // elements get moved (re-connected): wire once
      this.setAttribute('role', 'switch'); this.tabIndex = 0;
      const up = () => this.grow.to(0);
      this.addEventListener('pointerdown', () => this.grow.to(1));
      this.addEventListener('pointercancel', up);
      this.addEventListener('pointerup', () => { up(); this.checked = !this.checked; this.dispatchEvent(new Event('change', { bubbles: true })); });
      this.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.checked = !this.checked; this.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
  }

  /* ---------- tab bar: floating capsule, a clear glass pill springs to the selected tab ---------- */
  class GlassTabbar extends HTMLElement {
    static get observedAttributes() { return ['selected']; }
    constructor() {
      super();
      const tabs = [['Home', 'home'], ['Search', 'search'], ['Library', 'lib'], ['Profile', 'me']];
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:block;width:min(100%,360px);height:64px;margin:0 auto}
        .bar{height:100%;color:var(--glass-ink,CanvasText);${FONT}}
        .tabs{position:absolute;inset:4px;display:grid;grid-template-columns:repeat(4,1fr)}
        .pill{position:absolute;top:0;bottom:0;left:0;width:25%}
        .tab{padding:0;border:0;background:none;color:inherit;font-family:inherit;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:10.5px;font-weight:600;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;transition:color .2s}
        .tab.sel{color:#0a84ff}
        .tab:focus-visible{outline:2px solid #0a84ff;outline-offset:-2px;border-radius:26px}
        .ic{position:relative;width:22px;height:22px}
        .home{background:currentColor;clip-path:polygon(50% 6%,96% 46%,84% 46%,84% 94%,16% 94%,16% 46%,4% 46%)}
        .search{width:15px;height:15px;border:2.5px solid currentColor;border-radius:50%;box-sizing:border-box}
        .search::after{content:"";position:absolute;left:11px;top:15px;width:8px;height:2.5px;background:currentColor;border-radius:2px;transform:rotate(45deg);transform-origin:0 50%}
        .lib{background:linear-gradient(currentColor,currentColor) 0 0/9px 9px no-repeat,linear-gradient(currentColor,currentColor) 100% 0/9px 9px no-repeat,
          linear-gradient(currentColor,currentColor) 0 100%/9px 9px no-repeat,linear-gradient(currentColor,currentColor) 100% 100%/9px 9px no-repeat;border-radius:2px}
        .me{background:radial-gradient(circle at 50% 30%,currentColor 0 4.5px,transparent 5px),radial-gradient(ellipse at 50% 100%,currentColor 0 9px,transparent 9.5px)}
      </style><glass-surface class="bar" radius="capsule"><div class="tabs">
        <glass-surface class="pill" radius="capsule" variant="clear" tint="255,255,255,.3"></glass-surface>
        ${tabs.map((t, i) => `<button class="tab" data-i="${i}" role="tab"><i class="ic ${t[1]}"></i>${t[0]}</button>`).join('')}
      </div></glass-surface>`;
      this.pill = this.shadowRoot.querySelector('.pill');
      this.tabEls = [...this.shadowRoot.querySelectorAll('.tab')];
      this.slide = new Spring(0, { response: 0.45, damping: 0.72 }, x => {
        this.pill.style.left = `${x * 25}%`;
        this.pill.press = clamp(Math.abs(this.slide.v) / 4, 0, 1);       // pill lights up while it travels
      });
      this.shadowRoot.addEventListener('click', e => {
        const t = e.target.closest && e.target.closest('.tab');
        if (t) this.selected = +t.dataset.i;
      });
      this.shadowRoot.addEventListener('keydown', e => {                  // arrows move the selection, focus follows
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
        e.preventDefault(); this.selected = clamp(this.selected + d, 0, 3); this.tabEls[this.selected].focus();
      });
    }
    get selected() { return clamp(parseInt(this.getAttribute('selected') || '0', 10) || 0, 0, 3); }
    set selected(v) { this.setAttribute('selected', String(v)); }
    get glassState() { return { selected: this.selected }; }
    attributeChangedCallback(n, old, val) {
      this.mark();
      this.slide.to(this.selected);
      if (old !== null && old !== val) this.dispatchEvent(new CustomEvent('change', { detail: { selected: this.selected }, bubbles: true }));
    }
    mark() { this.tabEls.forEach((t, i) => { t.classList.toggle('sel', i === this.selected); t.tabIndex = i === this.selected ? 0 : -1; t.setAttribute('aria-selected', String(i === this.selected)); }); }
    connectedCallback() { this.slide.snap(this.selected); this.mark(); }
  }

  /* ---------- toolbar: a row of round glass buttons (children are slotted as they are) ---------- */
  class GlassToolbar extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px}::slotted(.grow){flex:1}</style><slot></slot>';
    }
    get glassState() { return { buttons: this.querySelectorAll('glass-button').length }; }
  }

  /* ---------- sheet: bottom sheet with detents, drag with velocity hand-off to a spring ---------- */
  const DETENTS = [0.15, 0.5, 0.9], MAXF = DETENTS[2], CLOSED = -0.06, EXTRA = 60;
  class GlassSheet extends HTMLElement {
    static get observedAttributes() { return ['open', 'detent']; }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{position:fixed;left:0;right:0;top:0;margin:0 auto;width:min(100%,560px);height:100dvh;pointer-events:none;z-index:20}
        glass-surface{position:absolute;left:0;right:0;pointer-events:auto;color:var(--glass-ink,CanvasText);${FONT}}
        .grab{height:36px;display:grid;place-items:center;touch-action:none;cursor:grab}
        .grab i{width:36px;height:5px;border-radius:3px;background:currentColor;opacity:.35}
        .body{height:calc(100% - 36px - ${EXTRA}px);padding:0 20px;overflow:auto;box-sizing:border-box}
      </style><glass-surface radius="32"><div class="grab"><i></i></div><div class="body"><slot></slot></div></glass-surface>`;
      this.surface = this.shadowRoot.querySelector('glass-surface');
      this.f = new Spring(CLOSED, { response: 0.5, damping: 0.82 }, f => { this.surface.style.transform = `translateY(${(MAXF - f) * innerHeight}px)`; });
      this.drag = null;
    }
    get open() { return this.hasAttribute('open'); }
    set open(v) { this.toggleAttribute('open', !!v); }
    get detent() { return clamp(parseInt(this.getAttribute('detent') || '1', 10) || 0, 0, 2); }
    set detent(v) { this.setAttribute('detent', String(v)); }
    get glassState() { return { open: this.open, detent: this.detent, y: Math.round((MAXF - this.f.target) * innerHeight) }; }
    go(v) { this.f.to(this.open ? DETENTS[this.detent] : CLOSED, v); }
    attributeChangedCallback() { this.go(); }
    layout() {
      this.surface.style.top = innerHeight * (1 - MAXF) + 'px';
      this.surface.style.height = MAXF * innerHeight + EXTRA + 'px';
      this.f.snap(this.f.x);
    }
    connectedCallback() {
      this.layout();
      if (this.wired) return; this.wired = true;                          // elements get moved (re-connected): wire once
      addEventListener('resize', () => this.layout());
      const grab = this.shadowRoot.querySelector('.grab'), H = () => innerHeight;
      grab.addEventListener('pointerdown', e => {
        grab.setPointerCapture(e.pointerId); this.f.snap(this.f.x);
        this.drag = { y: e.clientY, f: this.f.x, s: [{ t: e.timeStamp, f: this.f.x }] };
      });
      grab.addEventListener('pointermove', e => {
        const d = this.drag; if (!d) return;
        let f = d.f - (e.clientY - d.y) / H();
        if (f > MAXF) f = MAXF + (f - MAXF) * 0.2;                          // rubber band at the top
        this.f.snap(f); d.s.push({ t: e.timeStamp, f }); if (d.s.length > 8) d.s.shift();
      });
      const end = e => {
        const d = this.drag; if (!d) return; this.drag = null;
        const a = d.s.find(p => e.timeStamp - p.t < 120) || d.s[d.s.length - 1], dt = (e.timeStamp - a.t) / 1000;
        const v = dt > 0.005 ? (this.f.x - a.f) / dt : 0, proj = this.f.x + v * 0.18;   // fraction per second
        if (proj < 0.07) this.open = false;
        else { this.open = true; this.detent = DETENTS.reduce((b, x, i) => (Math.abs(x - proj) < Math.abs(DETENTS[b] - proj) ? i : b), 0); }
        this.go(v);
      };
      grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
    }
  }

  /* ---------- menu: one glass-surface morphs from the trigger button to the menu and back ---------- */
  class GlassMenu extends HTMLElement {
    static get observedAttributes() { return ['open']; }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-block}
        .m{position:fixed;display:none;z-index:30;color:var(--glass-ink,CanvasText);${FONT}}
        .clip{width:100%;height:100%;overflow:hidden;border-radius:var(--r,22px)}
        .items{box-sizing:border-box;padding:8px;opacity:var(--o,0)}
        ::slotted(*){display:block;height:44px;line-height:44px;padding:0 14px;border-radius:12px;font-size:16px;font-weight:500;cursor:pointer;user-select:none;-webkit-user-select:none}
        ::slotted(*:hover){background:rgb(127 127 127/.2)}
      </style><glass-button round id="btn"><slot name="trigger">&#8943;</slot></glass-button>
      <glass-surface class="m" radius="22"><div class="clip"><div class="items"><slot></slot></div></div></glass-surface>`;
      const $ = s => this.shadowRoot.querySelector(s);
      this.btn = $('#btn'); this.m = $('.m'); this.items = $('.items');
      this.t = new Spring(0, { response: 0.5, damping: 0.78 }, t => this.morph(t), () => { if (!this.open) { this.m.style.display = 'none'; this.btn.style.visibility = ''; } });
      this.btn.addEventListener('click', () => { this.open = !this.open; });
      this.addEventListener('click', e => {
        const it = e.target.closest('*:not([slot])'); if (!this.open || !it || it === this) return;
        this.dispatchEvent(new CustomEvent('select', { detail: { text: it.textContent.trim() }, bubbles: true })); this.open = false;
      });
      document.addEventListener('pointerdown', e => { if (this.open && !e.composedPath().includes(this)) this.open = false; });
      addEventListener('keydown', e => { if (e.key === 'Escape') this.open = false; });
    }
    get open() { return this.hasAttribute('open'); }
    set open(v) { this.toggleAttribute('open', !!v); }
    get glassState() { return { open: this.open, t: +this.t.x.toFixed(3) }; }
    attributeChangedCallback() {
      if (this.open) {                                               // measure start and end rect, then spring between them
        const b = this.btn.getBoundingClientRect(), n = this.querySelectorAll(':scope > :not([slot])').length;
        const w = Math.min(230, innerWidth - 24), h = n * 44 + 16, left = clamp(b.right - w, 12, innerWidth - w - 12);
        this.from = b; this.to = { left, top: clamp(b.top, 12, innerHeight - h - 12), w, h };
        this.items.style.width = w + 'px';
        this.m.style.display = 'block'; this.btn.style.visibility = 'hidden'; this.morph(this.t.x);
      }
      this.t.to(this.open ? 1 : 0);
    }
    morph(t) {
      const a = this.from, b = this.to; if (!a || !b) return;
      const s = this.m.style;
      s.left = lerp(a.left, b.left, t) + 'px'; s.top = lerp(a.top, b.top, t) + 'px';
      s.width = Math.max(1, lerp(a.width, b.w, t)) + 'px'; s.height = Math.max(1, lerp(a.height, b.h, t)) + 'px';
      const r = Math.max(0, lerp(a.height / 2, 22, t));
      this.m.setAttribute('radius', String(r)); s.setProperty('--r', r + 'px');
      this.items.style.setProperty('--o', clamp((t - 0.45) * 2.2, 0, 1));
    }
  }

  const defs = { 'glass-button': GlassButton, 'glass-toggle': GlassToggle, 'glass-tabbar': GlassTabbar, 'glass-toolbar': GlassToolbar, 'glass-sheet': GlassSheet, 'glass-menu': GlassMenu };
  for (const [tag, cls] of Object.entries(defs)) customElements.define(tag, cls);
  window.GlassComponents = defs;
})();
