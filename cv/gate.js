/* ==========================================================================
   CV 3D-Deck Password Gate · Client-Side AES-256-GCM + Gzip (v3)
   1. Verifies password against ~500B manifest.enc.json (~80 ms) before download.
   2. Streams only the selected language deck (deck-de.enc.bin or deck-en.enc.bin)
      with a byte-accurate progress bar.
   3. Decrypts + gunzips in memory and hands over the entire document to the
      100% untouched standalone 3D presentation (zero extra UI chrome).
   ========================================================================== */
(function () {
  'use strict';

  const MANIFEST_URL = 'manifest.enc.json';

  const formEl = document.getElementById('cvGateForm');
  const inputEl = document.getElementById('cvPasswordInput');
  const toggleBtn = document.getElementById('cvToggleVis');
  const submitBtn = document.getElementById('cvUnlockBtn');
  const errorEl = document.getElementById('cvGateError');
  const progWrap = document.getElementById('cvProgressWrap');
  const progFill = document.getElementById('cvProgressFill');
  const progText = document.getElementById('cvProgressText');
  const langBtns = Array.from(document.querySelectorAll('.lang-btn'));

  let selectedLang = /^de\b/i.test(navigator.language || '') ? 'de' : 'en';
  let cachedManifest = null;

  function setLanguage(lang) {
    selectedLang = lang === 'en' ? 'en' : 'de';
    langBtns.forEach(btn => {
      const active = btn.dataset.lang === selectedLang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  function setProgress(pct, text) {
    progWrap.classList.remove('hidden');
    progFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    progText.textContent = text;
  }

  function hideProgress() {
    progWrap.classList.add('hidden');
    progFill.style.width = '0%';
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    inputEl.disabled = busy;
    langBtns.forEach(b => { b.disabled = busy; });
    submitBtn.textContent = busy ? 'Unlocking…' : 'Unlock';
  }

  async function loadManifest() {
    if (cachedManifest) return cachedManifest;
    const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Unable to load manifest (${res.status}).`);
    cachedManifest = await res.json();
    return cachedManifest;
  }

  async function unwrapDek(manifest, password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto API is unavailable (requires HTTPS or localhost).');
    }
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const kek = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: b64ToBytes(manifest.salt),
        iterations: manifest.iter,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    let rawDek = null;
    for (let i = 0; i < manifest.slots.length; i++) {
      const slot = manifest.slots[i];
      try {
        rawDek = await window.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: b64ToBytes(slot.iv) },
          kek,
          b64ToBytes(slot.wk)
        );
        break;
      } catch (_) {
        // GCM tag mismatch — try next slot
      }
    }
    if (!rawDek) {
      const err = new Error('Decrypt failed');
      err.name = 'OperationError';
      throw err;
    }
    return window.crypto.subtle.importKey(
      'raw',
      rawDek,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function fetchBinaryWithProgress(url, totalBytes, label) {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`Failed to fetch encrypted deck (${res.status}).`);
    const expected = Number(res.headers.get('Content-Length')) || totalBytes || 0;

    if (!res.body || !res.body.getReader) {
      setProgress(65, `${label}…`);
      return new Uint8Array(await res.arrayBuffer());
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (expected > 0) {
        const pct = 15 + Math.round((received / expected) * 70);
        const curMB = (received / 1048576).toFixed(1);
        const totMB = (expected / 1048576).toFixed(1);
        setProgress(pct, `${label} · ${curMB} / ${totMB} MB`);
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }

  async function gunzipToString(gzBytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Your browser does not support DecompressionStream (requires Chrome/Edge/Firefox or Safari 16.4+).');
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([gzBytes]).stream().pipeThrough(ds);
    return new Response(stream).text();
  }

  async function unlockAndLaunch(password) {
    clearError();
    if (!password) {
      showError('Please enter the password.');
      inputEl.focus();
      return;
    }

    setBusy(true);
    try {
      setProgress(8, 'Verifying password…');
      const manifest = await loadManifest();
      const dekKey = await unwrapDek(manifest, password);

      const deckMeta = manifest.decks[selectedLang];
      if (!deckMeta) throw new Error(`Selected edition (${selectedLang.toUpperCase()}) is unavailable.`);

      const label = selectedLang === 'de' ? 'Loading 3D presentation (DE)' : 'Loading 3D presentation (EN)';
      const cipherBytes = await fetchBinaryWithProgress(deckMeta.file, deckMeta.bytes, label);

      setProgress(90, 'Decrypting & unpacking locally…');
      const gzBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64ToBytes(deckMeta.iv) },
        dekKey,
        cipherBytes
      );
      const html = await gunzipToString(gzBuf);

      setProgress(100, 'Starting presentation…');
      // Hand over the full document cleanly to the untouched standalone 3D presentation
      document.open();
      document.write(html);
      document.close();
    } catch (err) {
      hideProgress();
      setBusy(false);
      const isCryptoFail = err && (err.name === 'OperationError' || /decrypt/i.test(err.message));
      showError(isCryptoFail ? 'Incorrect password. Please try again.' : err.message);
      inputEl.select();
      inputEl.focus();
    }
  }

  langBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.lang);
      inputEl.focus();
    });
  });

  toggleBtn.addEventListener('click', () => {
    const isHidden = inputEl.type === 'password';
    inputEl.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
    toggleBtn.setAttribute('aria-pressed', String(isHidden));
    inputEl.focus();
  });

  formEl.addEventListener('submit', ev => {
    ev.preventDefault();
    unlockAndLaunch(inputEl.value);
  });

  inputEl.addEventListener('input', () => {
    if (!errorEl.classList.contains('hidden')) clearError();
  });

  setLanguage(selectedLang);
  inputEl.focus();
})();
