#!/usr/bin/env python3
"""Analyse glass-bench export files (fmt "glass-bench", ver 2 and 3; schema in bench.js header).

Usage:  python3 -I analyze.py [--json OUT.json] [--boot N] [--cells] FILE|LABEL=FILE ...
  - Leading junk before the first "{" is ignored (e.g. "iPhone.   {...").
  - A cut-off paste is detected; complete segments before the cut are salvaged.
  - Prints a compact text report; --json writes a merged summary (all devices) for later comparison.
  - --cells prints every cell (renderer x glass count x scenario); default prints a compact matrix.
  - ver 3 files add: ramp (max sustainable load per method and dimension, repeats), headroom (main-thread ms, GPU ms,
    long frames), refresh info, repeated fixed runs (rep), and a definite "can it see the page" result. Version 2 files
    have none of that: those sections print "not in file". With several files a cross-device comparison is printed.
  - ver 3 files may also hold "app": the Full app stress test (scripted app scene, DOM 300..3000 x glass 8..400). The report
    shows per renderer how many presets stay smooth (90% of frames at 60 fps) or usable (30 fps), and how many glass surfaces
    the wanted renderer really drew ("WebGL drew N of M"; fallbacks are named). Only renderers that drew at least half of the
    surfaces are credited with their speed; the wallpaper best case is shown but never ranked.
  - Ramp ranking rule: per method and dimension, the max level index of each complete run. Method A beats B when the
    mean index gap is larger than the run-to-run spread (max-min index over the repeats; 1 step when a method has only
    one run). Confidence: high = both have 2+ runs, medium = a single run but a gap of 2+ steps, otherwise "tie".
Stdlib only. Percentiles are recomputed from the raw series with the same nearest-rank rule as bench.js
(ceil(p*n)-1 on the sorted series) and compared with the stored values (tolerance = series rounding).
"""
import json, math, random, sys, statistics as st
from collections import Counter

METHODS = ['css', 'svg', 'webgl-declared', 'webgl-live']
SHORT = {'css': 'CSS', 'svg': 'SVG', 'webgl-declared': 'WebGL declared', 'webgl-live': 'WebGL live'}
SCEN = ['idle', 'scroll', 'anim']
BITS = {1: 'pointer', 2: 'scrolled', 4: 'FALLBACK', 8: 'CTX-LOST', 16: 'VISIBILITY', 32: 'auto-motion'}


# ----------------------------------------------------------------------------- loading
def load(path):
    """Return (data, load_info). data is None if nothing usable."""
    raw = open(path, encoding='utf-8', errors='replace').read()
    i = raw.find('{')
    info = {'file': path, 'bytes': len(raw.encode('utf-8', 'replace')), 'junk_before_json': raw[:i].strip() if i > 0 else '',
            'complete': False, 'error': None}
    if i < 0:
        info['error'] = 'no "{" in file'
        return None, info
    body = raw[i:]
    try:
        obj, end = json.JSONDecoder().raw_decode(body)
        info['complete'] = True
        info['trailing'] = body[end:].strip()[:40]
        return obj, info
    except json.JSONDecodeError as e:
        info['error'] = 'invalid JSON at char %d (%s); text ends with %r' % (e.pos, e.msg, body[-20:])
    # salvage: header keys + complete segment objects
    obj = {}
    k = body.find('"segments"')
    if k > 0:
        head = body[:k].rstrip().rstrip(',') + '}'
        try:
            obj = json.loads(head)
        except Exception:
            obj = {}
        a = body.find('[', k)
        segs, dec, pos = [], json.JSONDecoder(), a + 1
        while a > 0:
            while pos < len(body) and body[pos] in ' ,\n\r\t':
                pos += 1
            try:
                s, pos = dec.raw_decode(body, pos)
                segs.append(s)
            except Exception:
                break
        obj['segments'] = segs
        info['salvaged_segments'] = len(segs)
    return (obj or None), info


# ----------------------------------------------------------------------------- numbers
def q(sorted_a, p):
    n = len(sorted_a)
    return sorted_a[min(n - 1, max(0, math.ceil(p * n) - 1))]


def boot(series, fn, B, rnd):
    n = len(series)
    vals = sorted(fn([series[rnd.randrange(n)] for _ in range(n)]) for _ in range(B))
    return vals[int(0.05 * B)], vals[min(B - 1, int(0.95 * B))]


def p95f(a):
    return q(sorted(a), 0.95)


def meanf(a):
    return sum(a) / len(a)


def boot_diff(a, b, fn, B, rnd):
    """90% interval of fn(a)-fn(b), independent resampling."""
    na, nb = len(a), len(b)
    d = sorted(fn([a[rnd.randrange(na)] for _ in range(na)]) - fn([b[rnd.randrange(nb)] for _ in range(nb)]) for _ in range(B))
    return d[int(0.05 * B)], d[min(B - 1, int(0.95 * B))]


def quant_info(series):
    c = Counter(series)
    vals = sorted(c)
    return {'distinct': len(vals), 'top': [(v, n) for v, n in c.most_common(4)],
            'integer_ms': all(abs(v - round(v)) < 1e-9 for v in vals)}


def tagbits(seg):
    bits = 0
    for _, b in seg.get('tags', []):
        bits |= b
    return bits


# ----------------------------------------------------------------------------- ramp (ver 3)
DIMS = ['count', 'area', 'blur']
DIM_LABEL = {'count': 'surfaces', 'area': 'glass area', 'blur': 'blur radius'}


def lvl(dim, v):
    return '%d%%' % round(v * 100) if dim == 'area' else ('%g' % v)


def lname(dim, levels, i):
    return '<' + lvl(dim, levels[0]) if i < 0 else lvl(dim, levels[i])


