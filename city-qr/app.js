/**
 * ============================================================================
 * City QR — Main Application Controller
 * Handles user interactions, preset switching, audio feedback, PNG export,
 * share-link serialization, and real-time state synchronization.
 * ============================================================================
 */

import { CityEngine, COLOR_PALETTES } from './city-engine.js';
import {
  DEFAULT_URL,
  DEFAULT_STYLE,
  DEFAULT_PALETTE,
  normalizeUrl,
  validateStyle,
  validatePalette,
  parseStateFromSearch,
  buildShareUrl,
  findMatchingPreset
} from './model.js';

const ICON_QR = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`;
const ICON_LAYERS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`;
const ICON_HINT_QR = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`;
const ICON_HINT_LAYERS = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`;

// Application State
const state = {
  url: DEFAULT_URL,
  style: DEFAULT_STYLE,
  paletteId: DEFAULT_PALETTE,
  soundEnabled: true,
  isQrMode: false
};

let engine = null;
let audioCtx = null;
let renderedUrl = DEFAULT_URL;
let debounceTimer = null;
let toastTimer = null;
let copyLabelTimer = null;

// Sound Synthesizer (Procedural Web Audio API)
function playSound(type) {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.06);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.start(t);
      osc.stop(t + 0.06);
    } else if (type === 'glide') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(660, t + 0.35);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.4);
    } else if (type === 'capture') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, t);
      osc.frequency.setValueAtTime(1800, t + 0.05);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  } catch (_err) {
    // Audio context blocked before a user gesture
  }
}

// Initialize on DOM load
window.addEventListener('DOMContentLoaded', () => {
  restoreStateFromURL();
  applyPaletteSwatches();
  initEngine();
  bindUIEvents();
  updateUI();
  updateQrReadout();
});

function applyPaletteSwatches() {
  document.querySelectorAll('.palette-btn').forEach((btn) => {
    const pid = btn.getAttribute('data-palette');
    const pal = COLOR_PALETTES.find((p) => p.id === pid);
    const swatch = btn.querySelector('.palette-swatch');
    if (pal && swatch) {
      swatch.style.backgroundColor = pal.accent;
    }
  });
}

function updateQrReadout() {
  const el = document.getElementById('qr-readout');
  if (!el || !engine || !engine.moduleCount) return;
  el.textContent = `${engine.moduleCount}×${engine.moduleCount} · ECC H`;
}

function initEngine() {
  const container = document.getElementById('canvas-container');
  const pal = COLOR_PALETTES.find((p) => p.id === state.paletteId) || COLOR_PALETTES[0];

  engine = new CityEngine(container, {
    text: state.url,
    style: state.style,
    palette: pal,
    getViewInsets,
    onModeChange: (isQr) => {
      state.isQrMode = isQr;
      updateHintBar();
      updateToggleBtn();
      playSound('glide');

      const hud = document.getElementById('scanner-hud');
      if (hud) hud.classList.toggle('active', isQr);
      positionScannerHud();
    }
  });
  renderedUrl = state.url;

  window.addEventListener('resize', () => {
    syncMobileDrawerOnResize();
    positionScannerHud();
  });

  // Tap on canvas (without dragging) toggles 3D City <-> QR Scan Mode
  let pointerDownPos = null;
  let pointerDownTime = 0;

  container.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    pointerDownTime = performance.now();
  });

  container.addEventListener('pointerup', (e) => {
    if (!pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    const time = performance.now() - pointerDownTime;

    if (dist < 8 && time < 400) {
      engine.toggleViewMode();
    }
    pointerDownPos = null;
  });
}

function syncPresetButtons(rawValue) {
  const match = findMatchingPreset(rawValue);
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    const isMatch = Boolean(match && btn.getAttribute('data-url') === match.url);
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
  });
}

function hideShareFallback() {
  const box = document.getElementById('share-fallback');
  if (box) box.hidden = true;
}

function showShareFallback(shareUrl) {
  const box = document.getElementById('share-fallback');
  const input = document.getElementById('share-fallback-input');
  if (!box || !input) return;
  input.value = shareUrl;
  box.hidden = false;
  try {
    input.focus({ preventScroll: true });
    input.select();
    input.setSelectionRange(0, shareUrl.length);
  } catch (_err) {
    // Ignore focus/selection error
  }
}

