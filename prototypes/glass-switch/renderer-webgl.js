/* renderer-webgl.js - one shared fixed canvas, SDF rounded-rect refraction + rim, pluggable backdrop sources.
 *
 * A canvas cannot see the DOM behind it, so it only draws glass where it knows the backdrop:
 *   1. html-in-canvas: the page calls GlassWebGL.adoptLiveDom(appRoot). The app nodes are MOVED (not cloned) into
 *      <canvas content="drawable"> and snapshotted into a texture every paint. The canvas then shows the whole app.
 *   2. declared backdrops: Glass.backdrop.list() -> [{element, source}] (image | gradient | canvas draw(ctx,w,h,t)).
 *      The canvas is transparent except for the glass pixels; the page shows the same content itself.
 * Stacking: canvas z-index 5. App/backdrops must sit below 5, glass surfaces and their labels above 5.
 */
(function () {
  'use strict';
  const G = window.Glass, errs = window.__glassErrors || (window.__glassErrors = []);
  const err = (m) => { errs.push(m); console.error(m); };

  const VS_FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position = vec4(p*2.-1., 0., 1.); }`;
  const VS_QUAD = `#version 300 es
uniform vec4 u_box; uniform vec2 u_css; uniform float u_dom; out vec2 v_uv;
void main(){ vec2 c = vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); vec2 px = u_box.xy + c*u_box.zw;
  gl_Position = vec4(px.x/u_css.x*2.-1., 1.-px.y/u_css.y*2., 0., 1.); v_uv = vec2(c.x, mix(1.-c.y, c.y, u_dom)); }`;
  const FS_TEX = `#version 300 es
precision highp float; uniform sampler2D u_tex; in vec2 v_uv; out vec4 o;
void main(){ o = texture(u_tex, v_uv); }`;
  const FS_DOWN = `#version 300 es
precision highp float; uniform sampler2D u_src; uniform vec2 u_texel; uniform vec2 u_dst; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy/u_dst; vec2 h=u_texel;
  vec4 s=texture(u_src,uv)*4.; s+=texture(u_src,uv+vec2(-h.x,-h.y)); s+=texture(u_src,uv+vec2(h.x,-h.y)); s+=texture(u_src,uv+vec2(-h.x,h.y)); s+=texture(u_src,uv+vec2(h.x,h.y));
  o=s/8.; }`;
  const FS_UP = `#version 300 es
precision highp float; uniform sampler2D u_src; uniform vec2 u_texel; uniform vec2 u_dst; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy/u_dst; vec2 h=u_texel*.5;
  vec4 s=texture(u_src,uv+vec2(-h.x*2.,0.)); s+=texture(u_src,uv+vec2(-h.x,h.y))*2.; s+=texture(u_src,uv+vec2(0.,h.y*2.)); s+=texture(u_src,uv+vec2(h.x,h.y))*2.;
  s+=texture(u_src,uv+vec2(h.x*2.,0.)); s+=texture(u_src,uv+vec2(h.x,-h.y))*2.; s+=texture(u_src,uv+vec2(0.,-h.y*2.)); s+=texture(u_src,uv+vec2(-h.x,-h.y))*2.;
  o=s/12.; }`;
  // One glass shape per pass (scissored to its bbox). rect = centre+half size (css px), a = radius,blur px,refraction,press, b = dark,clear
  const FS_GLASS = `#version 300 es