def ramp_analysis(data):
    """Per method and dimension: max level per complete run, mean index, spread; ranking per dimension; headroom at a common level."""
    runs = data.get('ramp') or []
    A = {}
    for r in runs:
        A.setdefault(r['r'], {}).setdefault(r['dim'], {'runs': [], 'levels': r['levels']})['runs'].append(r)
    for m, dims in A.items():
        for dim, a in dims.items():
            done = [r for r in a['runs'] if r.get('stop') in ('lost', 'top')]
            idx = [r['maxIdx'] for r in done]
            top = len(a['levels']) - 1
            a['n'] = len(done)
            a['idx'] = idx
            a['mean'] = sum(idx) / len(idx) if idx else None
            a['spread'] = (max(idx) - min(idx)) if idx else 0
            a['capped'] = bool(done) and all(r['stop'] == 'top' for r in done)
            if not idx:
                a['text'] = ', '.join(sorted({r.get('stop', '?') for r in a['runs']}))
            elif a['capped']:
                a['text'] = '>=' + lname(dim, a['levels'], top)
            elif min(idx) == max(idx):
                a['text'] = lname(dim, a['levels'], idx[0])
            else:
                a['text'] = lname(dim, a['levels'], min(idx)) + '-' + lname(dim, a['levels'], max(idx))
    rank, wins, wdims = {}, {}, {}
    for dim in DIMS:
        rows = sorted([(m, d[dim]) for m, d in A.items() if dim in d and d[dim]['n']], key=lambda x: -x[1]['mean'])
        if not rows:
            continue
        entry = {'order': [(m, a['text'], a['mean']) for m, a in rows], 'winner': None, 'confidence': 'none', 'note': ''}
        if all(a['capped'] for _, a in rows):
            entry['note'] = 'nothing broke up to the top level'
        elif len(rows) < 2:
            entry['note'] = 'one method only'
        else:
            (m1, a1), (m2, a2) = rows[0], rows[1]
            noise = max(a1['spread'], a2['spread'], 1 if (a1['n'] < 2 or a2['n'] < 2) else 0)
            gap = a1['mean'] - a2['mean']
            if gap > noise:
                entry['winner'] = m1
                entry['confidence'] = 'high' if (a1['n'] >= 2 and a2['n'] >= 2) else 'medium'
                entry['note'] = '%s %s vs %s %s: gap %.1f steps > noise %d' % (SHORT[m1], a1['text'], SHORT[m2], a2['text'], gap, noise)
                wins[m1] = wins.get(m1, 0) + 1
                wdims.setdefault(m1, []).append(dim)
            else:
                entry['note'] = 'tie: gap %.1f steps <= noise %d (%s %s, %s %s)' % (gap, noise, SHORT[m1], a1['text'], SHORT[m2], a2['text'])
        rank[dim] = entry
    # headroom: main-thread and GPU ms at the largest surface count every method held
    head = None
    cnt = [(m, d['count']) for m, d in A.items() if 'count' in d and d['count']['n']]
    if cnt:
        ci = max(0, min(min(a['idx']) for _, a in cnt))
        level = cnt[0][1]['levels'][ci]
        per = {}
        for m, a in cnt:
            rows = [s for r in a['runs'] for s in r.get('steps', []) if s.get('l') == level]
            ms = [s['cpu'][0] + s['cpu'][1] for s in rows if s.get('cpu')]
            gp = [s['gpu']['mean'] for s in rows if s.get('gpu')]
            per[m] = {'ms': (sum(ms) / len(ms)) if ms else None, 'spread': (max(ms) - min(ms)) if len(ms) > 1 else None, 'n': len(ms),
                      'gpu_ms': (sum(gp) / len(gp)) if gp else None}
        head = {'level': level, 'per': per}
        vals = sorted([(v['ms'], m) for m, v in per.items() if v['ms'] is not None])
        if len(vals) >= 2:
            floor = max(0.15, 0.1 * vals[0][0])
            noise = max(floor, per[vals[0][1]]['spread'] or 0, per[vals[1][1]]['spread'] or 0)
            head['winner'] = vals[0][1] if vals[1][0] - vals[0][0] > noise else None
            head['noise_ms'] = round(noise, 2)
    broke = any(not e['note'].startswith('nothing broke') for e in rank.values())
    ws = sorted(wins, key=lambda m: -wins[m])
    if not runs:
        verdict = None
    elif not broke:
        verdict = 'nothing broke under the heaviest load tested: load cannot rank the methods' + ((' (lowest main-thread cost: %s)' % SHORT[head['winner']]) if head and head.get('winner') else '')
    elif not ws:
        verdict = 'no measurable difference between the methods under load'
    elif len(ws) == 1 or wins[ws[0]] > wins[ws[1]]:
        verdict = 'fastest = %s (wins %s)' % (SHORT[ws[0]], ', '.join(DIM_LABEL[d] for d in wdims[ws[0]]))
    else:
        verdict = 'no single winner: ' + '; '.join('%s wins %s' % (SHORT[m], ', '.join(DIM_LABEL[d] for d in wdims[m])) for m in ws)
    return {'present': bool(runs), 'agg': {m: {d: {k: v for k, v in a.items() if k != 'runs'} for d, a in dims.items()} for m, dims in A.items()},
            'rank': rank, 'headroom': head, 'verdict': verdict, 'n_runs': len(runs), 'stops': dict(Counter(r.get('stop') for r in runs)),
            'steps_total': sum(len(r.get('steps', [])) for r in runs), 'runs': runs}


# ----------------------------------------------------------------------------- full app (ver 3, added later: data["app"])
APP_NAME = {'css': 'CSS', 'svg': 'SVG', 'webgl-dom': 'WebGL (page DOM)', 'webgl-live': 'WebGL live DOM', 'webgl-wall': 'WebGL best case (wallpaper)'}
APP_ORDER = ['css', 'svg', 'webgl-dom', 'webgl-live', 'webgl-wall']