function commitInputUrl(rawValue, { updateQr = true } = {}) {
  clearTimeout(debounceTimer);
  debounceTimer = null;

  const nextUrl = normalizeUrl(rawValue);
  state.url = nextUrl;

  if (updateQr && engine && nextUrl !== renderedUrl) {
    try {
      const ok = engine.updateQR(nextUrl);
      if (ok) {
        renderedUrl = nextUrl;
        updateQrReadout();
      } else {
        showToast('Link too long for Level-H QR', 'error');
      }
    } catch (_err) {
      // Do not break callers if WebGL context is busy
    }
  }

  updateURLParams();
  syncPresetButtons(rawValue);
}

/**
 * Synchronous, Safari/WebKit-safe execCommand('copy') inside the live user gesture.
 * Uses an in-viewport 2x2 transparent textarea (never offscreen/opacity:0/readOnly)
 * AND a capture-phase `copy` listener writing `clipboardData.setData('text/plain', text)`.
 */
function syncExecCopy(text) {
  let intercepted = false;
  const onCopy = (e) => {
    if (!e.clipboardData) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', text);
    intercepted = true;
  };
  document.addEventListener('copy', onCopy, { capture: true });

  const prevActive = document.activeElement;
  const selection = window.getSelection?.();
  const prevRanges = [];
  if (selection) {
    for (let i = 0; i < selection.rangeCount; i++) {
      prevRanges.push(selection.getRangeAt(i).cloneRange());
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.contentEditable = 'true';
  textarea.setAttribute('aria-hidden', 'true');
  textarea.tabIndex = -1;
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.width = '2px';
  textarea.style.height = '2px';
  textarea.style.padding = '0';
  textarea.style.border = '0';
  textarea.style.margin = '0';
  textarea.style.outline = 'none';
  textarea.style.boxShadow = 'none';
  textarea.style.background = 'transparent';
  textarea.style.opacity = '0.001';
  textarea.style.fontSize = '16px';
  textarea.style.userSelect = 'text';
  textarea.style.webkitUserSelect = 'text';

  document.body.appendChild(textarea);
  let ok = false;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(textarea);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const execOk = Boolean(document.execCommand && document.execCommand('copy'));
    ok = execOk || intercepted;
  } catch (_err) {
    ok = intercepted;
  } finally {
    document.removeEventListener('copy', onCopy, { capture: true });
    document.body.removeChild(textarea);
    if (selection) {
      try {
        selection.removeAllRanges();
        prevRanges.forEach((r) => selection.addRange(r));
      } catch (_e) {
        // Ignore selection restore error
      }
    }
    if (prevActive && typeof prevActive.focus === 'function') {
      try {
        prevActive.focus({ preventScroll: true });
      } catch (_e) {
        // Ignore focus restoration error
      }
    }
  }
  return ok;
}

/**
 * Initiates async Clipboard API AND synchronous Safari-safe fallback in the SAME
 * synchronous click tick so async rejection (e.g. Safari/Firefox NotAllowedError)
 * never loses user-gesture activation before the fallback runs.
 */
function copyTextToClipboard(text) {
  let asyncPromise = null;
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      asyncPromise = Promise.resolve(navigator.clipboard.writeText(text)).then(
        () => true,
        () => false
      );
    } catch (_err) {
      asyncPromise = null;
    }
  }

  const syncOk = syncExecCopy(text);

  if (!asyncPromise) {
    return Promise.resolve(syncOk);
  }
  return asyncPromise.then((asyncOk) => asyncOk || syncOk);
}

function setMobileDrawerOpen(isOpen) {
  const panel = document.getElementById('control-panel');
  const hintBar = document.getElementById('floating-hint');
  const mobileToggle = document.getElementById('mobile-toggle');
  if (!panel || !hintBar || !mobileToggle) return;

  panel.classList.toggle('mobile-open', isOpen);
  hintBar.classList.toggle('hidden-mobile', isOpen);
  mobileToggle.classList.toggle('active', isOpen);
  mobileToggle.setAttribute('aria-expanded', String(isOpen));
}

function syncMobileDrawerOnResize() {
  if (!window.matchMedia('(max-width: 768px)').matches) {
    setMobileDrawerOpen(false);
  }
}