precision highp float;
uniform vec2 u_css; uniform float u_dpr; uniform vec4 u_rect, u_a, u_b, u_tint;
uniform sampler2D u_scene, u_b1, u_b2, u_b3, u_lum;
out vec4 o;
float sdRR(vec2 p, float rad){ vec2 q = abs(p-u_rect.xy)-u_rect.zw+rad; return length(max(q,0.))+min(max(q.x,q.y),0.)-rad; }
vec2 toUV(vec2 p){ return vec2(p.x, u_css.y-p.y)/u_css; }
vec3 bgBlur(vec2 uv, float px){
  float l = px<=6. ? px/6. : (px<=14. ? 1.+(px-6.)/8. : 2.+min(1.,(px-14.)/14.));
  vec3 s0 = texture(u_scene,uv).rgb, s1 = texture(u_b1,uv).rgb;
  if (l < 1.) return mix(s0, s1, l);
  vec3 s2 = texture(u_b2,uv).rgb;
  if (l < 2.) return mix(s1, s2, l-1.);
  return mix(s2, texture(u_b3,uv).rgb, l-2.);
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, u_css.y*u_dpr - gl_FragCoord.y)/u_dpr;
  float rad = u_a.x, dark = u_b.x, clr = u_b.y;
  float d = sdRR(p, rad), ds = sdRR(p-vec2(0.,10.), rad);
  vec4 outside = vec4(0., 0., 0., smoothstep(22.,-4.,ds) * (dark>.5 ? .3 : .11) * (1.-.5*clr));   // same soft shadow weight as the css renderer
  if (d > 1.) { o = outside; return; }
  float B = max(2., min(18., min(rad, min(u_rect.z, u_rect.w)))), depth = max(-d,0.);
  vec2 e = vec2(1.,0.);
  vec2 g = normalize(vec2(sdRR(p+e.xy,rad)-sdRR(p-e.xy,rad), sdRR(p+e.yx,rad)-sdRR(p-e.yx,rad)) + 1e-6);
  // convex squircle bezel: only the rim bends light, the centre stays calm
  float t = clamp(-d/B,0.,1.), u = 1.-t, u3 = u*u*u;
  vec3 n = normalize(vec3(g*min(u3*pow(max(1.-u3*u,1e-3),-.75),4.5), 1.));
  vec3 r = refract(vec3(0.,0.,-1.), n, 1./1.5);
  vec2 off = r.xy / max(-r.z,.3) * u_a.z * 24.;
  float blur = u_a.y * (1.-.5*clr);
  vec3 col = vec3(bgBlur(toUV(p+off*1.03), blur).r, bgBlur(toUV(p+off), blur).g, bgBlur(toUV(p+off*.97), blur).b);
  float lum = dot(texture(u_lum, toUV(p)).rgb, vec3(.299,.587,.114)), adapt = smoothstep(.28,.72,lum);
  col = mix(vec3(dot(col,vec3(.299,.587,.114))), col, 1.7);                 // vibrancy
  float w = 1.-.65*clr;
  if (u_tint.a >= 0.) col = mix(col, u_tint.rgb, u_tint.a);
  else if (dark > .5) { float k = mix(.30,.48,adapt)*w; col = col*(1.-k) + vec3(.02,.025,.04)*k; }
  else { float k = mix(.16,.09,adapt)*w; col = col*(1.-k) + k; col *= mix(1.,.94,adapt*w); }
  vec2 L = normalize(vec2(-.5,-.85));                                       // lit from above-left (y is down)
  float lit = pow(max(dot(g,L),0.),1.4) + .74*pow(max(dot(g,-L),0.),1.4);
  float rim = lit * (exp(-depth/.9)*1.1 + exp(-depth/(B*.5))*.16);
  col += rim * .7 * (1.-.3*clr) + pow(1.-n.z, 2.2) * (dark>.5 ? .16 : .12) + .05*exp(-depth/14.)*(dark>.5 ? .6 : 1.);
  col += u_a.w * (.14 + .2*exp(-depth/26.));                                // press: light swells
  o = mix(outside, vec4(col, 1.), clamp(.5 - d*u_dpr, 0., 1.));
}`;

  /* ---------- state ---------- */
  const S = new Map();             // surface -> {rect, p}
  const BK = new Map();            // backdrop element -> source entry
  let canvas = null, gl = null, lost = false, GLR = null, forced = true, lastSig = '', domTex = null, domSize = null;
  let hicOK = false, hicFailed = false, domPaintOk = false;
  let liveRoot = null, live = null;   // live = {ph, css, scrolls} while the app is inside the canvas
  const supportsHic = () => {
    const c = document.createElement('canvas'); c.setAttribute('content', 'drawable');
    return c.content === 'drawable' && typeof WebGL2RenderingContext !== 'undefined' && 'texElementSubImage2D' in WebGL2RenderingContext.prototype
      && typeof c.requestPaint === 'function' && typeof c.getElementImageDefaultSize === 'function';
  };
  try { hicOK = supportsHic(); } catch (e) { hicOK = false; }
  const hicActive = () => !!live && !hicFailed;

  /* ---------- GL helpers ---------- */
  function build(g, name, fs, vs) {
    const mk = (type, src, n) => {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { err('webgl: SHADER COMPILE ERROR [' + n + ']: ' + g.getShaderInfoLog(s)); return null; }
      return s;
    };
    const v = mk(g.VERTEX_SHADER, vs || VS_FULL, name + '.vs'), f = mk(g.FRAGMENT_SHADER, fs, name + '.fs');
    if (!v || !f) return null;
    const p = g.createProgram(); g.attachShader(p, v); g.attachShader(p, f); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) { err('webgl: SHADER LINK ERROR [' + name + ']: ' + g.getProgramInfoLog(p)); return null; }
    return { prog: p, loc: {} };
  }
  const U = (pr, n) => (n in pr.loc ? pr.loc[n] : (pr.loc[n] = gl.getUniformLocation(pr.prog, n)));
  function texParams(t, rep) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function target(w, h) {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texParams();
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  function ensureTargets(w, h) {
    if (GLR.T && GLR.tw === w && GLR.th === h) return;
    if (GLR.T) for (const k in GLR.T) { gl.deleteTexture(GLR.T[k].tex); gl.deleteFramebuffer(GLR.T[k].fbo); }
    const s = [2, 4, 8, 16].map(f => [Math.max(1, Math.ceil(w / f)), Math.max(1, Math.ceil(h / f))]), T = {};
    T.scene = target(w, h); T.d1 = target(...s[0]); T.d2 = target(...s[1]); T.d3 = target(...s[2]); T.d4 = target(...s[3]);
    T.a = target(...s[0]); T.b = target(...s[1]); T.c = target(...s[2]); T.b2 = target(...s[1]); T.c2 = target(...s[2]); T.c3 = target(...s[3]);
    GLR.T = T; GLR.tw = w; GLR.th = h;
  }
  const bindTex = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  function run(pr, tgt, setup, strip) {
    gl.useProgram(pr.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.fbo : null);
    gl.viewport(0, 0, tgt ? tgt.w : canvas.width, tgt ? tgt.h : canvas.height); setup && setup(pr);
    strip ? gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) : gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const blurPass = (pr, src, dst) => { bindTex(0, src.tex);
    run(pr, dst, p => { gl.uniform1i(U(p, 'u_src'), 0); gl.uniform2f(U(p, 'u_texel'), 1 / src.w, 1 / src.h); gl.uniform2f(U(p, 'u_dst'), dst.w, dst.h); }); };

  function initGL() {
    GLR = { T: null, tw: 0, th: 0 };
    GLR.quad = build(gl, 'quad', FS_TEX, VS_QUAD); GLR.down = build(gl, 'down', FS_DOWN); GLR.up = build(gl, 'up', FS_UP); GLR.glass = build(gl, 'glass', FS_GLASS);
    GLR.ok = !!(GLR.quad && GLR.down && GLR.up && GLR.glass);
    GLR.vao = gl.createVertexArray(); gl.bindVertexArray(GLR.vao);
    domTex = null; domSize = null; domPaintOk = false;
    for (const e of BK.values()) { e.tex = null; e.dirty = true; }
    forced = true;
  }
  function ensureCanvas() {
    if (canvas) { if (!canvas.isConnected) document.body.appendChild(canvas); return; }
    lost = false;                                                         // a fresh canvas starts with a fresh context
    canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
    const mine = canvas;                                                  // WebKit may fire "lost" on a removed canvas later: that must not mark the new one
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;display:block';
    document.body.appendChild(canvas);
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) { err('webgl: no WebGL2 context'); GLR = { ok: false }; return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas !== mine) return; lost = true; console.warn('webgl: context lost, waiting for restore'); });
    canvas.addEventListener('webglcontextrestored', () => { if (canvas !== mine) return; lost = false; initGL(); });
    canvas.addEventListener('paint', onPaint);
    initGL();
  }

  /* ---------- html-in-canvas: move the app in and out ---------- */
  function moveIn() {
    if (!liveRoot || !hicOK || hicFailed || live || !canvas) return;
    const scrolls = [liveRoot, ...liveRoot.querySelectorAll('*')].filter(n => n.scrollTop || n.scrollLeft).map(n => [n, n.scrollTop, n.scrollLeft]);
    const ph = document.createComment('glass-live-root'), css = liveRoot.style.cssText;
    liveRoot.replaceWith(ph);
    canvas.setAttribute('content', 'drawable'); liveRoot.setAttribute('drawable', '');
    liveRoot.style.cssText = css + ';position:absolute;inset:0;width:100%;height:100%;pointer-events:auto';
    canvas.appendChild(liveRoot);
    live = { ph, css }; domPaintOk = false; forced = true;
    scrolls.forEach(([n, y, x]) => { n.scrollTop = y; n.scrollLeft = x; });
  }
  function moveOut() {
    if (!live) return;
    const root = liveRoot, scrolls = [root, ...root.querySelectorAll('*')].filter(n => n.scrollTop || n.scrollLeft).map(n => [n, n.scrollTop, n.scrollLeft]);
    root.style.cssText = live.css; root.removeAttribute('drawable'); canvas && canvas.removeAttribute('content');
    live.ph.replaceWith(root); live = null; domPaintOk = false;
    scrolls.forEach(([n, y, x]) => { n.scrollTop = y; n.scrollLeft = x; });
  }
  function uploadDom() {
    const sz = canvas.getElementImageDefaultSize(liveRoot), w = Math.max(1, Math.ceil(sz.width)), h = Math.max(1, Math.ceil(sz.height));
    if (!domTex) domTex = gl.createTexture();
    bindTex(6, domTex);
    if (!domSize || domSize[0] !== w || domSize[1] !== h) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texParams(); domSize = [w, h]; }
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, liveRoot);
    domPaintOk = true;
  }
  function onPaint() {
    if (!hicActive() || !gl || lost || !GLR.ok) return;
    try { uploadDom(); } catch (e) {
      err('webgl: html-in-canvas upload failed: ' + e); hicFailed = true; moveOut(); return;
    }
    try { canvas.updateElementGeometry && canvas.updateElementGeometry(liveRoot, { canvasTransform: new DOMMatrix() }); } catch (e) { /* hit-testing only */ }
    draw();
  }

  /* ---------- declared backdrops ---------- */
  const bdList = () => (G.backdrop && G.backdrop.list && G.backdrop.list()) || [];
  function entry(item) {
    let e = BK.get(item.element); const s = item.source;
    if (e && e.s === s) return e;
    e = { s, kind: s.type, tex: null, dirty: true, src: null, bad: false };
    if (s.type === 'image') {
      e.img = new Image(); e.img.onload = () => { e.src = e.img; e.dirty = true; forced = true; };
      e.img.onerror = () => { e.bad = true; err('webgl: backdrop image failed to load'); }; e.img.src = s.src;
    }
    BK.set(item.element, e); return e;
  }
  function refresh(item, r, t) {            // per frame: (re)rasterise sources that depend on size or time
    const e = entry(item), k = Math.min(1, 1024 / Math.max(r.width, r.height, 1)), w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (e.kind === 'gradient' && (e.gw !== w || e.gh !== h)) {   // CSS gradient -> bitmap via an SVG foreignObject image
      e.gw = w; e.gh = h; const im = new Image();
      im.onload = () => { if (e.gw === w && e.gh === h) { e.src = im; e.dirty = true; forced = true; } };
      im.onerror = () => { e.bad = true; err('webgl: gradient backdrop rasterise failed'); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="width:' + w + 'px;height:' + h + 'px;background:' + e.s.css + '"></div></foreignObject></svg>');
    } else if (e.kind === 'canvas') {
      if (!e.cv) e.cv = document.createElement('canvas');
      if (e.cv.width !== w || e.cv.height !== h) { e.cv.width = w; e.cv.height = h; }
      try { e.s.draw(e.cv.getContext('2d'), w, h, t); e.src = e.cv; e.dirty = true; } catch (x) { e.bad = true; err('webgl: backdrop draw() threw: ' + x); }
    }
    return e;
  }
  function uploadSrc(e) {
    if (!e.tex) e.tex = gl.createTexture();
    bindTex(6, e.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, e.src); texParams(); e.dirty = false; }
    catch (x) { e.bad = true; err('webgl: backdrop upload failed (' + e.kind + '): ' + x); }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /* ---------- covers(): honest per-surface answer ---------- */
  const inC = (a, b) => { for (let n = b; n; n = n.assignedSlot || n.parentNode || n.host) if (n === a) return true; return false; };
  function solid(el) {                      // does this element paint something that would sit between canvas and glass?
    if (el.closest && el.closest('[data-glass-ignore]')) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    if (/^(img|canvas|video|svg|picture)$/i.test(el.tagName)) return true;
    if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return true;
    if (cs.backgroundImage !== 'none') return true;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    return false;
  }
  function clearAt(s, x, y, stop, endOk) {  // walk elements under the point, top first, until the backdrop; anything solid before it = not covered
    const root = s.getRootNode(), list = (root.elementsFromPoint ? root : document).elementsFromPoint(x, y);
    let seen = !list.includes(s);                                          // only what lies BELOW the surface matters (if s is not hit-testable, look at everything)
    for (const el of list) {
      if (el === s) seen = true;
      if (!seen || el === canvas || inC(s, el) || inC(el, s)) continue;
      if (stop(el)) return true;
      if (solid(el)) return false;
    }
    return endOk;
  }
  function covers(s, rect) {
    if (liveRoot && hicOK && !hicFailed && !canvas) { ensureCanvas(); moveIn(); }   // page asked for live DOM: get it painted before any surface attaches
    R.coverReason = '';
    if (canvas && (!gl || lost || !GLR || !GLR.ok)) { R.coverReason = lost ? 'WebGL context lost' : 'WebGL context not ready'; return false; }
    if (hicActive() && !domPaintOk) { R.coverReason = 'live DOM not painted yet'; try { canvas.requestPaint(); } catch (e) { /* retried next frame */ } return false; }
    if (hicActive() && inC(liveRoot, s)) { R.coverReason = 'inside the adopted live DOM (would blur its own label)'; return false; }
    for (const o of G.surfaces) {                              // the canvas cannot sit between two overlapping glass layers (labels are DOM above it)
      if (o === s || !o.offsetWidth || inC(s, o) || inC(o, s)) continue;
      const q = o.getBoundingClientRect();
      if (q.left < rect.right && q.right > rect.left && q.top < rect.bottom && q.bottom > rect.top) { R.coverReason = 'overlaps sibling glass (canvas cannot sit between two glass layers)'; return false; }
    }
    const vw = innerWidth, vh = innerHeight;
    const x0 = Math.max(rect.left, 0), x1 = Math.min(rect.right, vw), y0 = Math.max(rect.top, 0), y1 = Math.min(rect.bottom, vh);
    if (x1 - x0 < 1 || y1 - y0 < 1) return false;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, pts = [[cx, cy], [x0 + (x1 - x0) * .2, cy], [x0 + (x1 - x0) * .8, cy]];
    if (hicActive()) return domPaintOk && pts.every(([x, y]) => clearAt(s, x, y, el => liveRoot.contains(el), true));
    for (const item of bdList()) {
      const r = item.element.getBoundingClientRect(), e = entry(item);
      if (!e.src && r.width > 1) refresh(item, r, performance.now() / 1000);   // first raster, so covers() can say yes before any surface drew
      if (e.bad || !e.src || x0 < r.left - .5 || x1 > r.right + .5 || y0 < r.top - .5 || y1 > r.bottom + .5) continue;
      return pts.every(([x, y]) => clearAt(s, x, y, el => el === item.element, false));
    }
    return false;
  }

  /* ---------- drawing ---------- */
  function drawQuad(tex, box, dom, cw, ch) {
    bindTex(6, tex);
    run(GLR.quad, GLR.T.scene, p => { gl.uniform1i(U(p, 'u_tex'), 6); gl.uniform4f(U(p, 'u_box'), box[0], box[1], box[2], box[3]); gl.uniform2f(U(p, 'u_css'), cw, ch); gl.uniform1f(U(p, 'u_dom'), dom); }, true);
  }
  function shapes() {
    const out = [];
    const depth = s => { let d = 0; for (let n = s.assignedSlot || s.parentNode || s.host; n; n = n.assignedSlot || n.parentNode || n.host) if (n.localName === 'glass-surface') d++; return d; };
    for (const [sf, v] of [...S].sort((a, b) => depth(a[0]) - depth(b[0]))) {   // nested glass after its parent, same pass, both sample the backdrop
      const r = v.rect, p = v.p; if (!r || r.width < 1 || r.height < 1) continue;
      const hw = r.width / 2, hh = r.height / 2, rad = p.radius === 'capsule' ? Math.min(hw, hh) : Math.min(+p.radius || 0, hw, hh);
      const t = p.tint ? String(p.tint).match(/[\d.]+/g) : null;
      out.push({ cx: r.left + hw, cy: r.top + hh, hw, hh, rad, blur: p.blur == null ? 12 : p.blur, refr: p.refraction == null ? 1 : p.refraction,
        press: p.press || 0, dark: p.dark ? 1 : 0, clear: p.variant === 'clear' ? 1 : 0, tint: t && t.length >= 3 ? [t[0] / 255, t[1] / 255, t[2] / 255, t[3] == null ? 1 : +t[3]] : null });
    }
    return out;
  }
  let cur = [];                              // shapes of the latest endFrame (the paint event draws these)
  function draw() {                          // bench hook: R.hook = { begin(gl), end(gl, canvas) } brackets every draw (GPU timer query, pixel check); null in the demo
    const h = R.hook; if (!h || !gl || lost || !GLR || !GLR.ok) return drawFrame();
    try { h.begin(gl); } catch (e) { /* hook must never break drawing */ }
    try { drawFrame(); } finally { try { h.end(gl, canvas); } catch (e) { /* ignore */ } }
  }
  function drawFrame() {
    if (!gl || lost || !GLR || !GLR.ok) return;
    const cw = canvas.clientWidth, ch = canvas.clientHeight; if (!cw || !ch) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.max(1, Math.round(cw * dpr)), H = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    ensureTargets(W, H); const T = GLR.T, base = hicActive();
    gl.disable(gl.SCISSOR_TEST);
    // 1. backdrop scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo); gl.viewport(0, 0, W, H);
    const bg = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [128, 128, 140]).map(Number);   // page colour shows through transparent DOM
    gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (base) { if (!domPaintOk) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return; } drawQuad(domTex, [0, 0, cw, ch], 1, cw, ch); }
    else {
      const t = performance.now() / 1000;
      for (const item of bdList()) {
        const r = item.element.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > ch) continue;
        const e = refresh(item, r, t); if (e.bad || !e.src) continue;
        if (e.dirty || !e.tex) uploadSrc(e);
        if (e.tex) drawQuad(e.tex, [r.left, r.top, r.width, r.height], 0, cw, ch);
      }
    }
    gl.disable(gl.BLEND);
    // 2. blur pyramid, only as deep as the blurriest surface needs
    const mb = cur.reduce((m, s) => Math.max(m, s.blur * (1 - .5 * s.clear)), 0);
    blurPass(GLR.down, T.scene, T.d1); blurPass(GLR.down, T.d1, T.d2); blurPass(GLR.down, T.d2, T.d3); blurPass(GLR.down, T.d3, T.d4);
    if (mb > 0) blurPass(GLR.up, T.d2, T.a);
    if (mb > 6) { blurPass(GLR.up, T.d3, T.b2); blurPass(GLR.up, T.b2, T.b); }
    if (mb > 14) { blurPass(GLR.up, T.d4, T.c3); blurPass(GLR.up, T.c3, T.c2); blurPass(GLR.up, T.c2, T.c); }
    // 3. canvas: sharp scene (live DOM) or transparent (declared), then one scissored glass pass per surface
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (base) drawBase(T.scene, cw, ch);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
    bindTex(0, T.scene.tex); bindTex(1, T.a.tex); bindTex(2, T.b.tex); bindTex(3, T.c.tex); bindTex(4, T.d4.tex);
    for (const s of cur) {
      const x = Math.floor((s.cx - s.hw - 34) * dpr), y = Math.floor(H - (s.cy + s.hh + 46) * dpr);
      gl.scissor(x, y, Math.ceil((s.hw * 2 + 68) * dpr), Math.ceil((s.hh * 2 + 80) * dpr));
      run(GLR.glass, null, p => {
        gl.uniform1i(U(p, 'u_scene'), 0); gl.uniform1i(U(p, 'u_b1'), 1); gl.uniform1i(U(p, 'u_b2'), 2); gl.uniform1i(U(p, 'u_b3'), 3); gl.uniform1i(U(p, 'u_lum'), 4);
        gl.uniform2f(U(p, 'u_css'), cw, ch); gl.uniform1f(U(p, 'u_dpr'), W / cw); gl.uniform4f(U(p, 'u_rect'), s.cx, s.cy, s.hw, s.hh);
        gl.uniform4f(U(p, 'u_a'), s.rad, s.blur, s.refr, s.press); gl.uniform4f(U(p, 'u_b'), s.dark, s.clear, 0, 0);
        const t = s.tint || [0, 0, 0, -1]; gl.uniform4f(U(p, 'u_tint'), t[0], t[1], t[2], t[3]);
      });
    }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  }
  function drawBase(tex, cw, ch) {
    bindTex(6, tex.tex);
    run(GLR.quad, null, p => { gl.uniform1i(U(p, 'u_tex'), 6); gl.uniform4f(U(p, 'u_box'), 0, 0, cw, ch); gl.uniform2f(U(p, 'u_css'), cw, ch); gl.uniform1f(U(p, 'u_dom'), 0); }, true);
  }

  /* ---------- renderer ---------- */
  const R = {
    name: 'webgl', everyFrame: true,
    probe() {
      try {
        const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return { ok: false, reason: 'no WebGL2 context' };
        const dbg = g.getExtension('WEBGL_debug_renderer_info'), info = dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
        const pr = build(g, 'glass', FS_GLASS); const lose = g.getExtension('WEBGL_lose_context'); lose && lose.loseContext();
        return pr ? { ok: true, reason: 'WebGL2 ok (' + info + '); html-in-canvas ' + (hicOK ? 'present' : 'absent') } : { ok: false, reason: 'glass shader failed to compile (see __glassErrors)' };
      } catch (e) { err('webgl: probe threw ' + e); return { ok: false, reason: 'probe threw: ' + e.message }; }
    },
    attach(s) { ensureCanvas(); S.set(s, { rect: null, p: null }); moveIn(); forced = true; },
    update(s, rect, p) { const v = S.get(s); if (v) { v.rect = rect; v.p = p; } },
    detach(s) {
      S.delete(s); forced = true;
      if (!S.size && canvas && !liveRoot) { canvas.remove(); canvas = null; gl = null; GLR = null; }     // last surface gone: no canvas left (the page releases live DOM itself)
    },
    covers,
    endFrame() {
      if (!canvas || !gl || lost || !GLR || !GLR.ok) return;
      cur = shapes();
      const cw = canvas.clientWidth, ch = canvas.clientHeight, hic = hicActive();
      let sig = cw + 'x' + ch + '@' + (window.devicePixelRatio || 1) + '|' + cur.map(s => [s.cx, s.cy, s.hw, s.hh, s.rad, s.blur, s.refr, s.press, s.dark, s.clear, s.tint].join()).join(';');
      let animated = false;
      if (!hic) for (const item of bdList()) { const r = item.element.getBoundingClientRect(); sig += '|' + [r.left, r.top, r.width, r.height].join(); if (item.source.type === 'canvas') animated = true; }
      if (sig === lastSig && !animated && !forced && !hic) return;   // live DOM may have scrolled: repaint every frame
      lastSig = sig; forced = false;
      if (hic) { try { canvas.requestPaint(); } catch (e) { err('webgl: requestPaint failed: ' + e); hicFailed = true; moveOut(); } }   // paint event draws
      else draw();
    },
    sources() { return hicActive() ? ['html-in-canvas'] : ['declared']; },
    hicSupported() { return hicOK && !hicFailed; },
    /* page calls once; the renderer moves the nodes in on attach and back out on detach (and remembers them) */
    adoptLiveDom(rootEl) { if (!hicOK) return false; liveRoot = rootEl; moveIn(); return true; },
    releaseLiveDom() { moveOut(); liveRoot = null; if (canvas && !S.size) { canvas.remove(); canvas = null; gl = null; GLR = null; } },
    get canvas() { return canvas; },
    get gl() { return gl; },
    hook: null,
  };
  window.GlassWebGL = R;
  G.register(R);
})();
