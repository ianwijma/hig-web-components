/* Spring: Apple-style (response seconds, dampingFraction). One shared rAF loop for all springs. */
(function () {
  const live = new Set();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0, raf = 0;

  class Spring {
    // new Spring(value, {response: .45, damping: .8}, onUpdate, onRest)
    constructor(x, opt, onUpdate, onRest) {
      this.x = x; this.v = 0; this.target = x;
      this.response = (opt && opt.response) || 0.45;
      this.damping = (opt && opt.damping) || 0.8;
      this.onUpdate = onUpdate; this.onRest = onRest;
    }
    get active() { return live.has(this); }
    to(target, velocity) {
      this.target = target;
      if (velocity !== undefined) this.v = velocity;
      if (reduce.matches) return this.snap(target);        // reduced motion: jump
      live.add(this);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    snap(x) {
      live.delete(this);
      this.x = this.target = x; this.v = 0;
      if (this.onUpdate) this.onUpdate(x, this);
    }
    step(dt) {
      const w = 2 * Math.PI / this.response, k = w * w, c = 2 * this.damping * w;
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;   // sub-steps keep it stable
      for (let i = 0; i < n; i++) {
        this.v += (-k * (this.x - this.target) - c * this.v) * h;
        this.x += this.v * h;
      }
      if (Math.abs(this.x - this.target) < 0.0005 && Math.abs(this.v) < 0.005) {
        live.delete(this); this.x = this.target; this.v = 0;
        if (this.onUpdate) this.onUpdate(this.x, this);
        if (this.onRest) this.onRest(this);
      } else if (this.onUpdate) this.onUpdate(this.x, this);
    }
  }

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 1 / 20); last = now;
    for (const s of [...live]) s.step(dt);
    raf = live.size ? requestAnimationFrame(tick) : 0;
  }

  Spring.busy = () => live.size > 0;   // used by Glass.state().inFlight
  window.Spring = Spring;
})();