function bindUIEvents() {
  const inpUrl = document.getElementById('inp-url');
  const btnClear = document.getElementById('btn-clear');
  const btnToggle = document.getElementById('btn-toggle-view');
  const btnCopy = document.getElementById('btn-copy-link');
  const btnCopyLabel = document.getElementById('btn-copy-label');
  const btnDownload = document.getElementById('btn-download');
  const hintBar = document.getElementById('floating-hint');
  const mobileToggle = document.getElementById('mobile-toggle');
  const panel = document.getElementById('control-panel');

  // URL Input with Debounce
  inpUrl.value = state.url;

  inpUrl.addEventListener('input', (e) => {
    const raw = e.target.value;
    state.url = normalizeUrl(raw);
    syncPresetButtons(raw);
    hideShareFallback();

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (engine && state.url !== renderedUrl) {
        const ok = engine.updateQR(state.url);
        if (ok) {
          renderedUrl = state.url;
          updateQrReadout();
        } else {
          showToast('Link too long for Level-H QR', 'error');
        }
      }
      updateURLParams();
    }, 400);
  });

  inpUrl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      commitInputUrl(e.target.value, { updateQr: true });
      engine.setMode(true);
    }
  });

  btnClear.addEventListener('click', () => {
    inpUrl.value = '';
    hideShareFallback();
    commitInputUrl('', { updateQr: true });
    inpUrl.focus();
    playSound('click');
  });

  // Preset Pills
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.getAttribute('data-url');
      if (!url) return;
      inpUrl.value = url;
      hideShareFallback();
      commitInputUrl(url, { updateQr: true });
      playSound('click');
    });
  });

  // Architectural Styles
  document.querySelectorAll('.style-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const styleId = validateStyle(btn.getAttribute('data-style'));
      state.style = styleId;
      hideShareFallback();
      engine.setCityStyle(styleId);
      updateURLParams();
      playSound('click');

      document.querySelectorAll('.style-btn').forEach((b) => {
        const active = b.getAttribute('data-style') === styleId;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  // Color Palettes
  document.querySelectorAll('.palette-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = validatePalette(btn.getAttribute('data-palette'));
      state.paletteId = pid;
      hideShareFallback();
      engine.setColorPalette(pid);
      updateURLParams();
      playSound('click');

      document.querySelectorAll('.palette-btn').forEach((b) => {
        const active = b.getAttribute('data-palette') === pid;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  // Toggle View Button (3D City <-> QR Scan Mode)
  btnToggle.addEventListener('click', () => {
    engine.toggleViewMode();
    playSound('click');
  });

  // Bottom Floating Hint Bar (Tap to toggle)
  hintBar.addEventListener('click', () => {
    engine.toggleViewMode();
  });

  // Copy Link Button — compute shareUrl and initiate clipboard copy FIRST inside
  // the synchronous click tick before any WebGL/history work or async awaits.
  btnCopy.addEventListener('click', () => {
    const rawValue = inpUrl.value;
    const liveState = {
      url: normalizeUrl(rawValue),
      style: state.style,
      paletteId: state.paletteId
    };
    const shareUrl = buildShareUrl(window.location.href, liveState);

    // Trigger both async Clipboard API and synchronous Safari-safe fallback immediately
    const copyPromise = copyTextToClipboard(shareUrl);

    // Now safely flush debounce, QR update, and history URL sync
    try {
      commitInputUrl(rawValue, { updateQr: true });
    } catch (_err) {
      // Never abort clipboard feedback if state sync fails
    }

    copyPromise.then((copied) => {
      if (copied) {
        hideShareFallback();
        showToast('Link copied');
        playSound('click');
        btnCopy.classList.add('copied');
        if (btnCopyLabel) btnCopyLabel.textContent = 'Copied';
        clearTimeout(copyLabelTimer);
        copyLabelTimer = setTimeout(() => {
          copyLabelTimer = null;
          btnCopy.classList.remove('copied');
          if (btnCopyLabel) btnCopyLabel.textContent = 'Copy Link';
        }, 1800);
      } else {
        clearTimeout(copyLabelTimer);
        copyLabelTimer = null;
        btnCopy.classList.remove('copied');
        if (btnCopyLabel) btnCopyLabel.textContent = 'Copy Link';
        showShareFallback(shareUrl);
        showToast('Press ⌘C / Ctrl+C to copy link', 'error');
      }
    });
  });

  // Download High-Res Image
  btnDownload.addEventListener('click', () => {
    playSound('capture');
    const dataUrl = engine.capture(2);
    const filename = state.isQrMode ? 'city-qr-code.png' : 'city-skyline-3d.png';

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showToast('PNG saved');
  });

  // Mobile drawer toggle
  if (mobileToggle && panel) {
    mobileToggle.addEventListener('click', () => {
      const nextOpen = !panel.classList.contains('mobile-open');
      setMobileDrawerOpen(nextOpen);
      playSound('click');
    });
  }
}

// Screen margins (px) the QR code must keep clear of: header on top, hint bar
// at the bottom and, on desktop, the floating control panel on the right
function getViewInsets() {
  const container = document.getElementById('canvas-container');
  const w = container.clientWidth;
  const h = container.clientHeight;
  const gap = 16;
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };

  const header = document.querySelector('.brand-header');
  const hint = document.getElementById('floating-hint');
  const panel = document.getElementById('control-panel');

  if (header) insets.top = header.getBoundingClientRect().bottom + gap;
  if (hint) {
    const hintRect = hint.getBoundingClientRect();
    insets.bottom = hintRect.height > 0 ? (h - hintRect.top + gap) : gap;
  }
  if (panel && !window.matchMedia('(max-width: 768px)').matches) {
    insets.right = w - panel.getBoundingClientRect().left + gap;
  }
  return insets;
}

// Scanner HUD corners frame the same square the engine fits the QR code into
function positionScannerHud() {
  const hud = document.getElementById('scanner-hud');
  const container = document.getElementById('canvas-container');
  if (!hud || !container) return;

  const ins = getViewInsets();
  const freeW = Math.max(1, container.clientWidth - ins.left - ins.right);
  const freeH = Math.max(1, container.clientHeight - ins.top - ins.bottom);

  hud.style.setProperty('--hud-cx', `${ins.left + freeW / 2}px`);
  hud.style.setProperty('--hud-cy', `${ins.top + freeH / 2}px`);
  hud.style.setProperty('--hud-half', `${Math.min(freeW, freeH) / 2}px`);
}

function updateHintBar() {
  const icon = document.getElementById('hint-icon-svg');
  const text = document.getElementById('hint-text-main');
  const sub = document.getElementById('hint-text-sub');
  if (!icon || !text || !sub) return;

  if (state.isQrMode) {
    icon.innerHTML = ICON_HINT_QR;
    text.textContent = 'Ready to scan';
    sub.textContent = 'Tap to return to 3D';
  } else {
    icon.innerHTML = ICON_HINT_LAYERS;
    text.textContent = 'Tap city to align QR';
    sub.textContent = 'Drag to orbit · Scroll to zoom';
  }
}

function updateToggleBtn() {
  const btn = document.getElementById('btn-toggle-view');
  if (!btn) return;
  if (state.isQrMode) {
    btn.innerHTML = `${ICON_LAYERS}<span>3D Skyline</span>`;
    btn.classList.remove('primary');
    btn.classList.add('secondary-wide');
  } else {
    btn.innerHTML = `${ICON_QR}<span>Align to QR</span>`;
    btn.classList.remove('secondary-wide');
    btn.classList.add('primary');
  }
}

function updateUI() {
  document.querySelectorAll('.style-btn').forEach((b) => {
    const active = b.getAttribute('data-style') === state.style;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('.palette-btn').forEach((b) => {
    const active = b.getAttribute('data-palette') === state.paletteId;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });

  const inpUrl = document.getElementById('inp-url');
  syncPresetButtons(inpUrl ? inpUrl.value : state.url);

  updateHintBar();
  updateToggleBtn();
}

function showToast(message, variant = 'default') {
  const toast = document.getElementById('toast-notice');
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle('is-error', variant === 'error');
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toastTimer = null;
    toast.classList.remove('show');
  }, 2200);
}

function updateURLParams() {
  try {
    const shareUrl = buildShareUrl(window.location.href, state);
    const nextSearch = new URL(shareUrl).search;
    window.history.replaceState(null, '', nextSearch);
  } catch (_err) {
    // Ignore history API errors in restricted origins (e.g. opaque/sandboxed frames)
  }
}

function restoreStateFromURL() {
  const parsed = parseStateFromSearch(window.location.search);
  state.url = parsed.url;
  state.style = parsed.style;
  state.paletteId = parsed.paletteId;
}