def app_analysis(data):
    """Per renderer: presets in order, how far it stays smooth / usable, what WebGL really drew. Ranking over the real renderers
    (the wallpaper variant is a best case and is never ranked). Rule: score = number of consecutive presets (from the lightest)
    with 90% of frames at 60 fps (smooth). A beats B when the score gap is 2+ presets (medium confidence), 1 preset = low, 0 = tie.
    A renderer is only credited with its speed if it drew at least half of the surfaces itself."""
    a = data.get('app')
    if not a or not a.get('results'):
        return {'present': False}
    by = {}
    for r in a['results']:
        by.setdefault(r['r'], []).append(r)
    out = {'present': True, 'preset': a.get('preset'), 'timeline_ms': a.get('timelineMs'), 'renderers': {}, 'rank': None}
    for k, rows in by.items():
        smooth = usable = 0
        for r in rows:
            if not r.get('err') and (r.get('pct60') or 0) >= 90 and smooth == rows.index(r):
                smooth += 1
            if not r.get('err') and (r.get('pct30') or 0) >= 90 and usable == rows.index(r):
                usable += 1
        heavy = rows[-1]
        drew = [((x.get('drewVisible'), x.get('glassVisible')) if x.get('glassVisible') else (x.get('drew'), x.get('glass'))) for x in rows]   # share of the ON-SCREEN surfaces
        credit = all((d or 0) * 2 >= (g or 1) for d, g in drew)
        out['renderers'][k] = {'rows': rows, 'smooth_presets': smooth, 'usable_presets': usable, 'n_presets': len(rows), 'heavy': heavy, 'credited': credit,
                               'worst_drew_share': min(((d or 0) / g for d, g in drew if g), default=None)}
    real = [k for k in out['renderers'] if k != 'webgl-wall']
    if len(real) > 1:
        order = sorted(real, key=lambda k: (-out['renderers'][k]['smooth_presets'], -out['renderers'][k]['usable_presets']))
        top, nxt = order[0], order[1]
        gap = out['renderers'][top]['smooth_presets'] - out['renderers'][nxt]['smooth_presets']
        win = top if gap >= 1 else None
        out['rank'] = {'order': order, 'winner': win, 'gap': gap, 'confidence': 'medium' if gap >= 2 else 'low' if gap == 1 else 'none',
                       'note': 'single run per preset', 'winner_credited': out['renderers'][top]['credited'] if win else None}
    return out


def report_app(dev, p):
    ap = dev['app']
    p('-- FULL APP (scripted app scene on the glass-switch components; DOM nodes / glass surfaces per preset)')
    if not ap['present']:
        p('  not in file (older export)')
        return
    p('  preset %s, scripted timeline %s ms; smooth = 90%% of frames <= 20 ms, usable = 90%% <= 36.7 ms; drew = surfaces the wanted renderer really drew in the busy moment' % (ap['preset'], ap['timeline_ms']))
    for k in APP_ORDER + [x for x in ap['renderers'] if x not in APP_ORDER]:
        if k not in ap['renderers']:
            continue
        e = ap['renderers'][k]
        p('  %s: smooth up to preset %d of %d, usable up to %d%s' % (APP_NAME.get(k, k), e['smooth_presets'], e['n_presets'], e['usable_presets'], '' if e['credited'] else '  [drew under half of the surfaces: speed NOT credited to this renderer]'))
        for r in e['rows']:
            if r.get('err') and r.get('fps') is None:
                p('      %4s DOM / %3s glass: %s' % (r.get('dom'), r.get('glassWanted'), r['err']))
                continue
            fell = ', '.join('%s %s' % (v, n) for n, v in (r.get('fell') or {}).items())
            why = '; '.join('%sx %s' % (v, n) for n, v in (r.get('reasons') or {}).items())
            p('      %4s DOM (%s nodes) / %3s glass (%s real, %s visible): drew %s of %s (on screen %s of %s)%s | %s fps, p50 %s p95 %s p99 %s | 60+ %s%% 30+ %s%% worst-1s %s fps | main %s ms gpu %s | %s%s' % (
                r.get('dom'), r.get('nodes'), r.get('glassWanted'), r.get('glass'), r.get('glassVisible'), r.get('drew'), r.get('glass'), r.get('drewVisible'), r.get('glassVisible'), (' (fell back: ' + fell + (' <- ' + why if why else '') + ')') if fell else '',
                fmt(r.get('fps'), 0), fmt(r.get('p50')), fmt(r.get('p95')), fmt(r.get('p99')), fmt(r.get('pct60'), 0), fmt(r.get('pct30'), 0), fmt(r.get('worst1s'), 0),
                fmt(sum(r['cpu'][:2]), 2) if r.get('cpu') else '-', fmt(r['gpu']['mean'], 2) if r.get('gpu') else '-', r.get('verdict'), ' [%s]' % r['err'] if r.get('err') else ''))
    rk = ap['rank']
    if rk:
        p('  ranking (real renderers, wallpaper best case excluded): %s | winner %s | confidence %s (gap %d preset%s, %s)' % (
            ' > '.join(APP_NAME.get(k, k) for k in rk['order']), APP_NAME.get(rk['winner'], '-') if rk['winner'] else '-', rk['confidence'], rk['gap'], '' if rk['gap'] == 1 else 's', rk['note']))
        if rk['winner'] and not rk['winner_credited']:
            p('  NOTE: the winner drew under half of the surfaces itself, so the ranking mostly measures its fallbacks.')
    live, dom, wall = ap['renderers'].get('webgl-live'), ap['renderers'].get('webgl-dom'), ap['renderers'].get('webgl-wall')
    for lab, e in (('live DOM', live), ('page not visible to it', dom), ('best case wallpaper', wall)):
        if e and e['heavy'].get('glass') is not None:
            h = e['heavy']
            p('  WebGL %s drew %s of %s surfaces (%s of %s on screen) at the heaviest preset (%s DOM / %s glass)' % (lab, h.get('drew'), h.get('glass'), h.get('drewVisible'), h.get('glassVisible'), h.get('dom'), h.get('glassWanted')))
    if dev['env'].get('gpuClass') == 'software':
        p('  (software rendering: numbers only show that the test works)')


