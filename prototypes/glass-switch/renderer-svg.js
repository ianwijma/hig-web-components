/* SVG renderer = the css renderer + a displacement-map lens in backdrop-filter: url(#id).
   Chromium only (see Glass.caps.svg). The <filter> lives in the surface's own shadow root, because
   url(#id) cannot cross a shadow boundary. Maps are generated at runtime per size/radius. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', css = Glass.cssRenderer;
  const PAD = 24;                       // overscan: the lens is bigger than the surface so the rim never shows a gap
  const STRENGTH = 26;                  // px of displacement at the very edge for refraction = 1
  const cache = new Map();

  // Displacement map: grey = no shift, R/G = shift along the inward normal inside the bezel (eased, calm profile).
  function genMap(W, H, r, bezel, pd) {                              // W x H = lens box, pd = [l,t,r,b] distance from box edge to surface edge
    const key = [W, H, r, bezel, pd].join('|');
    if (cache.has(key)) return cache.get(key);
    const q = Math.min(1, Math.sqrt(90000 / (W * H)));              // cap map size, feImage stretches it back
    const cw = Math.max(1, Math.round(W * q)), ch = Math.max(1, Math.round(H * q));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(cw, ch), d = img.data;
    const cx = (pd[0] + W - pd[2]) / 2, cy = (pd[1] + H - pd[3]) / 2, sw = (W - pd[0] - pd[2]) / 2, sh = (H - pd[1] - pd[3]) / 2;
    for (let y = 0; y < ch; y++) {
      const py = (y + 0.5) / q - cy;
      for (let x = 0; x < cw; x++) {
        const px = (x + 0.5) / q - cx, o = (y * cw + x) * 4;
        const qx = Math.abs(px) - (sw - r), qy = Math.abs(py) - (sh - r);
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), outer = Math.hypot(ox, oy);
        const dist = -(outer + Math.min(Math.max(qx, qy), 0) - r);   // distance inside the shape edge
        let R = 128, G = 128;
        if (dist > 0 && dist < bezel) {
          let nx, ny;
          if (outer > 0) { nx = Math.sign(px) * ox / outer; ny = Math.sign(py) * oy / outer; }
          else if (qx > qy) { nx = Math.sign(px); ny = 0; } else { nx = 0; ny = Math.sign(py); }
          const t = dist / bezel, e = t * t * (3 - 2 * t), m = Math.pow(1 - e, 1.6);
          R = 128 - nx * m * 127; G = 128 - ny * m * 127;
        }
        d[o] = R; d[o + 1] = G; d[o + 2] = 128; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = cv.toDataURL('image/png');
    cache.set(key, url); if (cache.size > 40) cache.delete(cache.keys().next().value);
    return url;
  }

  function applyMap(s) {                                             // regenerate only when size/radius changed
    const st = s.state, w = st.w, h = st.h, r = Math.round(st.p.radius), pd = st.pd, BW = w + pd[0] + pd[2], BH = h + pd[1] + pd[3];
    const bezel = Math.max(2, Math.min(18, r, Math.min(w, h) / 2 - 1)), key = [w, h, r, pd].join();   // bezel-only refraction, same width for every size
    if (key === st.key || !w || !h || BW < 1 || BH < 1) return;
    const now = performance.now();
    if (now - st.t < 80) {                                           // animated sizes: throttle, stretch the old map meanwhile
      if (!st.timer) st.timer = setTimeout(() => { st.timer = 0; if (s.state === st) applyMap(s); }, 90);
      return;
    }
    st.t = now; st.key = key;
    const im = st.img;                                               // explicit size: a down-scaled map would otherwise not be stretched (whole surface became a lens)
    im.setAttribute('x', '0'); im.setAttribute('y', '0'); im.setAttribute('width', String(BW)); im.setAttribute('height', String(BH));
    im.setAttribute('href', genMap(BW, BH, r, bezel, pd));
  }

  Glass.register({
    name: 'svg', css: `.glass.lensed .lens{inset:-${PAD}px;border-radius:0}`,
    probe: () => Glass.caps.svg ? { ok: true, reason: 'Chromium + url() backdrop-filter' } : { ok: false, reason: Glass.caps.backdrop ? 'not Chromium: url() filters not trusted' : 'no backdrop-filter' },

    attach(s) {
      css.attach(s);
      const st = s.state; st.id = 'lens-' + s.gid; st.t = 0; st.key = '';
      s.layer.classList.add('lensed');
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
      svg.innerHTML = `<filter id="${st.id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
        '<feImage result="map" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/></filter>';
      s.layer.append(svg);
      st.img = svg.querySelector('feImage'); st.disp = svg.querySelector('feDisplacementMap');
    },

    update(s, rect, p) {
      const st = s.state;
      st.w = s.offsetWidth; st.h = s.offsetHeight; st.p = p;
      const lens = p.tint && p.tint.split(',')[3] >= 0.95 ? '' : `url(#${st.id}) `;   // solid (accessibility) glass: no lens
      css.update(s, rect, p, { pre: lens, blurMul: 0.5 });
      st.disp.setAttribute('scale', String(-2 * STRENGTH * p.refraction));
      // The lens box is the surface plus overscan, cut to the viewport: Chromium clips the backdrop image to the viewport and would
      // stretch the filter over the visible part only (a sheet half off-screen turned into a magnifier).
      const pd = st.pd = [rect.left, rect.top, innerWidth - rect.right, innerHeight - rect.bottom].map(v => Math.round(Math.min(PAD, v)));
      const ls = s.state.lens.style, pos = pd.map(v => Math.max(v, 0));
      ls.inset = `${-pd[1]}px ${-pd[2]}px ${-pd[3]}px ${-pd[0]}px`;
      ls.clipPath = `inset(${pos[1]}px ${pos[2]}px ${pos[3]}px ${pos[0]}px round ${p.radius}px)`;
      applyMap(s);
    },

    detach(s) {
      clearTimeout(s.state.timer);
      s.layer.classList.remove('lensed');
      css.detach(s);                                                 // also removes the <svg> (replaceChildren)
    },
  });
})();
