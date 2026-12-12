/* ==========================================================================
   CV Password Gate · Client-Side AES-256-GCM Multi-Key Envelope (v2 & v1)
   Manual password entry only (no URL hash unlock). Uses native Web Crypto API.
   ========================================================================== */
(function () {
  'use strict';

  const SESSION_KEY = 'xallace_cv_pw_v1';
  const PAYLOAD_URL = 'payload.enc.json';

  const gateEl = document.getElementById('cvGate');
  const mountEl = document.getElementById('cvWorkspaceMount');
  const tabsEl = document.getElementById('cvMainTabs');
  const subtitleEl = document.getElementById('cvHeaderSubtitle');
  const formEl = document.getElementById('cvGateForm');
  const inputEl = document.getElementById('cvPasswordInput');
  const toggleBtn = document.getElementById('cvToggleVis');
  const submitBtn = document.getElementById('cvUnlockBtn');
  const errorEl = document.getElementById('cvGateError');

  let cachedBundle = null;

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function loadBundle() {
    if (cachedBundle) return cachedBundle;
    const res = await fetch(PAYLOAD_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Unable to load encrypted CV bundle (${res.status}).`);
    cachedBundle = await res.json();
    return cachedBundle;
  }

  async function deriveAesKey(password, saltBytes, iterations) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function decryptBundle(bundle, password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto API is unavailable (requires HTTPS or localhost).');
    }

    // Single PBKDF2 derivation regardless of how many key slots exist
    const kek = await deriveAesKey(password, b64ToBytes(bundle.salt), bundle.iter);

    // v2 Multi-Key Envelope: unwrap 32-byte DEK from matching slot, then decrypt payload
    if (bundle.v === 2 && Array.isArray(bundle.slots)) {
      let rawDek = null;
      for (let i = 0; i < bundle.slots.length; i++) {
        const slot = bundle.slots[i];
        try {
          rawDek = await window.crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: b64ToBytes(slot.iv) },
            kek,
            b64ToBytes(slot.wk)
          );
          break;
        } catch (_) {
          // Authentication tag mismatch — try next slot
        }
      }
      if (!rawDek) {
        const err = new Error('Decrypt failed');
        err.name = 'OperationError';
        throw err;
      }
      const dekKey = await window.crypto.subtle.importKey(
        'raw',
        rawDek,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64ToBytes(bundle.iv) },
        dekKey,
        b64ToBytes(bundle.ct)
      );
      return JSON.parse(new TextDecoder().decode(plainBuf));
    }

    // v1 Single-Key fallback
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(bundle.iv) },
      kek,
      b64ToBytes(bundle.ct)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    inputEl.disabled = busy;
    submitBtn.textContent = busy ? 'Decrypting…' : 'Unlock CV';
  }

  function lockCV() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) { /* ignore */ }
    if (window.CVTimelineModel) window.CVTimelineModel.clearData();
    mountEl.innerHTML = '';
    window.location.reload();
  }

  async function attemptUnlock(password, fromSession) {
    clearError();
    if (!password) {
      showError('Please enter the password.');
      inputEl.focus();
      return false;
    }
    setBusy(true);
    try {
      const bundle = await loadBundle();
      const payload = await decryptBundle(bundle, password);
      window.CVTimelineModel.setData(payload.cvData);
      mountEl.innerHTML = payload.workspaceHtml;

      gateEl.classList.add('hidden');
      mountEl.classList.remove('hidden');
      if (tabsEl) tabsEl.classList.remove('hidden');
      if (subtitleEl && payload.cvData && payload.cvData.meta && payload.cvData.meta.role) {
        subtitleEl.textContent = payload.cvData.meta.role;
      }

      try { sessionStorage.setItem(SESSION_KEY, password); } catch (_) { /* ignore */ }
      if (typeof window.initCVApp === 'function') {
        window.initCVApp(lockCV);
      }
      return true;
    } catch (err) {
      if (fromSession) {
        try { sessionStorage.removeItem(SESSION_KEY); } catch (_) { /* ignore */ }
      } else {
        const isCryptoFail = err && (err.name === 'OperationError' || /decrypt/i.test(err.message));
        showError(isCryptoFail ? 'Incorrect password. Please try again.' : err.message);
        inputEl.select();
        inputEl.focus();
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  toggleBtn.addEventListener('click', () => {
    const isHidden = inputEl.type === 'password';
    inputEl.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
    toggleBtn.setAttribute('aria-pressed', String(isHidden));
    inputEl.focus();
  });

  formEl.addEventListener('submit', ev => {
    ev.preventDefault();
    attemptUnlock(inputEl.value, false);
  });

  inputEl.addEventListener('input', () => {
    if (!errorEl.classList.contains('hidden')) clearError();
  });

  // Restore within the same open tab session only (cleared on tab close or Lock)
  let savedPw = '';
  try { savedPw = sessionStorage.getItem(SESSION_KEY) || ''; } catch (_) { /* ignore */ }
  if (savedPw) {
    attemptUnlock(savedPw, true);
  } else {
    inputEl.focus();
  }
})();
