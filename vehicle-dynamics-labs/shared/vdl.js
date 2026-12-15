/* Vehicle Dynamics Labs · shared UI helpers (classic script, window.VDL).
   Canvas colours come from the CSS tokens of /design/xallace-ui.css, canvas text uses
   Iosevka Charon Mono. Every lab loads this file before its own app.js. */
(function (root) {
  'use strict';
  const FONT = '"Iosevka Charon Mono", ui-monospace, monospace';
  const $ = (id) => document.getElementById(id);
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* numbers with a real minus sign */
  function fmt(v, dp = 2) {
    if (!isFinite(v)) return '—';
    const s = Number(v).toFixed(dp);
    return (/^-0\.?0*$/.test(s) ? s.slice(1) : s).replace('-', '−');
  }
  function sig(v, n = 3) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v), dp = Math.max(0, n - 1 - Math.floor(Math.log10(a)));
    return fmt(v, Math.min(dp, 6));
  }

  function colors() {
    return {
      paper: token('--draw-paper'), grid: token('--draw-grid'), ink: token('--draw-ink'), soft: token('--draw-ink-soft'),
      dim: token('--draw-dim'), fill: token('--draw-part-fill'), accent: token('--accent'), accentSoft: token('--accent-soft'),
      ok: token('--st-ok'), fail: token('--st-fail'), warn: token('--st-warn'), info: token('--st-info'),
      okBg: token('--ok-bg'), failBg: token('--fail-bg'), warnBg: token('--warn-bg'), infoBg: token('--info-bg'),
      vermilion: token('--ac-vermilion'), slate: token('--ac-slate'), emerald: token('--ac-emerald'),
      cyan: token('--ac-cyan'), ochre: token('--ac-ochre')
    };
  }

  /* canvas with devicePixelRatio scaling, paper and 24 px grid; null when hidden */
  function setup(cv, grid = true) {
    if (!cv || !cv.offsetParent) return null;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const C = colors();
    g.fillStyle = C.paper; g.fillRect(0, 0, w, h);
    if (grid) {
      g.strokeStyle = C.grid; g.lineWidth = 1;
      for (let x = 0.5; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0.5; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }
    return { g, w, h, C };
  }
  const font = (px, wt = 500) => `${wt} ${px}px ${FONT}`;

  function niceStep(span, n) {
    const raw = span / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function ticks(min, max, n = 5) {
    const st = niceStep(max - min, n), out = [];
    for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + st * 1e-6; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return { list: out, step: st };
  }
  function logTicks(min, max) {
    const out = [];
    for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++)
      for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v >= min * 0.999 && v <= max * 1.001) out.push(v); }
    return { list: out, step: Math.pow(10, Math.floor(Math.log10(min))), log: true };
  }
  function tickLabel(v, step, log) {
    if (log) return fmt(v, v >= 1 ? 0 : Math.max(0, -Math.floor(Math.log10(v) + 1e-9)));
    const dp = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return fmt(v, Math.min(dp, 4));
  }
  /* min/max over several point lists, with padding; keeps zero inside if asked */
  function range(lists, { pad = 0.08, zero = false, minSpan = 1e-9 } = {}) {
    let lo = Infinity, hi = -Infinity;
    for (const pts of lists) for (const p of pts) { const y = Array.isArray(p) ? p[1] : p; if (isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi - lo < minSpan) { const m = (hi + lo) / 2; lo = m - minSpan / 2; hi = m + minSpan / 2; }
    const d = (hi - lo) * pad;
    return [lo - (zero && lo === 0 ? 0 : d), hi + (zero && hi === 0 ? 0 : d)];
  }

  /* line chart in rect r = {x, y, w, h}.
     o = { x:[min,max], y:[min,max], xlabel, ylabel, title, series:[{pts, color, width, dash, label}],
           hlines:[{y, color, dash, label}], vlines:[{x, color, dash, label}], bands:[{y0,y1,color}], legend:true, logx, logy } */
  function chart(ctx, r, o) {
    const { g, C } = ctx;
    const L = 52, R = 10, T = o.title ? 22 : 10, B = 34;
    const px = r.x + L, py = r.y + T, pw = Math.max(10, r.w - L - R), ph = Math.max(10, r.h - T - B);
    const [x0, x1] = o.x, [y0, y1] = o.y;
    const lg = Math.log10;
    const X = o.logx ? (v) => px + (lg(v) - lg(x0)) / (lg(x1) - lg(x0)) * pw : (v) => px + (v - x0) / (x1 - x0) * pw;
    const Y = o.logy ? (v) => py + ph - (lg(v) - lg(y0)) / (lg(y1) - lg(y0)) * ph : (v) => py + ph - (v - y0) / (y1 - y0) * ph;
    g.save();
    g.fillStyle = C.paper; g.fillRect(px, py, pw, ph);
    // bands
    for (const b of o.bands || []) {
      const ya = Y(Math.min(Math.max(b.y1, y0), y1)), yb = Y(Math.max(Math.min(b.y0, y1), y0));
      g.fillStyle = b.color; g.fillRect(px, ya, pw, yb - ya);
    }
    // grid + ticks
    g.font = font(10); g.fillStyle = C.dim; g.strokeStyle = C.grid; g.lineWidth = 1;
    const tx = o.logx ? logTicks(x0, x1) : ticks(x0, x1, Math.max(3, Math.floor(pw / 70))), ty = o.logy ? logTicks(y0, y1) : ticks(y0, y1, Math.max(3, Math.floor(ph / 40)));
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (const v of tx.list) { const x = Math.round(X(v)) + 0.5; g.beginPath(); g.moveTo(x, py); g.lineTo(x, py + ph); g.stroke(); g.fillText(tickLabel(v, tx.step, tx.log), x, py + ph + 4); }
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (const v of ty.list) { const y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(px, y); g.lineTo(px + pw, y); g.stroke(); g.fillText(tickLabel(v, ty.step, ty.log), px - 5, y); }
    // zero lines
    g.strokeStyle = C.dim; g.lineWidth = 1;
    if (!o.logy && y0 < 0 && y1 > 0) { const y = Math.round(Y(0)) + 0.5; g.beginPath(); g.moveTo(px, y); g.lineTo(px + pw, y); g.stroke(); }
    if (!o.logx && x0 < 0 && x1 > 0) { const x = Math.round(X(0)) + 0.5; g.beginPath(); g.moveTo(x, py); g.lineTo(x, py + ph); g.stroke(); }
    // frame
    g.strokeStyle = C.soft; g.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    // labels
    g.fillStyle = C.soft; g.font = font(11);
    g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    if (o.xlabel) g.fillText(o.xlabel, px + pw, py + ph + 30);
    g.textAlign = 'left';
    if (o.title) { g.fillStyle = C.ink; g.font = font(11, 600); g.fillText(o.title, px, py - 8); }
    if (o.ylabel) { g.fillStyle = C.soft; g.font = font(11); g.textAlign = 'right'; g.fillText(o.ylabel, px + pw, py - 8); }
    // clip and draw
    g.beginPath(); g.rect(px, py, pw, ph); g.clip();
    const line = (y, col, dash) => { g.strokeStyle = col; g.setLineDash(dash || [6, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, Y(y)); g.lineTo(px + pw, Y(y)); g.stroke(); g.setLineDash([]); };
    for (const h of o.hlines || []) line(h.y, h.color || C.dim, h.dash);
    for (const v of o.vlines || []) { g.strokeStyle = v.color || C.dim; g.setLineDash(v.dash || [6, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(v.x), py); g.lineTo(X(v.x), py + ph); g.stroke(); g.setLineDash([]); }
    for (const s of o.series || []) {
      if (s.pts && s.pts.length) {
        g.strokeStyle = s.color || C.accent; g.lineWidth = s.width || 1.8; g.setLineDash(s.dash || []);
        g.beginPath(); let pen = false;
        for (const [a, b] of s.pts) { if (!isFinite(b) || !isFinite(a)) { pen = false; continue; } const x = X(a), y = Y(b); if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } }
        g.stroke(); g.setLineDash([]);
      }
      for (const m of s.marks || []) { g.fillStyle = s.markColor || s.color || C.accent; g.beginPath(); g.arc(X(m[0]), Y(m[1]), s.markSize || 3.5, 0, 2 * Math.PI); g.fill(); }
    }
    g.restore();
    // hline labels (outside clip, inside plot)
    g.font = font(10); g.textAlign = 'left'; g.textBaseline = 'bottom';
    for (const h of o.hlines || []) if (h.label && h.y >= y0 && h.y <= y1) { g.fillStyle = h.color || C.dim; g.fillText(h.label, px + 6, Y(h.y) - 3); }
    g.textBaseline = 'top';
    for (const v of o.vlines || []) if (v.label && v.x >= x0 && v.x <= x1) { g.fillStyle = v.color || C.dim; g.fillText(v.label, X(v.x) + 4, py + 4); }
    // legend
    const items = (o.series || []).filter((s) => s.label);
    if (items.length && o.legend !== false) {
      g.font = font(10); g.textBaseline = 'middle'; g.textAlign = 'left';
      let lx = px + pw - 8, ly = py + 12;
      const widths = items.map((s) => g.measureText(s.label).width + 30);
      const total = Math.max(...widths);
      lx = o.legendLeft ? px + 8 : px + pw - total - 6;
      if (o.legendBottom) ly = py + ph - 12 - (items.length - 1) * 15;
      g.fillStyle = C.paper; g.globalAlpha = 0.85; g.fillRect(lx - 4, ly - 9, total + 4, items.length * 15 + 3); g.globalAlpha = 1;
      items.forEach((s, i) => {
        const y = ly + i * 15;
        g.strokeStyle = s.color || C.accent; g.lineWidth = s.width || 1.8; g.setLineDash(s.dash || []);
        g.beginPath(); g.moveTo(lx, y); g.lineTo(lx + 20, y); g.stroke(); g.setLineDash([]);
        g.fillStyle = C.soft; g.fillText(s.label, lx + 26, y);
      });
    }
    return { X, Y, px, py, pw, ph };
  }

  /* arrow from (x1,y1) to (x2,y2) */
  function arrow(g, x1, y1, x2, y2, col, lw = 1.6, head = 7) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.beginPath(); g.moveTo(x2, y2);
    g.lineTo(x2 - head * Math.cos(a - 0.4), y2 - head * Math.sin(a - 0.4));
    g.lineTo(x2 - head * Math.cos(a + 0.4), y2 - head * Math.sin(a + 0.4));
    g.closePath(); g.fill();
  }
  /* label on a paper patch */
  function tag(g, C, text, x, y, col, align = 'left', px = 11) {
    g.font = font(px, 600); g.textAlign = align; g.textBaseline = 'middle';
    const w = g.measureText(text).width, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    g.fillStyle = C.paper; g.fillRect(x0 - 3, y - px * 0.7, w + 6, px * 1.4);
    g.fillStyle = col; g.fillText(text, x, y);
  }

  /* bidirectional sticky right-hand slider boxes across all lab sections (desktop > 1060 px) */
  let refreshSticky = () => {};
  function initStickyControls() {
    if (typeof document === 'undefined') return;
    const cols = Array.from(document.querySelectorAll('.split-layout > .control-col'));
    if (!cols.length) return;
    const headerEl = document.querySelector('.app-header');
    const bottomPad = 16;
    const getTopPad = () => {
      if (headerEl) {
        const hcs = getComputedStyle(headerEl);
        if (hcs.position === 'sticky' && hcs.display !== 'none') {
          const h = Math.round(headerEl.getBoundingClientRect().height);
          const t = parseFloat(hcs.top) || 0;
          if (h > 0) return Math.round(t + h + 10);
        }
      }
      const cssOff = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-header-offset'));
      return Number.isFinite(cssOff) && cssOff > 0 ? Math.round(cssOff) : bottomPad;
    };
    const items = cols.map((col) => ({ col, top: getTopPad() }));
    let lastY = window.scrollY;
    const update = (reset) => {
      const y = window.scrollY;
      const dy = reset ? 0 : (y - lastY);
      lastY = y;
      const wide = window.innerWidth > 1060;
      const vh = window.innerHeight;
      const topPad = getTopPad();
      for (const it of items) {
        if (!wide) {
          it.col.style.top = '';
          it.top = topPad;
          continue;
        }
        if (!it.col.offsetParent) {
          it.top = topPad;
          it.col.style.top = topPad + 'px';
          continue;
        }
        const ch = it.col.offsetHeight;
        const minTop = vh - ch - bottomPad;
        if (minTop >= topPad || y <= 0) it.top = topPad;
        else it.top = reset ? topPad : Math.max(minTop, Math.min(topPad, it.top - dy));
        it.col.style.top = Math.round(it.top) + 'px';
      }
    };
    refreshSticky = (reset) => update(!!reset);
    window.addEventListener('scroll', () => update(false), { passive: true });
    window.addEventListener('resize', () => update(false), { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => update(false));
      for (const it of items) ro.observe(it.col);
      if (headerEl) ro.observe(headerEl);
    }
    update(true);
  }

  /* tabs: buttons .tab-btn[data-view] toggle sections #view-<name> */
  function tabs(onChange) {
    const btns = document.querySelectorAll('.tab-btn');
    const show = (name) => {
      btns.forEach((b) => { const on = b.dataset.view === name; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
      refreshSticky(true);
      if (onChange) onChange(name);
    };
    btns.forEach((b) => b.addEventListener('click', () => { show(b.dataset.view); history.replaceState(null, '', '#' + b.dataset.view); }));
    const h = location.hash.slice(1);
    if (h && document.getElementById('view-' + h)) show(h);
    return show;
  }

  /* slider bound to state[key]; out(v) formats the readout */
  function slider(id, state, key, out, onChange) {
    const el = $(id), o = $(id.replace(/^in-/, 'o-'));
    const sync = () => { el.value = state[key]; if (o) o.textContent = out(state[key]); };
    el.addEventListener('input', () => { state[key] = Number(el.value); if (o) o.textContent = out(state[key]); onChange(key); });
    sync();
    return sync;
  }
  function verdict(id, cls, value, sub) {
    const c = $(id);
    c.classList.remove('pass', 'fail', 'warn', 'info');
    if (cls) c.classList.add(cls);
    c.querySelector('.v-value').textContent = value;
    if (sub !== undefined) c.querySelector('.v-sub').textContent = sub;
  }
  /* redraw on resize, at most once per frame */
  function onResize(fn) {
    let q = false;
    window.addEventListener('resize', () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; fn(); }); });
  }

  initStickyControls();

  root.VDL = { $, token, fmt, sig, colors, setup, font, ticks, range, chart, arrow, tag, tabs, slider, verdict, onResize, FONT };
})(typeof window !== 'undefined' ? window : this);