def repeat_spread(segs_all):
    """Run-to-run spread of the fixed matrix when it was repeated (rep field)."""
    cells = {}
    for s in segs_all:
        if s.get('p95') is None or s.get('ok') is False:
            continue
        cells.setdefault((s['r'], s['n'], s['s']), []).append(s)
    out = []
    for (r, n, sc), ss in sorted(cells.items()):
        if len(ss) < 2:
            continue
        p = [s['p95'] for s in ss]
        f = [s['fps'] for s in ss]
        c = [s['cpu'][0] + s['cpu'][1] for s in ss if s.get('cpu')]
        out.append({'r': r, 'n': n, 's': sc, 'runs': len(ss), 'p95': [min(p), max(p)], 'fps': [min(f), max(f)], 'cpu': [min(c), max(c)] if len(c) > 1 else None})
    return out


# ----------------------------------------------------------------------------- per device
def analyse(data, info, label, B):
    rnd = random.Random(12345)
    env = data.get('env', {})
    segs_all = [s for s in data.get('segments', []) if s.get('kind') == 'run']
    segs = [s for s in segs_all if not s.get('rep')]          # first run of the fixed matrix; repeats (rep > 0) are analysed in repeat_spread
    dev = {'label': label, 'file': info['file'], 'load': info, 'when': data.get('when'), 'refresh_stored_ms': data.get('refreshMs'), 'ver': data.get('ver'),
           'env': {k: env.get(k) for k in ['browser', 'version', 'os', 'ua', 'gpu', 'gpuVendor', 'gpuClass', 'webgl1', 'webgl2', 'htmlInCanvas',
                                           'htmlInCanvasUsable', 'backdropFilter', 'engine', 'svgLens', 'refreshHz', 'refreshMs', 'refresh', 'gpuTimer', 'dpr', 'viewport', 'screen',
                                           'cores', 'memoryGB', 'touchPoints', 'maxTextureSize', 'battery', 'keepAwake', 'reducedTransparency',
                                           'reducedMotion', 'lowPowerMode']},
           'settings': data.get('settings'), 'visual': data.get('visual'), 'events': data.get('events', []), 'flags': [],
           'headroom': data.get('headroom'), 'sections': data.get('sections'), 'ramp': ramp_analysis(data), 'app': app_analysis(data), 'repeats': repeat_spread(segs_all)}
    flags = dev['flags']
    if not info['complete']:
        flags.append('FILE INCOMPLETE: ' + str(info['error']))
    # inferred refresh interval: the floor the idle cells settle on
    idle_p50 = [s['p50'] for s in segs if s['s'] == 'idle' and s.get('p50')]
    ref = st.median(idle_p50) if idle_p50 else (data.get('refreshMs') or 16.7)
    allser = [x for s in segs for x in s.get('series', [])]
    dev['ref_inferred_ms'] = round(ref, 2)
    dev['min_frame_ms'] = min(allser) if allser else None
    dev['share_below_0.8ref'] = round(sum(1 for x in allser if x < 0.8 * ref) / len(allser), 4) if allser else None
    dev['quantisation'] = quant_info(allser) if allser else None
    if data.get('refreshMs') and abs(data['refreshMs'] - ref) > 1:
        flags.append('stored refreshMs %.1f differs from inferred %.1f' % (data['refreshMs'], ref))
    hz_cap = 1000 / ref
    cells = []
    for s in segs:
        ser = s.get('series') or []
        c = {'r': s['r'], 'n': s['n'], 's': s['s'], 'id': s.get('id'), 't0': s.get('t0'), 'ok': s.get('ok'), 'note': s.get('note'),
             'frames': s.get('frames'), 'fps': s.get('fps'), 'p50': s.get('p50'), 'p95': s.get('p95'), 'p99': s.get('p99'), 'max': s.get('max'),
             'over': s.get('over'), 'busy': s.get('busy'), 'loaf': s.get('loaf'), 'lt': s.get('lt'), 'cpu': s.get('cpu'), 'gpu': s.get('gpu'), 'flags': []}
        if not ser:
            c['flags'].append('no series')
            cells.append(c)
            continue
        srt = sorted(ser)
        n = len(ser)
        c['re'] = {'fps': round(1000 * n / sum(ser), 2), 'p50': q(srt, .5), 'p95': q(srt, .95), 'p99': q(srt, .99), 'max': srt[-1],
                   'over': sum(1 for x in ser if x > 1.5 * (data.get('refreshMs') or ref))}
        tol = 0.11 if not quant_info(ser)['integer_ms'] else 0.51
        for k in ('p50', 'p95', 'p99', 'max'):
            if s.get(k) is not None and abs(s[k] - c['re'][k]) > tol:
                c['flags'].append('MISMATCH %s stored %s vs recomputed %s' % (k, s[k], c['re'][k]))
        if abs((s.get('fps') or 0) - c['re']['fps']) > 0.15:
            c['flags'].append('MISMATCH fps stored %s vs recomputed %s' % (s.get('fps'), c['re']['fps']))
        if s.get('over') is not None and s['over'] != c['re']['over']:
            c['flags'].append('MISMATCH over stored %s vs recomputed %s' % (s['over'], c['re']['over']))
        if s.get('frames') != n:
            c['flags'].append('frames field %s != series length %d' % (s.get('frames'), n))
        c['p95_ci'] = [round(v, 2) for v in boot(ser, p95f, B, rnd)]
        c['mean_ms'] = round(meanf(ser), 2)
        c['mean_ci'] = [round(v, 2) for v in boot(ser, meanf, B, rnd)]
        c['capped'] = bool(c['re']['fps'] >= 0.95 * hz_cap and c['re']['over'] <= 0.02 * n)
        third = max(1, n // 3)
        c['drift_ms'] = round(meanf(ser[-third:]) - meanf(ser[:third]), 2)
        c['short_frames'] = sum(1 for x in ser if x < 0.8 * ref)
        if n < 60:
            c['flags'].append('only %d frames' % n)
        if c['re']['fps'] > 1.03 * hz_cap:
            c['flags'].append('fps %.1f above cap: timestamp jitter' % c['re']['fps'])
        if c['short_frames'] > 0.1 * n:
            c['flags'].append('%d frames <0.8x refresh (jitter)' % c['short_frames'])
        tb = tagbits(s)
        for b, nm in BITS.items():
            if tb & b and b in (4, 8, 16):
                c['flags'].append('tag ' + nm)
        if s.get('ok') is False:
            c['flags'].append('not ok: %s' % s.get('note'))
        c['busy_mean'] = (s.get('busy') or [None])[0]
        cells.append(c)
    dev['cells'] = cells
    # missing cells
    have = {(c['r'], c['n'], c['s']) for c in cells}
    want = [(r, n, sc) for r in METHODS for n in (1, 4, 12) for sc in SCEN]
    dev['missing'] = []
    st_vis = data.get('visual') or {}
    for r in METHODS:
        miss = [(n, sc) for (rr, n, sc) in want if rr == r and (rr, n, sc) not in have]
        if miss:
            reason = (st_vis.get(r) or {}).get('reason') or (data.get('overhead', {}).get(r) or {}).get('note') or 'not recorded'
            dev['missing'].append({'r': r, 'cells': len(miss), 'reason': reason, 'visual_status': (st_vis.get(r) or {}).get('status')})
    # run-level drift: cell mean frame time versus time in run
    ordered = sorted([c for c in cells if c.get('mean_ms') and c['t0'] is not None], key=lambda c: c['t0'])
    if len(ordered) >= 6:
        xs = [c['t0'] / 60000 for c in ordered]
        ys = [c['mean_ms'] for c in ordered]
        mx, my = meanf(xs), meanf(ys)
        den = sum((x - mx) ** 2 for x in xs)
        slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den if den else 0
        k = max(3, len(ordered) // 4)
        dev['drift'] = {'minutes': round((ordered[-1]['t0'] - ordered[0]['t0']) / 60000, 2), 'slope_ms_per_min': round(slope, 3),
                        'first_q_p50': st.median([c['p50'] for c in ordered[:k]]), 'last_q_p50': st.median([c['p50'] for c in ordered[-k:]]),
                        'max_within_cell_drift_ms': max(c['drift_ms'] for c in ordered)}
    # events
    evs = dev['events']
    for e in evs:
        if e.get('ev') in ('tab-hidden', 'context-lost', 'fallback', 'renderer-switch'):
            flags.append('event %s at t=%s ms' % (e['ev'], e.get('t')))
    ka = env.get('keepAwake') or {}
    if ka.get('hiddenDuringRun'):
        flags.append('page was hidden during the run (%s times)' % ka.get('hiddenCount'))
    # overhead
    dev['overhead'] = data.get('overhead', {})
    # idle cost
    dev['idle'] = {}
    for r in METHODS:
        row = [c for c in cells if c['r'] == r and c['s'] == 'idle' and c.get('re')]
        if row:
            dev['idle'][r] = {'fps_mean': round(meanf([c['re']['fps'] for c in row]), 2), 'busy_mean_ms': round(meanf([c['busy_mean'] or 0 for c in row]), 2),
                              'worst_p99': max(c['re']['p99'] for c in row)}
    # method comparison per scenario and n
    comp = {}
    for sc in SCEN:
        for n in (1, 4, 12):
            row = [c for c in cells if c['s'] == sc and c['n'] == n and c.get('re')]
            if len(row) < 2:
                continue
            row.sort(key=lambda c: (c['re']['p95'], c['mean_ms']))
            best = row[0]
            entry = {'order': [(c['r'], c['re']['p95'], c['re']['fps']) for c in row], 'all_capped': all(c['capped'] for c in row), 'vs_best': {}}
            sers = {c['r']: next(s for s in segs if s.get('id') == c['id'])['series'] for c in row}
            for c in row[1:]:
                dp = boot_diff(sers[c['r']], sers[best['r']], p95f, B, rnd)
                dm = boot_diff(sers[c['r']], sers[best['r']], meanf, B, rnd)
                entry['vs_best'][c['r']] = {'d_p95': round(c['re']['p95'] - best['re']['p95'], 2), 'd_p95_ci': [round(dp[0], 2), round(dp[1], 2)],
                                            'd_mean': round(c['mean_ms'] - best['mean_ms'], 2), 'd_mean_ci': [round(dm[0], 2), round(dm[1], 2)],
                                            'distinguishable': bool(dm[0] > 0 or dm[1] < 0)}
            comp['%s/%d' % (sc, n)] = entry
    dev['compare'] = comp
    # scaling 1 -> 12
    sc_t = {}
    for r in METHODS:
        for sc in SCEN:
            g = {c['n']: c for c in cells if c['r'] == r and c['s'] == sc and c.get('re')}
            if 1 in g and 12 in g:
                sc_t['%s/%s' % (r, sc)] = {'p95': [g[n]['re']['p95'] for n in (1, 4, 12) if n in g], 'mean_ms': [g[n]['mean_ms'] for n in (1, 4, 12) if n in g],
                                           'fps': [g[n]['re']['fps'] for n in (1, 4, 12) if n in g]}
    dev['scaling'] = sc_t
    dev['capped_cells'] = {'capped': sum(1 for c in cells if c.get('capped')), 'total': sum(1 for c in cells if c.get('re')),
                           'not_capped': ['%s %d %s' % (c['r'], c['n'], c['s']) for c in cells if c.get('re') and not c['capped']]}
    # noise estimate from calibration A/B/C (same motion, three observation modes)
    ds = []
    for r, o in dev['overhead'].items():
        if isinstance(o, dict) and 'bare' in o:
            ms = [o[k]['mean'] for k in ('bare', 'rec', 'recHud')]
            ds.append(max(ms) - min(ms))
    dev['calib_spread_ms'] = {'median': round(st.median(ds), 2), 'max': round(max(ds), 2)} if ds else None
    return dev


# ----------------------------------------------------------------------------- text report
def label_of(data, path):
    e = data.get('env', {})
    return '%s %s / %s' % (e.get('browser', '?'), (e.get('version') or '?').split('.')[0], e.get('os', '?'))


def fmt(v, d=1):
    return '-' if v is None else ('%.*f' % (d, v))


def report(dev, show_cells):
    o = []
    p = o.append
    e = dev['env']
    p('=' * 100)
    p('DEVICE: %s   [%s]' % (dev['label'], dev['file']))
    L = dev['load']
    p('file: %d bytes, JSON %s%s%s' % (L['bytes'], 'complete' if L['complete'] else 'INCOMPLETE (%s)' % L['error'],
                                        ', junk before JSON: %r' % L['junk_before_json'] if L['junk_before_json'] else '',
                                        ', salvaged %d segments' % L['salvaged_segments'] if 'salvaged_segments' in L else ''))
    p('run: %s, %d cells with series, %s' % (dev['when'], sum(1 for c in dev['cells'] if c.get('re')),
                                              'run length %.1f min' % dev['drift']['minutes'] if dev.get('drift') else ''))
    p('-- environment')
    p('  browser %s %s | OS %s | GPU %s (%s, class %s)' % (e['browser'], e['version'], e['os'], e['gpu'], e['gpuVendor'], e['gpuClass']))
    p('  UA: %s' % e['ua'])
    p('  refresh: stored %s ms (%s Hz) | inferred from idle frames %s ms (%.1f Hz) | min frame in whole run %s ms'
      % (dev['refresh_stored_ms'], e['refreshHz'], dev['ref_inferred_ms'], 1000 / dev['ref_inferred_ms'], dev['min_frame_ms']))
    p('  DPR %s | viewport %s | screen %s | cores %s | memory GB %s | touch %s | max texture %s' % (e['dpr'], e['viewport'], e['screen'], e['cores'], e['memoryGB'], e['touchPoints'], e['maxTextureSize']))
    p('  webgl1 %s webgl2 %s htmlInCanvas %s (usable %s) backdropFilter %s svgLens %s' % (e['webgl1'], e['webgl2'], e['htmlInCanvas'], e['htmlInCanvasUsable'], e['backdropFilter'], json.dumps(e['svgLens'])))
    p('  battery %s | reducedTransparency %s reducedMotion %s | lowPowerMode: %s' % (e['battery'], e['reducedTransparency'], e['reducedMotion'], e['lowPowerMode']))
    ka = e['keepAwake'] or {}
    p('  keep-awake: %s, hidden during run: %s (count %s)%s' % (ka.get('method'), ka.get('hiddenDuringRun'), ka.get('hiddenCount'), ', error: ' + ka['error'] if ka.get('error') else ''))
    p('  events: %s' % json.dumps(dev['events']))
    p('-- "can it see the page" (visual) results')
    for r in METHODS:
        v = (dev['visual'] or {}).get(r)
        p('  %-15s %s' % (SHORT[r], json.dumps(v) if v else 'not in file'))
    if dev.get('ver') and dev['ver'] >= 3:
        p('  (ver 3: ok/fail/cannot/disputed are definite; how = readPixels (WebGL reads its own canvas), human (CSS/SVG, one-tap answer), api; wait = nobody answered / check not run)')
    else:
        p('  (ver 2 file: status "wait" = never confirmed ok. Cause: the bench rebuilt the check panels right before building the export, which reset every state to "wait")')
    rf = e.get('refresh')
    if rf:
        p('  animation rate: %s Hz (nominal %s, p10-p90 frame %s-%s ms, %s frames over %s s)%s' % (rf.get('hz'), rf.get('nominalHz'), rf.get('p10ms'), rf.get('p90ms'), rf.get('frames'), rf.get('seconds'), ' | CAP: %s: %s' % (rf['cap'], rf.get('note')) if rf.get('cap') else ''))
    gt = e.get('gpuTimer')
    if gt:
        p('  GPU timer query: %s' % ('yes' if gt.get('supported') else 'no (%s)' % gt.get('reason')))
    p('-- missing cells')
    p('  ' + ('; '.join('%s: %d cells (%s, visual status %s)' % (SHORT[m['r']], m['cells'], m['reason'], m['visual_status']) for m in dev['missing']) or 'none'))
    if dev['quantisation']:
        p('-- timer quantisation: %d distinct frame values, integer ms: %s, most common %s; frames <0.8x refresh: %.1f%%'
          % (dev['quantisation']['distinct'], dev['quantisation']['integer_ms'], dev['quantisation']['top'], 100 * (dev['share_below_0.8ref'] or 0)))
    else:
        p('-- timer quantisation: no fixed-matrix series in this file')
    d = dev.get('drift')
    if d:
        p('-- thermal/power drift: cell mean frame time slope %+.3f ms/min over %.1f min; median p50 first quarter %s -> last quarter %s ms; worst within-cell drift (last third - first third) %+.2f ms'
          % (d['slope_ms_per_min'], d['minutes'], d['first_q_p50'], d['last_q_p50'], d['max_within_cell_drift_ms']))
    cc = dev['capped_cells']
    p('-- headroom: %d of %d cells hold the refresh cap (fps >= 95%% of %.1f and <=2%% slow frames). Not capped: %s'
      % (cc['capped'], cc['total'], 1000 / dev['ref_inferred_ms'], ', '.join(cc['not_capped']) or 'none'))
    p('-- idle (nothing moves): frames still come at the rAF rate because the bench loop itself runs rAF; this measures cadence, not repaint cost')
    for r, v in dev['idle'].items():
        p('  %-15s mean fps %s  busy %s ms  worst p99 %s ms' % (SHORT[r], v['fps_mean'], v['busy_mean_ms'], v['worst_p99']))
    p('-- cells: fps | p50 p95 [p95 90%% CI] p99 | slow(>1.5x ref) | busy ms | long frames(loaf n/ms) | flags')
    for r in METHODS:
        for n in (1, 4, 12):
            for sc in SCEN:
                c = next((c for c in dev['cells'] if c['r'] == r and c['n'] == n and c['s'] == sc), None)
                if not c or not c.get('re'):
                    continue
                if not show_cells and n == 4:
                    continue
                lo = c['loaf']
                p('  %-14s %2d %-6s %5.1f | %5s %5s [%s-%s] %5s | %2s/%-3s | %4s | %s | %s%s' % (
                    SHORT[r], n, sc, c['re']['fps'], fmt(c['re']['p50']), fmt(c['re']['p95']), fmt(c['p95_ci'][0]), fmt(c['p95_ci'][1]), fmt(c['re']['p99']),
                    c['over'], c['frames'], fmt(c['busy_mean'], 2), ('%s/%s' % (lo[0], lo[1])) if lo else 'n/a', '' if c['capped'] else 'NOT-CAPPED ', '; '.join(c['flags'])))
    if not show_cells:
        p('  (n=4 rows hidden; use --cells)')
    bad = [(c['r'], c['n'], c['s'], f) for c in dev['cells'] for f in c['flags'] if f.startswith('MISMATCH')]
    p('-- stored vs recomputed percentiles: %s' % ('%d mismatches: %s' % (len(bad), bad) if bad else 'all %d cells match' % sum(1 for c in dev['cells'] if c.get('re'))))
    p('-- recording / HUD overhead (calibration, 4 glass, ms per frame; noise = sign flips and spread)')
    for r, ov in dev['overhead'].items():
        if 'bare' in ov:
            p('  %-15s bare %s  rec %s  +HUD %s | dRec mean %+.2f p95 %+.2f | dRecHud mean %+.2f p95 %+.2f | frames %s/%s/%s'
              % (SHORT.get(r, r), ov['bare']['mean'], ov['rec']['mean'], ov['recHud']['mean'], ov['dRec']['mean'], ov['dRec']['p95'], ov['dRecHud']['mean'], ov['dRecHud']['p95'],
                 ov['bare']['frames'], ov['rec']['frames'], ov['recHud']['frames']))
        else:
            p('  %-15s %s' % (SHORT.get(r, r), ov))
    p('  calibration spread of mean frame time across the 3 identical runs per method: %s' % dev['calib_spread_ms'])
    p('-- method comparison (lowest p95 first; "d" = vs best, 90%% bootstrap interval of the mean difference; frames treated as independent)')
    for k, en in dev['compare'].items():
        order = ' < '.join('%s %.1f (%.1f fps)' % (SHORT[r], p95, f) for r, p95, f in en['order'])
        extra = '; '.join('%s: dmean %+.2f [%+.2f,%+.2f] %s' % (SHORT[r], v['d_mean'], v['d_mean_ci'][0], v['d_mean_ci'][1], 'DISTINCT' if v['distinguishable'] else 'tie') for r, v in en['vs_best'].items())
        if not show_cells and k.endswith('/4'):
            continue
        p('  %-9s %s%s' % (k, order, '  [all capped]' if en['all_capped'] else ''))
        if not en['all_capped'] or show_cells:
            p('            ' + extra)
    p('-- scaling 1 -> 4 -> 12 glass (p95 ms | fps)')
    for k, v in dev['scaling'].items():
        r, sc = k.split('/')
        p('  %-15s %-6s p95 %s | fps %s' % (SHORT[r], sc, ' -> '.join(fmt(x) for x in v['p95']), ' -> '.join(fmt(x) for x in v['fps'])))
    p('-- parts of the run (ver 3, newer files)')
    sc = dev.get('sections')
    if sc:
        for n, s in sc.items():
            p('  %-7s %s' % (n, ('ran' + (' (%s)' % s['note'] if s.get('note') else '')) if s.get('ran') else 'NOT RUN: %s%s' % (s.get('why'), ' (partial data kept)' if s.get('partial') else '')))
    else:
        p('  not in file')
    p('  engine: %s | svg lens: %s' % (dev['env'].get('engine') or 'not in file', (dev['env'].get('svgLens') or {}).get('note') or 'ok'))
    report_ramp(dev, p)
    report_app(dev, p)
    p('-- device flags')
    for f in dev['flags'] or ['none']:
        p('  ' + f)
    return '\n'.join(o)


def report_ramp(dev, p):
    ra = dev['ramp']
    p('-- run-to-run spread of the repeated fixed matrix')
    if dev['repeats']:
        for c in dev['repeats']:
            p('  %-15s %2d %-6s runs %d | p95 %s-%s ms | fps %s-%s%s' % (SHORT[c['r']], c['n'], c['s'], c['runs'], fmt(c['p95'][0]), fmt(c['p95'][1]), fmt(c['fps'][0], 0), fmt(c['fps'][1], 0),
                                                                    ' | main ms %s-%s' % (fmt(c['cpu'][0], 2), fmt(c['cpu'][1], 2)) if c['cpu'] else ''))
    else:
        p('  not in file (single run per cell)')
    cpu_cells = [c for c in dev['cells'] if c.get('cpu')]
    p('-- main-thread cost per frame, fixed matrix (Glass loop + bench callback, ms) and GPU ms (WebGL timer query)')
    if cpu_cells:
        for r in METHODS:
            row = [c for c in cpu_cells if c['r'] == r and c['s'] == 'anim']
            if row:
                p('  %-15s moving: %s' % (SHORT[r], ' | '.join('%d glass: %.2f (%.2f + %.2f)%s' % (c['n'], c['cpu'][0] + c['cpu'][1], c['cpu'][0], c['cpu'][1], ' gpu %.2f' % c['gpu']['mean'] if c.get('gpu') else '') for c in sorted(row, key=lambda x: x['n']))))
    else:
        p('  not in file (ver 2: only "busy" = script ms before the bench callback exists)')
    hd = dev.get('headroom') or {}
    if hd.get('gpuApprox'):
        p('  approximate GPU time (gl.finish pass, includes CPU submit): ' + ', '.join('%s %.2f ms' % (SHORT.get(m, m), v['mean']) for m, v in hd['gpuApprox'].items() if v.get('mean') is not None))
    p('-- RAMP (max sustainable load before the frame budget is lost)')
    if not ra['present']:
        p('  not in file (ver 2: no ramp). The 60 Hz cap hides differences in those files, see docs/hig/12-benchmark-results.md')
        return
    p('  %d ramps, %d steps, stops: %s' % (ra['n_runs'], ra['steps_total'], ra['stops']))
    for m, dims in ra['agg'].items():
        p('  %-15s %s' % (SHORT.get(m, m), ' | '.join('%s: %s (idx %s)' % (DIM_LABEL[d], dims[d]['text'], dims[d]['idx']) for d in DIMS if d in dims)))
    p('  ranking per dimension (confidence: high = 2+ runs each and gap beyond spread; medium = single run, gap 2+ steps; none = tie / nothing broke):')
    for d, e in ra['rank'].items():
        p('    %-12s %s | winner %s | confidence %s | %s' % (DIM_LABEL[d], ' > '.join('%s %s' % (SHORT[m], t) for m, t, _ in e['order']), SHORT.get(e['winner'], '-') if e['winner'] else '-', e['confidence'], e['note']))
    h = ra['headroom']
    if h:
        p('  headroom at %s surfaces (largest count every method held): %s%s' % (h['level'], ', '.join('%s main %s ms%s' % (SHORT[m], fmt(v['ms'], 2), ' gpu %s ms' % fmt(v['gpu_ms'], 2) if v['gpu_ms'] is not None else '') for m, v in h['per'].items()),
                                                                              ' | lowest main-thread: %s (noise %s ms)' % (SHORT[h['winner']], h.get('noise_ms')) if h.get('winner') else ' | main-thread: no measurable difference (noise %s ms)' % h.get('noise_ms')))
    p('  VERDICT: %s' % ra['verdict'])
    if dev['env'].get('gpuClass') == 'software':
        p('  (software rendering: numbers only show that the test works)')
    p('  step tables (level: fps / p50 / p95 / dropped%% / main ms / gpu ms [first try])')
    for r in sorted(ra['runs'], key=lambda r: (DIMS.index(r['dim']), METHODS.index(r['r']) if r['r'] in METHODS else 9, r.get('rep') or 0)):
        p('   %s / %s / run %d: stop=%s max=%s%s' % (SHORT.get(r['r'], r['r']), DIM_LABEL[r['dim']], (r.get('rep') or 0) + 1, r.get('stop'), r.get('max'), ' (%s)' % r['why'] if r.get('why') else ''))
        for s in r.get('steps', []):
            p('      %6s: %5s / %5s / %5s / %4s%% / %5s / %5s%s%s' % (lvl(r['dim'], s['l']), fmt(s.get('fps'), 0), fmt(s.get('p50')), fmt(s.get('p95')), fmt(s.get('drop'), 0),
                                                                      fmt(s['cpu'][0] + s['cpu'][1], 2) if s.get('cpu') else '-', fmt(s['gpu']['mean'], 2) if s.get('gpu') else '-',
                                                                      ' [1st %s fps p95 %s]' % (fmt(s['a'][0], 0), fmt(s['a'][1])) if s.get('a') else '', ' LOST: %s' % s.get('why') if s.get('lost') else ''))


def cross_ramp(devs):
    """Compare devices: max sustainable load per method and the verdict per device (only devices with ramp data)."""
    rd = [d for d in devs if d['ramp']['present']]
    print('=' * 100)
    print('CROSS-DEVICE RAMP COMPARISON (%d of %d files have ramp data)' % (len(rd), len(devs)))
    if not rd:
        print('  no ramp data yet: the old ver 2 files cannot rank the methods (60 Hz cap)')
        return
    for dim in DIMS:
        print('  %s (max sustainable level; ">=" = nothing broke):' % DIM_LABEL[dim])
        for d in rd:
            row = ', '.join('%s %s' % (SHORT[m], a[dim]['text']) for m, a in d['ramp']['agg'].items() if dim in a)
            e = d['ramp']['rank'].get(dim)
            print('    %-32s %s%s' % (d['label'][:32], row, ' -> winner %s (%s)' % (SHORT[e['winner']], e['confidence']) if e and e['winner'] else ' -> no winner'))
    print('  verdict per device:')
    for d in rd:
        print('    %-32s %s%s' % (d['label'][:32], d['ramp']['verdict'], ' [software rendering]' if d['env'].get('gpuClass') == 'software' else ''))
    winners = {d['ramp']['verdict'].split(' (')[0] for d in rd if d['ramp']['verdict'] and d['ramp']['verdict'].startswith('fastest')}
    if len(rd) > 1:
        print('  same answer on every device: %s' % ('yes: ' + winners.pop() if len(winners) == 1 and all((d['ramp']['verdict'] or '').startswith('fastest') for d in rd) else 'no (see the lines above)'))


def main(argv):
    out_json, B, show_cells, files = None, 400, False, []
    it = iter(argv)
    for a in it:
        if a == '--json':
            out_json = next(it)
        elif a == '--boot':
            B = int(next(it))
        elif a == '--cells':
            show_cells = True
        elif a in ('-h', '--help'):
            print(__doc__)
            return 0
        else:
            files.append(a)
    if not files:
        print(__doc__)
        return 2
    devs = []
    for f in files:
        label = None
        if '=' in f and '/' not in f.split('=', 1)[0]:
            label, f = f.split('=', 1)
        data, info = load(f)
        if data is None:
            print('cannot read %s: %s' % (f, info['error']))
            continue
        dev = analyse(data, info, label or label_of(data, f), B)
        devs.append(dev)
        print(report(dev, show_cells))
    if len(devs) > 1:
        print('=' * 100)
        print('CROSS-DEVICE: p95 ms at 12 glass (lowest p95 first)')
        for sc in SCEN:
            print('  %-6s ' % sc + ' | '.join('%s: %s' % (d['label'][:22], (d['compare'].get('%s/12' % sc) or {}).get('order') and ', '.join('%s %.1f' % (SHORT[r], v) for r, v, _ in d['compare']['%s/12' % sc]['order'])) for d in devs))
    if len(devs) > 1:
        cross_ramp(devs)
    if out_json:
        with open(out_json, 'w') as fh:
            json.dump({'devices': devs}, fh, indent=1, default=str)
        print('merged summary written to', out_json)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
