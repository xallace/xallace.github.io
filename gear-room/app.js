/* ==========================================================================
   The Gear Room · Interactive controller & viewport orchestrator
   ========================================================================== */
(function () {
  'use strict';

  const M = window.GearRoomModel;
  const E = window.GearRoomEngine;
  const {
    TAU, PRESSURE, radians, clamp, lerp,
    gearPair, contactPoints, computeMetrics
  } = M;
  const {
    WHEEL_TOP, LIFT, LOOKS,
    unit, project, makeScene, modelFor, cameras, webRenderer, softwareRenderer
  } = E;

  const params = new URLSearchParams(location.search);
  const EMBED_MODE = params.get('embed') === '1';

  const format = (value, places = 2) =>
    Number(value.toFixed(places)).toLocaleString('en-US', { maximumFractionDigits: places });
  const shortestTurn = delta => delta - TAU * Math.round(delta / TAU);

  const MIN_ELEV = radians(8);
  const MAX_ELEV = radians(89.5);
  const MIN_ZOOM = 0.58;
  const MAX_ZOOM = 3.3;

  const VIEWS = {
    studio: { yaw: radians(-23), elev: radians(43), focus: 0 },
    plan:   { yaw: 0,            elev: radians(89.5), focus: 0 },
    edge:   { yaw: radians(-8),  elev: radians(12), focus: 0 },
    mesh:   { yaw: radians(-14), elev: radians(70), focus: 1 }
  };
  const homeView = VIEWS.studio;
  const DEFAULT_RPM = EMBED_MODE ? 1.8 : 2;

  const defaultState = () => ({
    na: 20,
    nb: 40,
    angle: radians(16),
    rpm: DEFAULT_RPM,
    reverse: false,
    running: false,
    explosion: 0,
    yaw: homeView.yaw,
    elev: homeView.elev,
    zoom: 1,
    offX: 0,
    offY: 0,
    offZ: 0,
    focus: 0,
    view: 'studio',
    guides: false,
    action: false,
    look: 'atelier',
    light: 0,
    lash: 1,
    part: 'a',
    showPart: false
  });

  const EASED = [
    ['yaw', 7, 2e-4],
    ['elev', 7, 2e-4],
    ['zoom', 11, 2e-4],
    ['offX', 11, 1e-5],
    ['offY', 11, 1e-5],
    ['offZ', 11, 1e-5],
    ['focus', 5.5, 2e-4],
    ['explosion', 6.5, 4e-4],
    ['light', 4.5, 1e-3],
    ['lash', 18, 2e-3]
  ];

  const $ = id => document.getElementById(id);

  const app = {
    s: defaultState(),
    v: {},
    frame: 0,
    renderer: null,
    scene: null,
    camera: null,
    rebuild: true,
    lastTime: 0,
    pointers: new Map(),
    spin: null,
    hover: null,
    calm: false,
    autoPaused: false,
    resumeDrive: false,
    borrowedAction: false,
    offscreen: false,
    shown: {},
    canvas: null,
    abort: null,
    active: false,

    init() {
      for (const [key] of EASED) this.v[key] = this.s[key];
      this.canvas = $('canvas');
      this.active = true;
      this.abort = new AbortController();
      this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.setupRenderer(false);
      if (!EMBED_MODE) this.wireControls();
      this.setupNavigation();

      const picture = $('picture');
      this.watcher = new ResizeObserver(() => this.invalidate());
      this.watcher.observe(picture);

      const signal = this.abort.signal;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.pause(true);
        else this.resume();
      }, { signal });

      if (!EMBED_MODE) {
        document.addEventListener('fullscreenchange', () => {
          this.syncFullscreen();
          this.invalidate();
        }, { signal });
      }

      if ('IntersectionObserver' in window) {
        this.visibleObserver = new IntersectionObserver(entries => {
          this.offscreen = !entries[entries.length - 1].isIntersecting;
          if (this.offscreen) this.pause(true);
          else this.resume();
        });
        this.visibleObserver.observe(picture);
      }

      window.addEventListener('resize', () => this.invalidate(), { signal });

      if (!this.calm) {
        if (!EMBED_MODE) {
          this.v.yaw = this.s.yaw - 0.55;
          this.v.elev = this.s.elev + 0.12;
          this.v.zoom = this.s.zoom * 0.82;
        }
        if (!document.hidden && this.renderer.mode === 'webgl') {
          this.s.running = true;
        }
      }

      if (!EMBED_MODE) this.sync();
      this.invalidate();
    },

    setupRenderer(forceSoftware) {
      let engine = null;
      let gl = null;
      const basic = forceSoftware || params.get('renderer') === 'canvas';
      if (!basic) {
        try {
          gl = this.canvas.getContext('webgl2', {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false
          });
          if (gl) engine = webRenderer(this.canvas, gl);
        } catch (error) {
          console.warn('Using software 3D for this view.', error.message);
        }
      }
      if (!engine) {
        if (gl || forceSoftware) {
          const replacement = this.canvas.cloneNode(false);
          this.canvas.replaceWith(replacement);
          this.canvas = replacement;
        }
        engine = softwareRenderer(this.canvas);
      }
      this.renderer = engine;
      if (engine.mode === 'webgl') {
        this.canvas.addEventListener('webglcontextlost', event => {
          event.preventDefault();
          if (!this.active) return;
          this.useSoftware();
        }, { signal: this.abort.signal });
      }
    },

    useSoftware() {
      this.pause();
      this.setupRenderer(true);
      this.setupNavigation();
      this.rebuild = true;
      this.invalidate();
    },

    setGearCounts(na, nb) {
      const a = clamp(Math.round(Number(na)), 12, 60);
      const b = clamp(Math.round(Number(nb)), 12, 80);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return;
      if (a === this.s.na && b === this.s.nb) return;
      this.s.na = a;
      this.s.nb = b;
      this.rebuild = true;
      this.sync();
      this.invalidate();
    },

    wireControls() {
      const s = this.s;
      $('teeth-a').oninput = () => this.setGearCounts($('teeth-a').value, s.nb);
      $('teeth-b').oninput = () => this.setGearCounts(s.na, $('teeth-b').value);
      document.querySelectorAll('[data-set]').forEach(button => {
        button.onclick = () => this.setGearCounts(...button.dataset.set.split(',').map(Number));
      });
      $('run').onclick = () => this.toggleDrive();
      $('reverse').onclick = () => {
        s.reverse = !s.reverse;
        this.sync();
        this.invalidate();
      };
      $('rpm').oninput = () => {
        s.rpm = Number($('rpm').value);
        this.sync();
      };
      $('phase').oninput = () => {
        s.running = false;
        this.autoPaused = false;
        this.resumeDrive = false;
        s.angle = radians(Number($('phase').value));
        this.sync();
        this.invalidate();
      };
      $('explode').oninput = () => this.setExplosion(Number($('explode').value) / 100);
      $('reassemble').onclick = () => this.setExplosion(s.explosion > 0 ? 0 : 0.85, false);
      $('guides').onclick = () => {
        s.guides = !s.guides;
        this.sync();
        this.invalidate();
      };
      $('action').onclick = () => {
        this.borrowedAction = false;
        s.action = !s.action;
        this.sync();
        this.invalidate();
      };
      $('reset').onclick = () => {
        const { look, light } = s;
        Object.assign(s, defaultState(), { look, light });
        if (!this.calm && this.renderer?.mode === 'webgl') s.running = true;
        this.rebuild = true;
        this.lastTime = 0;
        this.spin = null;
        this.autoPaused = false;
        this.resumeDrive = false;
        this.borrowedAction = false;
        this.sync();
        this.invalidate();
      };
      $('fit').onclick = () => {
        s.zoom = 1;
        this.centre();
        this.invalidate();
      };
      const fullscreen = $('fullscreen');
      if ($('scene').requestFullscreen) fullscreen.onclick = () => this.toggleFullscreen();
      else fullscreen.hidden = true;

      document.querySelectorAll('[data-view]').forEach(button => {
        button.onclick = () => this.setView(button.dataset.view);
      });
      document.querySelectorAll('[data-look]').forEach(button => {
        if (button.tagName === 'BUTTON') {
          button.onclick = () => this.setLook(button.dataset.look);
        }
      });
      document.querySelectorAll('[data-part]').forEach(button => {
        button.onclick = () => this.inspectPart(button.dataset.part);
      });
    },

    setView(name) {
      const s = this.s;
      const preset = VIEWS[name];
      if (!preset) return;
      s.view = name;
      s.zoom = 1;
      this.centre();
      s.focus = preset.focus;
      s.yaw = this.v.yaw + shortestTurn(preset.yaw - this.v.yaw);
      s.elev = preset.elev;
      this.spin = null;
      if (name === 'mesh') {
        if (!s.action) this.borrowedAction = true;
        s.action = true;
        if (s.explosion > 0) this.setExplosion(0, false);
        s.part = 'mesh';
        s.showPart = false;
      } else if (this.borrowedAction) {
        this.borrowedAction = false;
        s.action = false;
      }
      if (!EMBED_MODE) this.sync();
      this.invalidate();
    },

    setLook(name) {
      const s = this.s;
      if (!LOOKS[name]) return;
      const leavingXray = s.look === 'xray';
      s.look = name;
      if (name !== 'xray') {
        s.light = name === 'daylight' ? 1 : 0;
        if (leavingXray) this.v.light = s.light;
      }
      this.syncLook();
      this.invalidate();
    },

    syncLook() {
      $('picture').dataset.look = this.s.look;
      document.querySelectorAll('button[data-look]').forEach(b => {
        const active = b.dataset.look === this.s.look;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('active', active);
      });
    },

    syncView() {
      document.querySelectorAll('button[data-view]').forEach(b => {
        const active = b.dataset.view === this.s.view;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('active', active);
      });
    },

    setExplosion(f, direct = true) {
      const s = this.s;
      const wasExploded = s.explosion > 0;
      s.explosion = clamp(f, 0, 1);
      if (direct) this.v.explosion = s.explosion;
      if (!wasExploded && s.explosion > 0) this.resumeDrive = s.running || this.autoPaused;
      if (wasExploded && s.explosion === 0 && this.resumeDrive) {
        this.resumeDrive = false;
        s.running = !document.hidden && !this.offscreen;
        this.autoPaused = !s.running;
        this.lastTime = 0;
      }
      if (s.explosion > 0) {
        s.running = false;
        this.autoPaused = false;
        s.part = 'stack';
        s.showPart = false;
        if (s.focus > 0) {
          s.focus = 0;
          s.view = 'free';
        }
      }
      this.sync();
      this.invalidate();
    },

    inspectPart(part) {
      if (EMBED_MODE) return;
      if (part === 'mesh') {
        this.setView('mesh');
        return;
      }
      this.s.part = part;
      this.s.showPart = part !== 'stack';
      this.syncInspector();
      this.invalidate();
    },

    toggleDrive() {
      if (this.s.explosion > 0) return;
      this.s.running = !this.s.running;
      this.autoPaused = false;
      this.resumeDrive = false;
      this.lastTime = 0;
      if (!EMBED_MODE) this.sync();
      this.invalidate();
    },

    pause(automatic = false) {
      if (automatic && !this.s.running) return;
      this.autoPaused = automatic;
      this.s.running = false;
      this.lastTime = 0;
      if (this.active && !EMBED_MODE) this.sync();
      this.invalidate();
    },

    resume() {
      if (this.autoPaused && !document.hidden && !this.offscreen && this.s.explosion === 0) {
        this.autoPaused = false;
        this.s.running = true;
        this.lastTime = 0;
        if (!EMBED_MODE) this.sync();
      }
      this.invalidate();
    },

    toggleFullscreen() {
      const stage = $('scene');
      if (document.fullscreenElement === stage) document.exitFullscreen?.();
      else stage.requestFullscreen().catch(() => {});
    },

    syncFullscreen() {
      const btn = $('fullscreen');
      if (!btn) return;
      const active = document.fullscreenElement === $('scene');
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = active ? 'Exit' : 'Fullscreen';
    },

    syncInspector() {
      const s = this.s;
      const pair = gearPair(s.na, s.nb);
      document.querySelectorAll('[data-part]').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.part === s.part));
      });
      let title, note;
      if (s.part === 'a') {
        title = 'Brass driver · the input wheel';
        note = `Its ${s.na} teeth carry ${s.na} tooth spaces through the mesh in one full turn. The green enamel witness dot lets you follow the same spot around the rim, and the tooth count is engraved on the spoke opposite.`;
      } else if (s.part === 'b') {
        title = 'Nickel-finished follower · the output wheel';
        note = `The follower has ${s.nb} teeth. For one driver turn it travels ${format(s.na / s.nb, 3)} turns in the opposite direction. The gold witness dot marks its phase.`;
      } else if (s.part === 'mesh') {
        title = 'The mesh · where the ratio is made';
        note = `Contact rides a straight line tilted 20° from the common tangent: the line of action. Each pair of teeth meets on it, crosses the pitch point and lets go. With a contact ratio of ${format(pair.contactRatio, 2)} the next pair has always engaged first, so the motion never stutters.`
          + (pair.stubA || pair.stubB ? ' The larger wheel’s tips are shortened slightly here so they clear the small wheel’s roots.' : '');
      } else {
        title = 'Bearing stack · follow the shaft upward';
        note = 'From the bed upward: bearing housing, bright race, green seal, spacer, wheel with its boss, retaining washer, and socket cap. Explode the view to separate and label the layers. The shafts stay seated.';
      }
      $('part-title').textContent = title;
      $('part-note').textContent = note;
    },

    syncMotion() {
      if (EMBED_MODE) return;
      const s = this.s;
      const shown = this.shown;
      const raw = s.angle * 180 / Math.PI;
      const phase = Math.round(Math.abs(raw - 360) < 1e-8 && !s.running ? 360 : ((raw % 360) + 360) % 360);
      if (phase !== shown.phase) {
        shown.phase = phase;
        $('phase').value = phase;
        $('phaseval').textContent = phase + '°';
      }
      const turnsIn = s.angle / TAU;
      const turnsOut = -turnsIn * s.na / s.nb;
      const textIn = format(turnsIn, 2);
      const textOut = format(turnsOut, 2);
      if (textIn !== shown.turnsIn || textOut !== shown.turnsOut) {
        shown.turnsIn = textIn;
        shown.turnsOut = textOut;
        $('turns-a').textContent = textIn.replace('-', '−');
        $('turns-b').textContent = textOut.replace('-', '−');
      }
      const part = turns => (((turns % 1) + 1) % 1 * 100).toFixed(1);
      const arcIn = part(turnsIn);
      const arcOut = part(Math.abs(turnsOut) * Math.sign(turnsIn || 1));
      if (arcIn !== shown.arcIn) {
        shown.arcIn = arcIn;
        $('dial-a').setAttribute('stroke-dasharray', arcIn + ' 100');
      }
      if (arcOut !== shown.arcOut) {
        shown.arcOut = arcOut;
        $('dial-b').setAttribute('stroke-dasharray', arcOut + ' 100');
      }
    },

    sync() {
      if (EMBED_MODE) return;
      const s = this.s;
      const m = computeMetrics(s.na, s.nb, s.rpm, s.reverse);
      const exploded = s.explosion > 0;

      $('ratio').textContent = `${m.ratioIn} : ${m.ratioOut}`;
      $('category').textContent = m.category;
      $('note').textContent = `One input turn gives ${format(m.outputTurnsPerInput, 3)} output ${s.na === s.nb ? 'turn' : 'turns'}, in the opposite direction.`;

      $('teeth-a').value = s.na;
      $('teeth-b').value = s.nb;
      $('acount').textContent = s.na;
      $('bcount').textContent = s.nb;
      $('rpm').value = s.rpm;
      $('rpmval').textContent = format(s.rpm, 1) + ' rpm';

      const outMag = format(Math.abs(m.outputRpm), 2);
      $('d-speed').textContent = (m.outputRpm < 0 ? '−' : '+') + outMag;
      $('d-torque').textContent = '× ' + format(m.torqueMultiple, 2);
      $('d-contact').textContent = format(m.contactRatio, 2);
      $('d-mesh').textContent = format(m.toothPassHz, 2);
      $('d-centre').textContent = format(m.centreDistanceMm, 1);
      $('d-hunt').textContent = m.huntingTurns;
      $('d-hunt-unit').textContent = m.huntingTurns === 1 ? 'turn' : 'turns';

      $('explode').value = Math.round(s.explosion * 100);
      $('exval').textContent = Math.round(s.explosion * 100) + '%';
      $('reverse').setAttribute('aria-pressed', String(s.reverse));
      $('guides').setAttribute('aria-pressed', String(s.guides));
      $('action').setAttribute('aria-pressed', String(s.action));
      $('reassemble').textContent = exploded ? 'Reassemble' : 'Explode';

      const run = $('run');
      run.setAttribute('aria-pressed', String(s.running));
      run.disabled = exploded;
      run.title = exploded ? 'Reassemble to run the gears.' : 'Run or pause the gear pair.';
      run.querySelector('span').textContent = s.running ? 'Pause' : 'Run';

      const chip = $('status-chip');
      chip.className = 'chip ' + (exploded ? 'warn' : s.running ? 'ok' : 'info');
      chip.textContent = exploded ? 'EXPLODED · INSPECTION' : s.running ? 'ASSEMBLED · RUNNING' : 'ASSEMBLED · PAUSED';

      document.querySelectorAll('[data-set]').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.set === `${s.na},${s.nb}`));
      });

      this.syncMotion();
      this.syncInspector();
      this.syncView();
      this.syncLook();
    },

    orbit(dx, dy, direct = false) {
      const s = this.s, v = this.v;
      s.yaw = (direct ? v.yaw : s.yaw) - dx * 0.008;
      s.elev = clamp((direct ? v.elev : s.elev) + dy * 0.007, MIN_ELEV, MAX_ELEV);
      if (direct) {
        v.yaw = s.yaw;
        v.elev = s.elev;
      }
      if (s.view !== 'mesh') s.view = 'free';
      if (!EMBED_MODE) this.syncView();
      this.invalidate();
    },

    // Move the look-at point so the model follows the pointer: dx, dy in CSS pixels.
    // One pixel equals 2·distance·tan(fov/2)/height world units at the target's depth.
    pan(dx, dy, direct = false) {
      const cam = this.camera;
      if (!cam) return;
      const s = this.s, v = this.v;
      const base = direct ? v : s;
      const k = 2 * cam.distance * cam.tanY / Math.max(1, cam.height);
      const off = [base.offX, base.offY, base.offZ].map((o, i) => o - (cam.right[i] * dx - cam.up[i] * dy) * k);
      const reach = Math.hypot(...off);
      const limit = cam.span * 0.75;
      if (reach > limit) for (let i = 0; i < 3; i++) off[i] *= limit / reach;
      [s.offX, s.offY, s.offZ] = off;
      if (direct) [v.offX, v.offY, v.offZ] = off;
      if (s.view !== 'mesh') s.view = 'free';
      if (!EMBED_MODE) this.syncView();
      this.invalidate();
    },

    centre() {
      this.s.offX = this.s.offY = this.s.offZ = 0;
    },

    pick(clientX, clientY) {
      if (!this.camera || !this.scene) return null;
      const rect = this.canvas.getBoundingClientRect();
      const cam = this.camera;
      const d = this.scene.dim;
      const u = (clientX - rect.left) / rect.width * 2 - 1;
      const w = 1 - (clientY - rect.top) / rect.height * 2;
      const ray = unit(cam.backwards.map((back, i) => -back + cam.right[i] * u * cam.tanX + cam.up[i] * w * cam.tanY));
      let best = null;
      for (const [side, cx, r] of [['a', d.ca, d.pair.tipA], ['b', d.cb, d.pair.tipB]]) {
        const t = (WHEEL_TOP + this.v.explosion * LIFT[side] - cam.eye[2]) / ray[2];
        if (!(t > 0)) continue;
        const x = cam.eye[0] + ray[0] * t;
        const y = cam.eye[1] + ray[1] * t;
        if (Math.hypot(x - cx, y) < r && (!best || t < best.t)) best = { side, t };
      }
      return best ? best.side : null;
    },

    pointSelect(clientX, clientY) {
      if (EMBED_MODE) return;
      const side = this.pick(clientX, clientY);
      if (side) this.inspectPart(side);
    },

    setHover(side) {
      if (side === this.hover) return;
      this.hover = side;
      this.canvas.classList.toggle('aim', !!side && !EMBED_MODE);
      this.invalidate();
    },

    setupNavigation() {
      const c = this.canvas;
      const pointers = this.pointers;
      const s = this.s;
      const v = this.v;
      const span = () => {
        const pair = [...pointers.values()];
        return Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
      };
      const middle = () => {
        const pair = [...pointers.values()];
        return [(pair[0].x + pair[1].x) / 2, (pair[0].y + pair[1].y) / 2];
      };
      // Mouse: left drag orbits; right drag, middle drag or Shift + left drag pans.
      c.oncontextmenu = e => e.preventDefault();
      c.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
      c.onpointerdown = e => {
        const mouse = e.pointerType === 'mouse';
        if (mouse && e.button > 2) return;
        if (mouse && e.button === 1) e.preventDefault();
        const panning = mouse && (e.button === 1 || e.button === 2 || e.shiftKey);
        c.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, {
          x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
          moved: false, t: e.timeStamp, vx: 0, vy: 0,
          mode: panning ? 'pan' : 'orbit'
        });
        this.spin = null;
        c.classList.add(panning ? 'panning' : 'grabbing');
        if (pointers.size === 2) {
          this.pinch = { span: Math.max(1, span()), zoom: v.zoom, mid: middle() };
          for (const p of pointers.values()) p.moved = true;
        }
      };
      c.onpointermove = e => {
        const p = pointers.get(e.pointerId);
        if (!p) {
          if (e.pointerType === 'mouse' && !EMBED_MODE) this.setHover(this.pick(e.clientX, e.clientY));
          return;
        }
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const dt = Math.max(1, e.timeStamp - p.t);
        p.x = e.clientX;
        p.y = e.clientY;
        p.t = e.timeStamp;
        if (Math.hypot(p.x - p.sx, p.y - p.sy) > 3) p.moved = true;
        if (pointers.size === 2 && this.pinch) {
          // Two fingers: spreading zooms, moving the pair pans.
          s.zoom = v.zoom = clamp(this.pinch.zoom * span() / this.pinch.span, MIN_ZOOM, MAX_ZOOM);
          const mid = middle();
          this.pan(mid[0] - this.pinch.mid[0], mid[1] - this.pinch.mid[1], true);
          this.pinch.mid = mid;
        } else if (pointers.size === 1 && p.moved && p.mode === 'pan') {
          this.pan(dx, dy, true);
        } else if (pointers.size === 1 && p.moved) {
          p.vx = lerp(p.vx, dx / dt, 0.5);
          p.vy = lerp(p.vy, dy / dt, 0.5);
          this.orbit(dx, dy, true);
        }
      };
      const end = (e, select) => {
        const p = pointers.get(e.pointerId);
        if (p && select && !p.moved && p.mode === 'orbit') this.pointSelect(e.clientX, e.clientY);
        if (p && select && p.moved && p.mode === 'orbit' && pointers.size === 1 && !this.calm && e.timeStamp - p.t < 90) {
          const yaw = clamp(-p.vx * 8, -7, 7);
          const elev = clamp(p.vy * 7, -5, 5);
          if (Math.hypot(yaw, elev) > 0.4) this.spin = { yaw, elev };
        }
        pointers.delete(e.pointerId);
        this.pinch = null;
        if (pointers.size === 0) c.classList.remove('grabbing', 'panning');
        this.invalidate();
      };
      c.onpointerup = e => end(e, true);
      c.onpointercancel = e => end(e, false);
      c.onlostpointercapture = e => end(e, false);
      c.onpointerleave = () => this.setHover(null);
      c.ondblclick = () => this.setView('studio');

      if (!EMBED_MODE) {
        c.addEventListener('wheel', e => {
          e.preventDefault();
          s.zoom = clamp(s.zoom * Math.exp(-clamp(e.deltaY, -250, 250) * 0.00135), MIN_ZOOM, MAX_ZOOM);
          this.invalidate();
        }, { passive: false, signal: this.abort.signal });
      }

      c.onkeydown = e => {
        const k = e.key;
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', ' ', 'Home'].includes(k)) return;
        e.preventDefault();
        if (e.shiftKey && k.startsWith('Arrow')) {
          const step = 40;
          if (k === 'ArrowLeft') this.pan(-step, 0);
          else if (k === 'ArrowRight') this.pan(step, 0);
          else if (k === 'ArrowUp') this.pan(0, -step);
          else this.pan(0, step);
          return;
        }
        if (k === 'ArrowLeft') this.orbit(-9, 0);
        else if (k === 'ArrowRight') this.orbit(9, 0);
        else if (k === 'ArrowUp') this.orbit(0, 8);
        else if (k === 'ArrowDown') this.orbit(0, -8);
        else if (k === 'Home') this.setView('studio');
        else if (k === ' ') this.toggleDrive();
        else {
          s.zoom = clamp(s.zoom * (k === '-' ? 0.89 : 1.12), MIN_ZOOM, MAX_ZOOM);
          this.invalidate();
        }
      };
    },

    invalidate() {
      if (!this.active || this.frame) return;
      this.frame = requestAnimationFrame(now => this.paint(now));
    },

    advance(dt) {
      const s = this.s, v = this.v;
      let busy = false;
      s.lash = s.reverse ? -1 : 1;
      if (this.spin && !this.pointers.size) {
        s.yaw = v.yaw = v.yaw + this.spin.yaw * dt;
        s.elev = v.elev = clamp(v.elev + this.spin.elev * dt, MIN_ELEV, MAX_ELEV);
        const decay = Math.exp(-dt * 4.5);
        this.spin.yaw *= decay;
        this.spin.elev *= decay;
        if (Math.hypot(this.spin.yaw, this.spin.elev) < 0.03) this.spin = null;
        else busy = true;
      }
      for (const [key, rate, snap] of EASED) {
        const gap = s[key] - v[key];
        if (this.calm || Math.abs(gap) < snap) v[key] = s[key];
        else {
          v[key] += gap * (1 - Math.exp(-dt * rate));
          busy = true;
        }
      }
      return busy;
    },

    paint(now) {
      this.frame = 0;
      if (!this.active || !this.renderer) return;
      const s = this.s, v = this.v;
      if (this.rebuild) {
        this.scene = makeScene(s.na, s.nb, this.renderer.mode !== 'webgl');
        this.renderer.load(this.scene);
        this.rebuild = false;
      }
      const dt = this.lastTime ? clamp((now - this.lastTime) / 1000, 0, 0.1) : 0;
      this.lastTime = now;
      const direction = s.reverse ? -1 : 1;
      let busy = this.advance(dt);
      if (s.running) {
        s.angle += direction * TAU * s.rpm * dt / 60;
        busy = true;
      }
      this.syncMotion();

      const picture = $('picture');
      const rect = picture.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const webgl = this.renderer.mode === 'webgl';
      const ratio = Math.min(devicePixelRatio || 1, webgl ? 2 : 1.1, Math.sqrt((webgl ? 3.2e6 : 9e5) / (w * h)));
      const cw = Math.max(1, Math.round(w * ratio));
      const ch = Math.max(1, Math.round(h * ratio));
      if (this.canvas.width !== cw) this.canvas.width = cw;
      if (this.canvas.height !== ch) this.canvas.height = ch;

      this.camera = cameras(this.scene, v, w, h);
      const pair = this.scene.dim.pair;
      const models = this.scene.nodes.map(node => modelFor(node, s.angle, pair, v.explosion, v.lash));
      const state = {
        angle: s.angle,
        explosion: v.explosion,
        lash: v.lash,
        look: s.look,
        light: v.light,
        hover: this.hover
      };
      try {
        this.renderer.draw(this.scene, state, this.camera, models);
      } catch (error) {
        if (!webgl) throw error;
        console.warn('Using software 3D for this view.', error.message);
        this.useSoftware();
        return;
      }
      if (!EMBED_MODE) this.drawOverlay();
      $('loading').hidden = true;
      picture.dataset.ready = 'true';
      if (busy) this.frame = requestAnimationFrame(t => this.paint(t));
      else this.lastTime = 0;
    },

    drawOverlay() {
      const s = this.s, v = this.v;
      const svg = $('overlay');
      const cam = this.camera;
      const d = this.scene.dim;
      const pair = d.pair;
      const ex = v.explosion;
      const assembled = ex < 0.02;
      const labels = clamp((ex - 0.2) / 0.25, 0, 1);

      if (!s.guides && !s.action && !s.showPart && labels === 0) {
        if (svg.childNodes.length) svg.replaceChildren();
        return;
      }
      svg.setAttribute('viewBox', `0 0 ${cam.width} ${cam.height}`);

      const pixel = (x, y, z) => {
        const p = project([x, y, z], cam.vp);
        return [(p[0] + 1) * cam.width / 2, (1 - p[1]) * cam.height / 2, p[3] > 0.02];
      };
      const pos = p => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      const top = side => WHEEL_TOP + 0.014 + ex * LIFT[side];
      const trace = (points, cls) => {
        let path = '', pen = false;
        for (const p of points) {
          if (p[2]) path += (pen ? 'L' : 'M') + pos(p);
          pen = p[2];
        }
        return path ? `<path class="${cls}" d="${path}"/>` : '';
      };
      const ring = (cx, r, z, cls) =>
        trace(Array.from({ length: 97 }, (_, i) => pixel(cx + r * Math.cos(TAU * i / 96), r * Math.sin(TAU * i / 96), z)), cls);

      const wheels = [['a', d.ca, d.ra, pair.baseA], ['b', d.cb, d.rb, pair.baseB]];
      const out = [];

      if (s.guides) {
        for (const [side, cx, r] of wheels) {
          out.push(ring(cx, r, top(side), 'halo'), ring(cx, r, top(side), 'pitch ' + side));
        }
      }
      if (s.action && assembled) {
        const z = top('a');
        const direction = s.reverse ? -1 : 1;
        const sinA = Math.sin(PRESSURE);
        const cosA = Math.cos(PRESSURE);
        const px = d.ra - d.rb;
        const along = t => pixel(px + t * sinA, direction * t * cosA, z);
        for (const [side, cx, , base] of wheels) out.push(ring(cx, base, z, 'base ' + side));
        const span = (a, b) => Array.from({ length: 13 }, (_, i) => along(lerp(a, b, i / 12)));
        const from = along(-d.ra * sinA);
        const to = along(d.rb * sinA);
        const whole = span(-d.ra * sinA, d.rb * sinA);
        out.push(trace(whole, 'halo'), trace(whole, 'action'), trace(span(-pair.approach, pair.recess), 'active'));
        for (const p of [from, to]) {
          if (p[2]) out.push(`<circle class="tangent" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>`);
        }
        const pp = along(0);
        if (pp[2]) out.push(`<path class="pitchpoint" d="M${pp[0].toFixed(1)} ${(pp[1] - 5).toFixed(1)}l5 5l-5 5l-5 -5Z"/>`);
        for (const t of contactPoints(pair, s.angle, direction)) {
          const p = along(t);
          if (p[2]) {
            out.push(`<circle class="glow" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="9"/><circle class="contact" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.6"/>`);
          }
        }
        const high = from[1] < to[1] ? from : to;
        if (high[2]) {
          const lx = clamp(high[0] + 10, 8, cam.width - 150);
          const ly = clamp(high[1] - 9, 28, cam.height - 28);
          out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">LINE OF ACTION · 20°</text>`);
        }
        if (v.focus > 0.5 && pp[2]) {
          out.push(`<text x="${(pp[0] + 11).toFixed(1)}" y="${(pp[1] + (direction > 0 ? 16 : -9)).toFixed(1)}">PITCH POINT</text>`);
        }
      }
      if (s.showPart && (s.part === 'a' || s.part === 'b')) {
        const [side, cx, r] = wheels[s.part === 'a' ? 0 : 1];
        const p = pixel(cx + r * 0.57, r * 0.2, top(side));
        const label = side === 'a' ? `01 · DRIVER · ${s.na}T` : `02 · FOLLOWER · ${s.nb}T`;
        const width = label.length * 6.7 + 20;
        const x = clamp(p[0] + (side === 'a' ? -width - 26 : 30), 10, cam.width - width - 10);
        const y = clamp(p[1] - 52, 20, cam.height - 44);
        const jx = x + (side === 'a' ? width : 0);
        if (p[2]) {
          out.push(
            `<path class="leader" d="M${pos(p)}L${jx.toFixed(1)} ${(y + 11).toFixed(1)}"/>` +
            `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"/>` +
            `<rect class="tag" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="22" rx="6"/>` +
            `<text class="tag-text" x="${(x + 10).toFixed(1)}" y="${(y + 14.6).toFixed(1)}">${label}</text>`
          );
        }
      }
      if (labels > 0) {
        const axis = side => pixel(side === 'a' ? d.ca : d.cb, 0, 0.6 + ex)[0];
        const options = axis('a') <= axis('b') ? [['a', -1], ['b', 1]] : [['a', 1], ['b', -1]];
        const fits = ([side, hand]) => {
          const edge = pixel(
            (side === 'a' ? d.ca : d.cb) + hand * cam.right[0] * d.hub[side].tip,
            hand * cam.right[1] * d.hub[side].tip,
            WHEEL_TOP + ex * LIFT[side]
          )[0];
          return hand < 0 ? edge > 190 : edge < cam.width - 190;
        };
        const [side, hand] = options.find(fits) || options[0];
        const hub = d.hub[side];
        const cx = side === 'a' ? d.ca : d.cb;
        const rows = [
          ['Socket cap screw', 0.87 + 2.02 * ex, hub.hubRadius * 0.52],
          ['Retaining washer', 0.825 + 1.72 * ex, hub.hubRadius * 0.79],
          [`${side === 'a' ? 'Driver' : 'Follower'} wheel · ${side === 'a' ? s.na : s.nb}T`, 0.55 + LIFT[side] * ex, hub.tip],
          ['Spacer', 0.362 + 0.66 * ex, hub.hubRadius * 0.78],
          ['Bearing race + seal', 0.30 + 0.34 * ex, hub.hubRadius * 0.99],
          ['Bearing housing', 0.195 + 0.10 * ex, hub.hubRadius * 1.24],
          ['Shaft', 0.26 + 0.22 * ex, hub.shaftRadius]
        ].map(([text, z, r]) => ({
          text,
          p: pixel(cx + hand * cam.right[0] * r, hand * cam.right[1] * r, z)
        })).filter(row => row.p[2]);

        const column = hand < 0
          ? Math.min(...rows.map(row => row.p[0])) - 34
          : Math.max(...rows.map(row => row.p[0])) + 34;
        rows.sort((a, b) => a.p[1] - b.p[1]);
        let y = -Infinity;
        const group = [];
        for (const row of rows) {
          y = Math.max(row.p[1], y + 17);
          group.push(
            `<path class="leader" d="M${pos(row.p)}L${column.toFixed(1)} ${y.toFixed(1)}"/>` +
            `<circle class="dot" cx="${row.p[0].toFixed(1)}" cy="${row.p[1].toFixed(1)}" r="2.4"/>` +
            `<text x="${(column + hand * 7).toFixed(1)}" y="${(y + 3.6).toFixed(1)}" text-anchor="${hand < 0 ? 'end' : 'start'}">${row.text.toUpperCase()}</text>`
          );
        }
        if (group.length) out.push(`<g opacity="${labels.toFixed(2)}">${group.join('')}</g>`);
      }
      svg.innerHTML = out.join('');
    }
  };

  window.GearRoomApp = app;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
  } else {
    app.init();
  }
})();
