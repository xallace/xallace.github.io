/* ==========================================================================
   CV Timeline & Career Infographic · Interactive UI Controller
   Depends on CVTimelineModel (model.js). Zero off-palette literals.
   ========================================================================== */
window.initCVApp = function initCVApp(onLock) {
  'use strict';

  const M = window.CVTimelineModel;
  const CV = M.CV_DATA;
  if (!CV) return;
  const TRACK_MAP = Object.fromEntries(CV.tracks.map(t => [t.id, t]));
  const ENTRY_MAP = Object.fromEntries(CV.entries.map(e => [e.id, e]));

  const state = {
    view: 'timeline',
    selectedId: 'e03',
    playheadIdx: M.ymToIdx('2025-11'),
    zoom: 1.0,
    reverseOrder: false,
    showThread: true,
    activeSkill: '',
    activePhase: '',
    feedTrackFilter: 'all',
    mutedTracks: new Set(),
    soloTrack: null,
    playing: false,
    rafId: null,
    lastFrameTs: 0,
    canvasWidth: 960
  };

  const el = {
    trackHeaders: document.getElementById('trackHeaders'),
    timelineScroll: document.getElementById('timelineScroll'),
    timelineCanvas: document.getElementById('timelineCanvas'),
    timeRuler: document.getElementById('timeRuler'),
    gridLinesLayer: document.getElementById('gridLinesLayer'),
    tracksContainer: document.getElementById('tracksContainer'),
    threadSvg: document.getElementById('threadSvg'),
    threadNodesSvg: document.getElementById('threadNodesSvg'),
    playhead: document.getElementById('playhead'),
    inspectorPanel: document.getElementById('inspectorPanel'),
    tcDisplay: document.getElementById('tcDisplay'),
    tcPhase: document.getElementById('tcPhase'),
    zoomSlider: document.getElementById('zoomSlider'),
    zoomLabel: document.getElementById('zoomLabel'),
    minimapCanvas: document.getElementById('minimapCanvas'),
    minimapViewport: document.getElementById('minimapViewport'),
    minimapPlayhead: document.getElementById('minimapPlayhead'),
    minimapSpan: document.getElementById('minimapSpan'),
    activeMatchCount: document.getElementById('activeMatchCount'),
    phasesGrid: document.getElementById('phasesGrid'),
    donutSvg: document.getElementById('donutSvg'),
    trackStatList: document.getElementById('trackStatList'),
    densitySvg: document.getElementById('densitySvg'),
    densityPeakLabel: document.getElementById('densityPeakLabel'),
    skillsMatrix: document.getElementById('skillsMatrix'),
    feedControls: document.getElementById('feedControls'),
    tagFeed: document.getElementById('tagFeed'),
    projectsGrid: document.getElementById('projectsGrid'),
    tooltip: document.getElementById('nleTooltip'),
    btnPlay: document.getElementById('btnPlay'),
    btnThread: document.getElementById('btnThread'),
    btnDirection: document.getElementById('btnDirection')
  };

  function isTrackVisible(trackId) {
    if (state.soloTrack) return state.soloTrack === trackId;
    return !state.mutedTracks.has(trackId);
  }

  function entryMatchesFilters(entry) {
    if (!isTrackVisible(entry.track)) return false;
    if (state.activePhase && entry.phase !== state.activePhase) return false;
    if (state.activeSkill) return entry.skills.includes(state.activeSkill);
    return true;
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.view').forEach(sec => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    if (viewName === 'timeline') renderTimeline();
  }

  let lastThreadPoints = {};

  function renderTimeline() {
    const scrollW = el.timelineScroll.clientWidth || 860;
    const canvasW = Math.max(scrollW, Math.round(scrollW * state.zoom));
    state.canvasWidth = canvasW;
    el.timelineCanvas.style.width = `${canvasW}px`;

    // 1. Ruler & Grid
    el.timeRuler.innerHTML = '';
    el.gridLinesLayer.innerHTML = '';
    const yearStep = canvasW < 760 ? 2 : 1;
    for (let y = 2002; y <= 2027; y++) {
      const idx = M.ymToIdx(`${y}-01`);
      if (idx < M.START_IDX || idx > M.END_IDX + 1) continue;
      const x = M.idxToX(idx, canvasW, state.reverseOrder);

      const tick = document.createElement('div');
      tick.className = 'ruler-tick major';
      tick.style.left = `${x}px`;
      el.timeRuler.appendChild(tick);

      if (y % yearStep === 0 || y === 2026) {
        const lbl = document.createElement('div');
        lbl.className = 'ruler-year';
        lbl.style.left = `${x}px`;
        lbl.textContent = String(y);
        el.timeRuler.appendChild(lbl);
      }

      const gl = document.createElement('div');
      gl.className = 'grid-line' + (y % 5 === 0 ? ' five-yr' : '');
      gl.style.left = `${x}px`;
      el.gridLinesLayer.appendChild(gl);

      if (state.zoom >= 1.6) {
        const midIdx = M.ymToIdx(`${y}-07`);
        if (midIdx >= M.START_IDX && midIdx <= M.END_IDX) {
          const mt = document.createElement('div');
          mt.className = 'ruler-tick minor';
          mt.style.left = `${M.idxToX(midIdx, canvasW, state.reverseOrder)}px`;
          el.timeRuler.appendChild(mt);
        }
      }
    }

    // 2. Track Headers & Track Lanes
    el.trackHeaders.innerHTML = '<div class="ruler-corner"><span>TRACKS</span><span>M / S</span></div>';
    el.tracksContainer.innerHTML = '';
    lastThreadPoints = {};

    const ROW_H = 44;
    const LANE_PAD = 10;
    let runningY = 0;

    CV.tracks.forEach((track, tIdx) => {
      const { items, rowCount } = M.layoutTrackClips(track.id, canvasW, state.reverseOrder);
      const laneH = Math.max(74, rowCount * ROW_H + LANE_PAD * 2);
      const muted = !isTrackVisible(track.id);
      const count = CV.entries.filter(e => e.track === track.id).length;

      const th = document.createElement('div');
      th.className = 'track-header-row' + (muted ? ' muted' : '');
      th.style.height = `${laneH}px`;
      th.style.setProperty('--t-color', track.tokenColor);
      th.style.setProperty('--t-bg', track.tokenBg);
      th.style.setProperty('--t-border', track.tokenBorder);
      th.innerHTML = `
        <div class="th-top">
          <span class="th-code">${track.code}</span>
          <span class="th-count">${count} clips</span>
        </div>
        <div class="th-name">${track.short}</div>
        <div class="th-controls">
          <button class="ms-btn ${state.mutedTracks.has(track.id) ? 'active-m' : ''}" data-action="mute" data-track="${track.id}" title="Mute track">M</button>
          <button class="ms-btn ${state.soloTrack === track.id ? 'active-s' : ''}" data-action="solo" data-track="${track.id}" title="Solo track (Key ${tIdx + 1})">S</button>
        </div>
      `;
      el.trackHeaders.appendChild(th);

      const lane = document.createElement('div');
      lane.className = 'track-lane' + (muted ? ' muted' : '');
      lane.style.height = `${laneH}px`;

      // Continuity bridge between multi-segment entries
      const multi = {};
      items.forEach(it => {
        if (it.entry.segments.length > 1) (multi[it.entry.id] ||= []).push(it);
      });
      Object.values(multi).forEach(segs => {
        segs.sort((a, b) => a.left - b.left);
        for (let i = 0; i < segs.length - 1; i++) {
          const a = segs[i], b = segs[i + 1];
          const bridge = document.createElement('div');
          bridge.className = 'continuity-bridge';
          bridge.style.top = `${LANE_PAD + a.subRow * ROW_H + 19}px`;
          bridge.style.left = `${a.left + a.width}px`;
          bridge.style.width = `${Math.max(0, b.left - (a.left + a.width))}px`;
          lane.appendChild(bridge);
        }
      });

      items.forEach(item => {
        const { entry, seg, left, width, subRow, isPoint } = item;
        const top = LANE_PAD + subRow * ROW_H;
        const h = ROW_H - 6;

        const match = entryMatchesFilters(entry);
        const selected = state.selectedId === entry.id;
        const under = M.entryContainsIdx(entry, state.playheadIdx);

        const div = document.createElement('div');
        div.className = 'clip-block'
          + (isPoint ? ' point-clip' : '')
          + (selected ? ' selected' : '')
          + (under ? ' under-playhead' : '')
          + (!match ? ' dimmed' : '');
        div.dataset.entryId = entry.id;
        div.style.left = `${left}px`;
        div.style.top = `${top}px`;
        div.style.width = `${width}px`;
        div.style.height = `${h}px`;
        div.style.setProperty('--clip-color', track.tokenColor);
        div.style.setProperty('--clip-bg', track.tokenBg);
        div.style.setProperty('--clip-border', track.tokenBorder);

        const durText = M.formatDuration(M.ymToIdx(seg.end) - M.ymToIdx(seg.start) + 1);
        const tiny = entry.tinyTitle || entry.shortTitle.slice(0, 6);

        if (width < 34) {
          div.style.padding = '2px 2px';
          div.innerHTML = `<span class="clip-title" style="font-size:0.62rem;text-align:center;">${isPoint ? '◆' : tiny}</span>`;
        } else if (width < 76) {
          div.style.padding = '3px 5px';
          div.innerHTML = `<div class="clip-title" style="font-size:0.68rem;">${tiny}</div><div class="clip-sub">${seg.start.slice(2, 4)}</div>`;
        } else {
          div.innerHTML = `<div class="clip-title">${entry.shortTitle}</div><div class="clip-sub">${seg.start.slice(5)}/${seg.start.slice(2, 4)} · ${durText}</div>`;
        }

        if (entry.splitMarker) {
          const splitX = M.idxToX(M.ymToIdx(entry.splitMarker.ym), canvasW, state.reverseOrder) - left;
          if (splitX > 8 && splitX < width - 8) {
            const razor = document.createElement('div');
            razor.className = 'clip-razor';
            razor.style.left = `${splitX}px`;
            div.appendChild(razor);
          }
        }

        if (entry.threadOrder && (!lastThreadPoints[entry.id] || item.segIdx === 0)) {
          lastThreadPoints[entry.id] = {
            order: entry.threadOrder,
            x: left + Math.min(width - 4, Math.max(width * 0.5, width - 10)),
            y: runningY + top
          };
        }

        div.addEventListener('click', ev => { ev.stopPropagation(); selectEntry(entry.id, true); });
        div.addEventListener('mouseenter', ev => showTooltip(entry, ev));
        div.addEventListener('mousemove', moveTooltip);
        div.addEventListener('mouseleave', hideTooltip);
        lane.appendChild(div);
      });

      el.tracksContainer.appendChild(lane);
      runningY += laneH;
    });

    el.trackHeaders.querySelectorAll('.ms-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.track;
        if (btn.dataset.action === 'mute') {
          state.soloTrack = null;
          if (state.mutedTracks.has(tid)) state.mutedTracks.delete(tid);
          else state.mutedTracks.add(tid);
        } else {
          state.mutedTracks.clear();
          state.soloTrack = state.soloTrack === tid ? null : tid;
        }
        renderAll();
      });
    });

    renderRedThread(canvasW, runningY);
    updatePlayheadVisuals();
    renderMinimap();
    updateMatchCount();
  }

  function renderRedThread(canvasW, totalH) {
    el.threadSvg.setAttribute('viewBox', `0 0 ${canvasW} ${totalH}`);
    el.threadSvg.style.height = `${totalH}px`;
    el.threadSvg.classList.toggle('hidden', !state.showThread);
    el.threadNodesSvg.setAttribute('viewBox', `0 0 ${canvasW} ${totalH}`);
    el.threadNodesSvg.style.height = `${totalH}px`;
    el.threadNodesSvg.classList.toggle('hidden', !state.showThread);

    const pts = Object.values(lastThreadPoints).sort((a, b) => a.order - b.order);
    if (pts.length < 2) {
      el.threadSvg.innerHTML = '';
      el.threadNodesSvg.innerHTML = '';
      return;
    }

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const dx = (p1.x - p0.x) * 0.45;
      d += ` C ${(p0.x + dx).toFixed(1)} ${p0.y.toFixed(1)}, ${(p1.x - dx).toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }

    let nodes = '';
    pts.forEach(p => {
      nodes += `<circle class="thread-node" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7.5"></circle>`;
      nodes += `<text class="thread-node-num" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}">${p.order}</text>`;
    });

    el.threadSvg.innerHTML = `<path class="thread-path-glow" d="${d}"></path><path class="thread-path" d="${d}"></path>`;
    el.threadNodesSvg.innerHTML = nodes;
  }

  function updatePlayheadVisuals() {
    const x = M.idxToX(state.playheadIdx, state.canvasWidth, state.reverseOrder);
    el.playhead.style.left = `${x}px`;
    el.tcDisplay.textContent = M.idxToTimecode(state.playheadIdx);

    const activeNow = CV.entries.filter(e => M.entryContainsIdx(e, state.playheadIdx));
    const phaseId = activeNow[0]?.phase || 'p5';
    const phase = CV.phases.find(p => p.id === phaseId) || CV.phases[4];
    el.tcPhase.textContent = `Ch. ${phase.num} · ${phase.title}`;

    el.tracksContainer.querySelectorAll('.clip-block').forEach(node => {
      const entry = ENTRY_MAP[node.dataset.entryId];
      node.classList.toggle('under-playhead', M.entryContainsIdx(entry, state.playheadIdx));
    });

    const mmW = el.minimapCanvas.clientWidth || 600;
    el.minimapPlayhead.style.left = `${M.idxToX(state.playheadIdx, mmW, state.reverseOrder)}px`;
  }

  function renderMinimap() {
    const mmW = el.minimapCanvas.clientWidth || 600;
    el.minimapCanvas.querySelectorAll('.minimap-clip').forEach(n => n.remove());
    el.minimapSpan.textContent = state.reverseOrder ? '2026–2002' : '2002–2026';

    CV.tracks.forEach((t, ti) => {
      const y = 5 + ti * 6;
      CV.entries.filter(e => e.track === t.id).forEach(entry => {
        entry.segments.forEach(seg => {
          const r = M.spanToRect(seg.start, seg.end, mmW, state.reverseOrder);
          const bar = document.createElement('div');
          bar.className = 'minimap-clip';
          bar.style.top = `${y}px`;
          bar.style.left = `${r.left}px`;
          bar.style.width = `${Math.max(4, r.width)}px`;
          bar.style.background = t.tokenColor;
          bar.style.opacity = entryMatchesFilters(entry) ? '0.85' : '0.18';
          el.minimapCanvas.appendChild(bar);
        });
      });
    });
    syncMinimapViewport();
  }

  function syncMinimapViewport() {
    const mmW = el.minimapCanvas.clientWidth || 600;
    const scrollW = el.timelineScroll.clientWidth || 1;
    const totalW = state.canvasWidth || scrollW;
    const visFrac = Math.min(1, scrollW / totalW);
    const leftFrac = el.timelineScroll.scrollLeft / totalW;
    el.minimapViewport.style.left = `${leftFrac * mmW}px`;
    el.minimapViewport.style.width = `${Math.max(18, visFrac * mmW)}px`;
  }

  function updateMatchCount() {
    const matched = CV.entries.filter(entryMatchesFilters).length;
    el.activeMatchCount.textContent = `${matched} / ${CV.entries.length} ACTIVE`;
  }

  function renderInspector() {
    const entry = ENTRY_MAP[state.selectedId] || CV.entries[0];
    const track = TRACK_MAP[entry.track];
    const dur = M.formatDuration(M.entryDurationMonths(entry));
    const overlaps = CV.entries.filter(o => M.entriesOverlap(entry, o));

    const subRolesHtml = (entry.subRoles || []).map(sr => `
      <div class="insp-subrole">
        <div class="insp-subrole-head">
          <span class="insp-subrole-role">${sr.role}</span>
          <span class="insp-subrole-period">${sr.period}</span>
        </div>
        <ul class="insp-bullets">${sr.bullets.map(b => `<li>${b}</li>`).join('')}</ul>
      </div>
    `).join('');

    const bulletsHtml = entry.bullets && entry.bullets.length
      ? `<ul class="insp-bullets">${entry.bullets.map(b => `<li>${b}</li>`).join('')}</ul>`
      : '';

    const skillsHtml = entry.skills.length
      ? `<div><div class="section-label">SKILLS &amp; TAGS</div><div class="chip-wrap">${entry.skills.map(s => `<button class="jump-chip" data-jump-skill="${s}">${s}</button>`).join('')}</div></div>`
      : '';

    const overlapHtml = overlaps.length
      ? `<div><div class="section-label">PARALLEL TRACKS (${overlaps.length})</div><div class="chip-wrap">${overlaps.map(o => {
          const ot = TRACK_MAP[o.track];
          return `<button class="jump-chip" data-jump-entry="${o.id}" style="border-left:3px solid ${ot.tokenColor};">${o.shortTitle} (${o.dateLabel})</button>`;
        }).join('')}</div></div>`
      : '';

    el.inspectorPanel.innerHTML = `
      <div class="insp-eyebrow">
        <span class="track-badge" style="background:${track.tokenBg};color:${track.tokenColor};border-color:${track.tokenBorder};">
          <span class="badge-dot" style="background:${track.tokenColor};"></span>
          ${track.code} · ${track.label}
        </span>
        <span class="insp-duration">${dur}</span>
      </div>
      <div class="insp-date">${entry.dateLabel}</div>
      <h2 class="insp-title">${entry.title}</h2>
      ${entry.org ? `<div class="insp-org">${entry.org}</div>` : ''}
      ${entry.subtitle ? `<div class="insp-org" style="color:var(--text-main);">${entry.subtitle}</div>` : ''}
      ${entry.badge ? `<div class="insp-award">★ ${entry.badge}</div>` : ''}
      ${entry.threadNote ? `<div class="insp-thread-note"><strong>RED THREAD · MILESTONE #${entry.threadOrder}</strong>${entry.threadNote}</div>` : ''}
      ${subRolesHtml}
      ${bulletsHtml}
      ${skillsHtml}
      ${overlapHtml}
    `;

    el.inspectorPanel.querySelectorAll('[data-jump-entry]').forEach(btn => {
      btn.addEventListener('click', () => selectEntry(btn.dataset.jumpEntry, true));
    });
    el.inspectorPanel.querySelectorAll('[data-jump-skill]').forEach(btn => {
      btn.addEventListener('click', () => setSkillFilter(btn.dataset.jumpSkill));
    });
  }

  function renderPhases() {
    el.phasesGrid.innerHTML = CV.phases.map(p => `
      <article class="phase-card ${state.activePhase === p.id ? 'active' : ''}" data-phase="${p.id}">
        <div class="phase-top">
          <span class="phase-num">${p.num}</span>
          <span class="phase-range">${p.range}</span>
        </div>
        <h3 class="phase-title">${p.title}</h3>
        <div class="phase-sub">${p.subtitle}</div>
        <p class="phase-desc">${p.summary}</p>
      </article>
    `).join('');

    el.phasesGrid.querySelectorAll('.phase-card').forEach(card => {
      card.addEventListener('click', () => {
        const pid = card.dataset.phase;
        state.activePhase = state.activePhase === pid ? '' : pid;
        const phase = CV.phases.find(p => p.id === pid);
        if (phase) {
          state.playheadIdx = M.ymToIdx(phase.focusYm);
          const firstCore = phase.entryIds.map(id => ENTRY_MAP[id]).find(e => e && e.core) || ENTRY_MAP[phase.entryIds[0]];
          if (firstCore) state.selectedId = firstCore.id;
          scrollPlayheadIntoView();
        }
        renderAll();
      });
    });
  }

  function renderInfographic() {
    const stats = M.computeTrackStats();
    const totalM = stats.reduce((a, b) => a + b.months, 0);

    const r = 68, cx = 90, cy = 90, circ = 2 * Math.PI * r;
    let offset = 0;
    let arcs = '';
    stats.forEach(st => {
      const len = (st.months / totalM) * circ;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${st.track.tokenColor}" stroke-width="18"
        stroke-dasharray="${Math.max(0, len - 3).toFixed(2)} ${circ.toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"
        style="cursor:pointer;" data-solo="${st.track.id}" />`;
      offset += len;
    });
    el.donutSvg.innerHTML = arcs;
    el.donutSvg.querySelectorAll('[data-solo]').forEach(c => {
      c.addEventListener('click', () => toggleSolo(c.dataset.solo));
    });

    const maxM = Math.max(...stats.map(s => s.months));
    el.trackStatList.innerHTML = stats.map(st => {
      const pct = Math.round((st.months / maxM) * 100);
      return `
        <div class="track-stat-item" style="--t-color:${st.track.tokenColor};" data-solo="${st.track.id}">
          <div class="tsi-row">
            <span class="tsi-name"><span class="badge-dot" style="background:${st.track.tokenColor};"></span>${st.track.label}</span>
            <span class="tsi-val">${st.count} · ${M.formatDuration(st.months)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${st.track.tokenColor};"></div></div>
        </div>
      `;
    }).join('');
    el.trackStatList.querySelectorAll('[data-solo]').forEach(it => {
      it.addEventListener('click', () => toggleSolo(it.dataset.solo));
    });

    const { series, peak } = M.computeConcurrencySeries();
    el.densityPeakLabel.textContent = `Peak: ${peak} parallel tracks`;
    const W = 600, BASE = 50;
    let pts = `0,${BASE} `;
    series.forEach((pt, i) => {
      const x = (i / (series.length - 1)) * W;
      const y = BASE - (pt.activeTracks / (peak + 0.3)) * 42;
      pts += `${x.toFixed(1)},${y.toFixed(1)} `;
    });
    pts += `${W},${BASE}`;

    let ticks = '';
    [2005, 2010, 2015, 2020, 2025].forEach(yr => {
      const x = ((M.ymToIdx(`${yr}-01`) - M.START_IDX) / (M.TOTAL_MONTHS - 1)) * W;
      ticks += `<text x="${x.toFixed(1)}" y="60" fill="var(--text-dim)" font-family="Iosevka Charon Mono, monospace" font-size="9" text-anchor="middle">${yr}</text>`;
    });

    el.densitySvg.innerHTML = `
      <defs>
        <linearGradient id="densGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--st-info)" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="var(--st-info)" stop-opacity="0.04"/>
        </linearGradient>
      </defs>
      <polygon points="${pts}" fill="url(#densGrad)"></polygon>
      <polyline points="${pts.split(' ').slice(1, -1).join(' ')}" fill="none" stroke="var(--st-info)" stroke-width="1.8"></polyline>
      ${ticks}
    `;

    el.skillsMatrix.innerHTML = CV.skillsMatrix.map(grp => `
      <div class="skill-group">
        <div class="sg-head"><span class="sg-dot" style="background:${grp.tokenColor};"></span>${grp.group}</div>
        ${grp.items.map(it => `
          <div class="skill-row" data-skill-click="${it.filter}">
            <span class="skill-row-name">${it.name}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${it.level}%;background:${grp.tokenColor};"></div></div>
          </div>
        `).join('')}
      </div>
    `).join('');

    el.skillsMatrix.querySelectorAll('[data-skill-click]').forEach(row => {
      const f = row.dataset.skillClick;
      if (!f) return;
      row.title = `Highlight timeline entries using ${f}`;
      row.addEventListener('click', () => {
        setSkillFilter(f);
        document.querySelector('.nle-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function renderChronologyAndProjects() {
    const filters = [
      { id: 'all', label: `All (${CV.entries.length})` },
      ...CV.tracks.map(t => ({ id: t.id, label: `${t.label} (${CV.entries.filter(e => e.track === t.id).length})` }))
    ];
    el.feedControls.innerHTML = filters.map(f => `
      <button class="preset-btn ${state.feedTrackFilter === f.id ? 'active' : ''}" data-feed-track="${f.id}">${f.label}</button>
    `).join('');
    el.feedControls.querySelectorAll('[data-feed-track]').forEach(btn => {
      btn.addEventListener('click', () => { state.feedTrackFilter = btn.dataset.feedTrack; renderChronologyAndProjects(); });
    });

    const list = CV.entries.filter(e => state.feedTrackFilter === 'all' || e.track === state.feedTrackFilter);
    el.tagFeed.innerHTML = list.map(entry => {
      const t = TRACK_MAP[entry.track];
      const preview = entry.subRoles
        ? entry.subRoles.map(sr => `<li><strong>${sr.role}</strong> (${sr.period})</li>`).join('')
        : (entry.bullets || []).slice(0, 2).map(b => `<li>${b}</li>`).join('');
      return `
        <article class="feed-card ${state.selectedId === entry.id ? 'selected' : ''}" style="--t-color:${t.tokenColor};" data-feed-id="${entry.id}">
          <div class="fc-top">
            <span class="fc-date">${entry.dateLabel}</span>
            <span class="track-badge" style="background:${t.tokenBg};color:${t.tokenColor};border-color:${t.tokenBorder};font-size:0.68rem;">${t.short}</span>
          </div>
          <h3 class="fc-title">${entry.title}</h3>
          <div class="fc-org">${entry.org || entry.subtitle || ''}</div>
          ${preview ? `<ul class="fc-bullets">${preview}</ul>` : ''}
        </article>
      `;
    }).join('');

    el.tagFeed.querySelectorAll('.feed-card').forEach(card => {
      card.addEventListener('click', () => {
        switchView('timeline');
        selectEntry(card.dataset.feedId, true);
      });
    });

    el.projectsGrid.innerHTML = CV.featuredProjects.map(p => `
      <article class="proj-card">
        <div>
          <div class="proj-code">${p.code}</div>
          <h3 class="proj-title">${p.title}</h3>
          <p class="proj-desc">${p.desc}</p>
        </div>
        <a class="proj-link" href="${p.href}" ${p.href.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${p.cta}</a>
      </article>
    `).join('');
  }

  function toggleSolo(tid) {
    state.mutedTracks.clear();
    state.soloTrack = state.soloTrack === tid ? null : tid;
    renderAll();
  }

  function selectEntry(entryId, movePlayhead) {
    const entry = ENTRY_MAP[entryId];
    if (!entry) return;
    state.selectedId = entryId;
    if (movePlayhead) {
      const seg = entry.segments[entry.segments.length - 1];
      state.playheadIdx = Math.round((M.ymToIdx(seg.start) + M.ymToIdx(seg.end)) / 2);
      scrollPlayheadIntoView();
    }
    renderInspector();
    el.tracksContainer.querySelectorAll('.clip-block').forEach(n => n.classList.toggle('selected', n.dataset.entryId === entryId));
    el.tagFeed.querySelectorAll('.feed-card').forEach(n => n.classList.toggle('selected', n.dataset.feedId === entryId));
    updatePlayheadVisuals();
  }

  function scrollPlayheadIntoView() {
    const x = M.idxToX(state.playheadIdx, state.canvasWidth, state.reverseOrder);
    const viewW = el.timelineScroll.clientWidth;
    if (x < el.timelineScroll.scrollLeft + 50 || x > el.timelineScroll.scrollLeft + viewW - 50) {
      el.timelineScroll.scrollTo({ left: Math.max(0, x - viewW / 2), behavior: 'smooth' });
    }
  }

  function setSkillFilter(skill) {
    state.activeSkill = state.activeSkill === skill ? '' : skill;
    document.querySelectorAll('#skillFilterRow .preset-btn').forEach(p => {
      p.classList.toggle('active', p.dataset.skill === state.activeSkill);
    });
    renderAll();
  }

  function showTooltip(entry, ev) {
    const t = TRACK_MAP[entry.track];
    el.tooltip.innerHTML = `<div class="tt-date" style="color:${t.tokenColor};">${t.short} · ${entry.dateLabel}</div><div class="tt-title">${entry.title}</div>${entry.org ? `<div class="tt-org">${entry.org}</div>` : ''}`;
    el.tooltip.classList.add('show');
    moveTooltip(ev);
  }
  function moveTooltip(ev) {
    el.tooltip.style.left = `${Math.min(window.innerWidth - 295, ev.clientX + 14)}px`;
    el.tooltip.style.top = `${Math.max(12, ev.clientY - 70)}px`;
  }
  function hideTooltip() { el.tooltip.classList.remove('show'); }

  function bindScrubbing() {
    let scrubbing = false;
    function scrub(clientX) {
      const rect = el.timelineCanvas.getBoundingClientRect();
      const idx = M.xToIdx(clientX - rect.left, state.canvasWidth, state.reverseOrder);
      state.playheadIdx = idx;
      const hit = CV.entries.find(e => M.entryContainsIdx(e, idx) && entryMatchesFilters(e));
      if (hit && hit.id !== state.selectedId) {
        state.selectedId = hit.id;
        renderInspector();
        el.tracksContainer.querySelectorAll('.clip-block').forEach(n => n.classList.toggle('selected', n.dataset.entryId === hit.id));
      }
      updatePlayheadVisuals();
    }
    el.timeRuler.addEventListener('pointerdown', ev => {
      scrubbing = true;
      stopPlayback();
      scrub(ev.clientX);
      el.timeRuler.setPointerCapture(ev.pointerId);
    });
    el.timeRuler.addEventListener('pointermove', ev => { if (scrubbing) scrub(ev.clientX); });
    el.timeRuler.addEventListener('pointerup', () => { scrubbing = false; });

    el.minimapCanvas.addEventListener('click', ev => {
      const rect = el.minimapCanvas.getBoundingClientRect();
      const idx = M.xToIdx(ev.clientX - rect.left, rect.width, state.reverseOrder);
      state.playheadIdx = idx;
      scrollPlayheadIntoView();
      const hit = CV.entries.find(e => M.entryContainsIdx(e, idx) && entryMatchesFilters(e));
      if (hit) selectEntry(hit.id, false);
      else updatePlayheadVisuals();
    });
    el.timelineScroll.addEventListener('scroll', syncMinimapViewport);
  }

  function startPlayback() {
    if (state.playing) return;
    state.playing = true;
    el.btnPlay.textContent = '⏸ Pause';
    if (state.playheadIdx >= M.END_IDX) state.playheadIdx = M.START_IDX;
    state.lastFrameTs = performance.now();

    function step(ts) {
      if (!state.playing) return;
      if ((ts - state.lastFrameTs) / 1000 >= 0.09) {
        state.lastFrameTs = ts;
        state.playheadIdx += state.reverseOrder ? -1 : 1;
        if (state.playheadIdx > M.END_IDX || state.playheadIdx < M.START_IDX) {
          state.playheadIdx = state.reverseOrder ? M.START_IDX : M.END_IDX;
          stopPlayback();
          return;
        }
        const hit = CV.entries.find(e => M.entryContainsIdx(e, state.playheadIdx) && entryMatchesFilters(e));
        if (hit && hit.id !== state.selectedId) {
          state.selectedId = hit.id;
          renderInspector();
          el.tracksContainer.querySelectorAll('.clip-block').forEach(n => n.classList.toggle('selected', n.dataset.entryId === hit.id));
        }
        updatePlayheadVisuals();
        scrollPlayheadIntoView();
      }
      state.rafId = requestAnimationFrame(step);
    }
    state.rafId = requestAnimationFrame(step);
  }

  function stopPlayback() {
    state.playing = false;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = null;
    el.btnPlay.textContent = '▶ Play';
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.playing) stopPlayback();
  });

  function stepClip(dir) {
    stopPlayback();
    const ordered = [...CV.entries].sort((a, b) => {
      const aS = M.ymToIdx(a.segments[0].start), bS = M.ymToIdx(b.segments[0].start);
      return state.reverseOrder ? bS - aS : aS - bS;
    });
    const idx = ordered.findIndex(e => e.id === state.selectedId);
    const next = ordered[(idx + dir + ordered.length) % ordered.length];
    if (next) selectEntry(next.id, true);
  }

  function setZoom(val) {
    state.zoom = Math.max(1.0, Math.min(4.0, Math.round(val * 10) / 10));
    el.zoomSlider.value = String(state.zoom);
    el.zoomLabel.textContent = `${state.zoom.toFixed(1)}×`;
    renderTimeline();
    scrollPlayheadIntoView();
  }

  function bindControls() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    el.btnPlay.addEventListener('click', () => state.playing ? stopPlayback() : startPlayback());
    document.getElementById('btnPrev').addEventListener('click', () => stepClip(-1));
    document.getElementById('btnNext').addEventListener('click', () => stepClip(1));
    el.zoomSlider.addEventListener('input', () => setZoom(parseFloat(el.zoomSlider.value)));
    document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(state.zoom + 0.4));
    document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(state.zoom - 0.4));
    document.getElementById('btnFit').addEventListener('click', () => setZoom(1.0));
    document.getElementById('btnResetTracks').addEventListener('click', () => {
      state.mutedTracks.clear();
      state.soloTrack = null;
      state.activeSkill = '';
      state.activePhase = '';
      document.querySelectorAll('#skillFilterRow .preset-btn').forEach(p => p.classList.toggle('active', p.dataset.skill === ''));
      renderAll();
    });
    el.btnThread.addEventListener('click', () => {
      state.showThread = !state.showThread;
      el.btnThread.classList.toggle('accent', state.showThread);
      el.threadSvg.classList.toggle('hidden', !state.showThread);
      el.threadNodesSvg.classList.toggle('hidden', !state.showThread);
    });
    el.btnDirection.addEventListener('click', () => {
      state.reverseOrder = !state.reverseOrder;
      el.btnDirection.textContent = state.reverseOrder ? '⇄ 2026 → 2002' : '⇄ 2002 → 2026';
      renderTimeline();
    });
    document.getElementById('btnPrint').addEventListener('click', () => window.print());
    const btnLock = document.getElementById('btnLock');
    if (btnLock && typeof onLock === 'function') {
      btnLock.addEventListener('click', onLock);
    }
    document.querySelectorAll('#skillFilterRow .preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeSkill = btn.dataset.skill;
        document.querySelectorAll('#skillFilterRow .preset-btn').forEach(p => p.classList.toggle('active', p === btn));
        renderAll();
      });
    });

    window.addEventListener('keydown', ev => {
      if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA') return;
      if (ev.code === 'Space') { ev.preventDefault(); state.playing ? stopPlayback() : startPlayback(); }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); stepClip(1); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); stepClip(-1); }
      else if (ev.key === '+' || ev.key === '=') setZoom(state.zoom + 0.4);
      else if (ev.key === '-') setZoom(state.zoom - 0.4);
      else if (ev.key.toLowerCase() === 'f') el.btnThread.click();
      else if (['1', '2', '3', '4'].includes(ev.key)) toggleSolo(CV.tracks[Number(ev.key) - 1].id);
    });

    window.addEventListener('resize', () => { if (state.view === 'timeline') renderTimeline(); });
  }

  function renderAll() {
    renderTimeline();
    renderInspector();
    renderPhases();
    renderChronologyAndProjects();
  }

  bindScrubbing();
  bindControls();
  renderInfographic();
  renderAll();
  syncMinimapViewport();
};
