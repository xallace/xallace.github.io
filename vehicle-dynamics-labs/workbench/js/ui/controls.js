/* UI controls: parameter panel (sliders + numeric inputs), presets, KPI tiles, formulas (KaTeX).
   All series and UI colours are read from Design Freeze v1.0 CSS custom properties. */
(function (root) {
  'use strict';
  const fmt = root.KFmt;

  function tok(name, fallback = '') {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // invokes fn at most once per animation frame
  function scheduler(fn) {
    let pending = false;
    return () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; fn(); });
    };
  }

  const roundTo = (v, step) => {
    const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return Number((Math.round(v / step) * step).toFixed(d));
  };

  /* defs: array of { group } or { key, label, unit, min, max, step, scale, type, options, hint, log }.
     scale converts stored SI values to display units (display = value * scale). */
  function paramPanel(container, defs, values, onChange) {
    const rows = {};
    let groupEl = container;
    for (const d of defs) {
      if (d.group) {
        groupEl = el('fieldset', 'pgroup');
        groupEl.appendChild(el('legend', '', d.group));
        container.appendChild(groupEl);
        continue;
      }
      const scale = d.scale || 1;
      const row = el('div', 'prow' + (d.type === 'select' ? ' prow-select' : ''));
      const lab = el('label', 'plabel', `${d.label}${d.unit ? ` <span class="unit">[${d.unit}]</span>` : ''}`);
      if (d.hint) lab.title = d.hint;
      row.appendChild(lab);
      if (d.type === 'select') {
        const sel = el('select', 'pselect');
        sel.setAttribute('aria-label', d.label);
        for (const [v, t] of d.options) {
          const o = el('option', '', t); o.value = v; sel.appendChild(o);
        }
        sel.value = String(values[d.key]);
        sel.addEventListener('change', () => {
          const v = typeof values[d.key] === 'number' ? Number(sel.value) : sel.value;
          values[d.key] = v; onChange(d.key, v);
        });
        row.appendChild(sel);
        rows[d.key] = { set: (v) => { sel.value = String(v); } };
      } else {
        const num = el('input', 'pnum'); num.type = 'number'; num.step = d.step; num.min = d.min; num.max = d.max;
        num.setAttribute('aria-label', d.label);
        const rng = el('input', 'prange'); rng.type = 'range';
        rng.setAttribute('aria-label', d.label);
        // logarithmic sliders for quantities spanning multiple decades
        const toR = d.log ? (v) => Math.log10(v) : (v) => v;
        const fromR = d.log ? (r) => Math.pow(10, r) : (r) => r;
        rng.min = toR(d.min); rng.max = toR(d.max); rng.step = d.log ? (toR(d.max) - toR(d.min)) / 400 : d.step;
        const show = (si) => {
          const disp = si * scale;
          num.value = roundTo(disp, d.step);
          rng.value = toR(disp);
        };
        show(values[d.key]);
        const commit = (disp) => {
          if (!isFinite(disp)) return;
          values[d.key] = disp / scale;
          onChange(d.key, values[d.key]);
        };
        rng.addEventListener('input', () => {
          const disp = roundTo(fromR(Number(rng.value)), d.step);
          num.value = disp; commit(disp);
        });
        num.addEventListener('change', () => {
          let disp = Number(String(num.value).replace(',', '.'));
          if (!isFinite(disp)) return;
          rng.value = toR(Math.min(d.max, Math.max(d.min, disp)));
          commit(disp);
        });
        const ctl = el('div', 'pctl');
        ctl.appendChild(rng); ctl.appendChild(num);
        row.appendChild(ctl);
        rows[d.key] = { set: show };
      }
      groupEl.appendChild(row);
    }
    return {
      refresh() { for (const k in rows) if (k in values) rows[k].set(values[k]); },
    };
  }

  // Preset pill bar
  function presets(container, list, onPick) {
    const wrap = el('div', 'presets');
    const btns = [];
    list.forEach((p, i) => {
      const b = el('button', 'preset', p.name);
      b.type = 'button';
      if (p.title) b.title = p.title;
      b.addEventListener('click', () => {
        btns.forEach((x) => x.classList.remove('on')); b.classList.add('on');
        onPick(p, i);
      });
      btns.push(b); wrap.appendChild(b);
    });
    container.appendChild(wrap);
    return { mark(i) { btns.forEach((x, j) => x.classList.toggle('on', i === j)); }, clear() { btns.forEach((x) => x.classList.remove('on')); } };
  }

  /* KPI tiles: items = [{ label, value, unit, digits, sub, state: 'ok'|'warn'|'bad', ref }] */
  function kpis(container, items) {
    container.innerHTML = '';
    for (const it of items) {
      const t = el('div', 'kpi' + (it.state ? ' ' + it.state : ''));
      const v = typeof it.value === 'number' ? fmt(it.value, it.digits) : it.value;
      t.innerHTML = `<div class="kpi-label">${it.label}</div>
        <div class="kpi-value">${v}${it.unit ? `<span class="kpi-unit">${it.unit}</span>` : ''}</div>
        ${it.sub ? `<div class="kpi-sub">${it.sub}</div>` : ''}`;
      if (it.ref) t.title = it.ref;
      container.appendChild(t);
    }
  }

  function tex(target, latex, display = true) {
    if (root.katex) {
      try { root.katex.render(latex, target, { displayMode: display, throwOnError: false, strict: false }); return; } catch (e) { /* Fallback below */ }
    }
    target.textContent = latex;
  }

  /* Formula list: items = [{ tex, ref, note }] */
  function formulas(container, items) {
    container.innerHTML = '';
    for (const it of items) {
      const row = el('div', 'frow');
      const f = el('div', 'fmath'); tex(f, it.tex, true);
      row.appendChild(f);
      const r = el('div', 'fref', `${it.ref || ''}${it.note ? `<span class="fnote">${it.note}</span>` : ''}`);
      row.appendChild(r);
      container.appendChild(row);
    }
  }

  // Card with title, chart container, and caption
  function card(parent, title, caption, cls = '') {
    const c = el('section', 'card' + (cls ? ' ' + cls : ''));
    if (title) c.appendChild(el('h3', 'card-title', title));
    const body = el('div', 'card-body');
    c.appendChild(body);
    if (caption) c.appendChild(el('p', 'caption', caption));
    parent.appendChild(c);
    return body;
  }

  // like scheduler, but fires after an idle pause (for expensive computations)
  function debounce(fn, ms) {
    let id = 0;
    return () => { clearTimeout(id); id = setTimeout(fn, ms); };
  }

  // Segmented toggle: options = [[value, label], ...]
  function seg(container, options, value, onChange) {
    const wrap = el('div', 'seg');
    const btns = options.map(([v, t]) => {
      const b = el('button', v === value ? 'on' : '', t);
      b.type = 'button';
      b.addEventListener('click', () => {
        btns.forEach((x) => x.classList.toggle('on', x === b));
        onChange(v);
      });
      wrap.appendChild(b);
      return b;
    });
    container.appendChild(wrap);
    return wrap;
  }

  /* Standard tab layout: header, main stage left (KPIs, cards, formulas), parameter sidebar right */
  function tabLayout(section, { title, intro, src }) {
    section.innerHTML = '';
    const head = el('div', 'tab-head');
    head.appendChild(el('h2', '', title));
    if (intro) head.appendChild(el('p', '', intro));
    if (src) head.appendChild(el('p', 'src', src));
    section.appendChild(head);
    const grid = el('div', 'tab-grid');
    const main = el('div', 'main');
    const aside = el('aside', 'params');
    grid.appendChild(main);
    grid.appendChild(aside);
    section.appendChild(grid);
    const kpiEl = el('div', 'kpis'); main.appendChild(kpiEl);
    const cards = el('div', 'cards'); main.appendChild(cards);
    const det = el('details', 'formulas');
    det.appendChild(el('summary', '', 'Formulas & Sources'));
    const fbody = el('div', ''); det.appendChild(fbody);
    main.appendChild(det);
    return { aside, main, kpis: kpiEl, cards, formulas: fbody };
  }

  // Series colors resolved from frozen xallace-ui.css tokens
  const COL = [
    tok('--ac-cyan', '#56a8e4'),
    tok('--ac-ochre', '#ed864b'),
    tok('--ac-emerald', '#58b691'),
    tok('--ac-vermilion', '#ff7d61'),
    tok('--ac-slate', '#7aa3c8'),
    tok('--st-fail', '#ff695d'),
    tok('--draw-ink', '#e9edf5'),
  ];

  const PAL = {
    ink: tok('--draw-ink', '#e9edf5'),
    soft: tok('--draw-ink-soft', '#a8b3c5'),
    dim: tok('--draw-dim', '#7f8b9f'),
    paper: tok('--draw-paper', '#0a101a'),
    panel: tok('--bg-panel', '#0f151f'),
    card: tok('--bg-card-solid', '#111722'),
    grid: tok('--draw-grid', 'rgba(233, 237, 245, 0.065)'),
    fill: tok('--draw-part-fill', 'rgba(233, 237, 245, 0.065)'),
    accent: tok('--accent', '#7aa3c8'),
    accentSoft: tok('--accent-soft', 'rgba(122, 163, 200, 0.12)'),
    ok: tok('--st-ok', '#58b691'),
    warn: tok('--st-warn', '#ed864b'),
    fail: tok('--st-fail', '#ff695d'),
    info: tok('--st-info', '#56a8e4'),
    okBg: tok('--ok-bg', 'rgba(88, 182, 145, 0.09)'),
    warnBg: tok('--warn-bg', 'rgba(237, 134, 75, 0.10)'),
    failBg: tok('--fail-bg', 'rgba(255, 105, 93, 0.10)'),
    infoBg: tok('--info-bg', 'rgba(86, 168, 228, 0.09)'),
  };

  const CANVAS_FONT = '"Iosevka Charon Mono", ui-monospace, monospace';

  root.UI = { el, tok, scheduler, debounce, seg, tabLayout, COL, PAL, CANVAS_FONT, paramPanel, presets, kpis, tex, formulas, card };
})(window);
