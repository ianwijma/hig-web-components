/* CSS renderer: backdrop-filter blur + saturate, tint, specular rim, soft shadow. No refraction.
   The svg renderer reuses attach/update/detach and only swaps the lens filter (see renderer-svg.js). */
(function () {
  'use strict';
  const css = `
.glass{box-shadow:0 10px 30px rgb(0 0 0/var(--sh,.14)),0 2px 6px rgb(0 0 0/calc(var(--sh,.14)*.55))}
.glass .lens,.glass .rim{position:absolute;inset:0;border-radius:inherit}
.glass .lens{background:var(--tint,transparent);-webkit-backdrop-filter:var(--bf,none);backdrop-filter:var(--bf,none)}
.glass .rim{box-shadow:
  inset 0 0 0 1px rgb(255 255 255/calc(var(--spec,.7)*.28)),
  inset 1.5px 1.5px 1px -1px rgb(255 255 255/var(--spec,.7)),
  inset -1.5px -1.5px 1px -1px rgb(255 255 255/calc(var(--spec,.7)*.7)),
  inset 0 6px 8px -6px rgb(255 255 255/calc(var(--spec,.7)*.35)),
  inset 0 0 0 1px rgb(0 0 0/.04)}
.glass .rim::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;
  background:linear-gradient(135deg,rgb(255 255 255/var(--spec,.7)) 0%,rgb(255 255 255/0) 32%,rgb(255 255 255/0) 62%,rgb(255 255 255/calc(var(--spec,.7)*.8)) 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.glass.solid{box-shadow:0 2px 8px rgb(0 0 0/.18)}
.glass.solid .lens{-webkit-backdrop-filter:none;backdrop-filter:none}
.glass.solid .rim{box-shadow:inset 0 0 0 1.5px CanvasText}.glass.solid .rim::before{display:none}`;

  const css_ = {
    name: 'css', css,
    probe: () => Glass.caps.backdrop ? { ok: true, reason: 'backdrop-filter supported' } : { ok: false, reason: 'no backdrop-filter' },

    attach(s) {
      s.layer.classList.add('glass');
      s.state.lens = document.createElement('div'); s.state.lens.className = 'lens';
      s.state.rim = document.createElement('div'); s.state.rim.className = 'rim';
      s.layer.append(s.state.lens, s.state.rim);
    },

    // extra (optional, used by svg): { pre: 'url(#id) ', blurMul: .6 }
    update(s, rect, p, extra) {
      const x = extra || {}, st = s.layer.style, clear = p.variant === 'clear';
      const t = (p.tint || (p.dark ? '24,24,28,.30' : '255,255,255,.14')).split(',').map(Number);
      const solid = t[3] >= 0.95;
      const big = !clear && Math.min(rect.width, rect.height) > 120;                              // big surfaces (sheet, menu) are frostier
      const a = Math.min(1, (p.tint ? t[3] : t[3] * (clear ? 0.45 : 1) + (big ? 0.2 : 0)) + 0.10 * p.press);   // pressed glass gets lighter
      const blur = p.blur * (x.blurMul || 1) * (big ? 1.5 : 1);
      s.layer.classList.toggle('solid', solid);
      st.setProperty('--tint', `rgb(${t[0]} ${t[1]} ${t[2]}/${a})`);
      st.setProperty('--bf', `${x.pre || ''}blur(${blur}px) saturate(${clear ? 1.4 : 1.7}) brightness(${(p.dark ? 1 : 1.04) + 0.06 * p.press})`);
      st.setProperty('--spec', String((p.dark ? 0.55 : 0.8) * (clear ? 0.9 : 1) * (1 + 0.25 * p.press)));
      st.setProperty('--sh', String((p.dark ? 0.42 : 0.16) * (1 - 0.3 * p.press)));
    },

    detach(s) {
      s.layer.classList.remove('glass', 'solid');
      s.layer.replaceChildren(); s.layer.removeAttribute('style'); s.state = {};
    },
  };
  Glass.cssRenderer = css_;
  Glass.register(css_);
})();
