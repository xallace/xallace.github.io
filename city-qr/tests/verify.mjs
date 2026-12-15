#!/usr/bin/env node
/**
 * Model & static integrity checks for City QR.
 * Run: node city-qr/tests/verify.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_URL,
  DEFAULT_STYLE,
  DEFAULT_PALETTE,
  VALID_STYLES,
  VALID_PALETTES,
  PRESETS,
  normalizeUrl,
  validateStyle,
  validatePalette,
  parseStateFromSearch,
  buildShareUrl,
  findMatchingPreset
} from '../model.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '..');
const REPO_DIR = path.resolve(APP_DIR, '..');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

// 1. Constants & presets
check('exports expected defaults, styles, palettes, and 3 presets', () => {
  assert.equal(DEFAULT_URL, 'https://xallace.github.io/');
  assert.equal(DEFAULT_STYLE, 'metropolis');
  assert.equal(DEFAULT_PALETTE, 'midnight');
  assert.deepEqual([...VALID_STYLES], ['metropolis', 'cyberpunk', 'artdeco', 'voxel', 'scifi']);
  assert.deepEqual([...VALID_PALETTES], ['midnight', 'sunset', 'daylight', 'matrix', 'synthwave', 'blueprint']);
  assert.equal(PRESETS.length, 3);
  assert.deepEqual(PRESETS.map((p) => p.label), ['Portfolio', 'GitHub', 'Wikipedia']);
});

// 2. normalizeUrl
check('normalizeUrl trims valid values and falls back to DEFAULT_URL', () => {
  assert.equal(normalizeUrl('  https://example.org/test  '), 'https://example.org/test');
  assert.equal(normalizeUrl(''), DEFAULT_URL);
  assert.equal(normalizeUrl('   \t\n  '), DEFAULT_URL);
  assert.equal(normalizeUrl(null), DEFAULT_URL);
  assert.equal(normalizeUrl(undefined), DEFAULT_URL);
  assert.equal(normalizeUrl(42), DEFAULT_URL);
});

// 3. validateStyle & validatePalette
check('validateStyle accepts all 5 valid styles and rejects invalid inputs', () => {
  for (const s of VALID_STYLES) {
    assert.equal(validateStyle(s), s);
  }
  assert.equal(validateStyle('brutalist'), DEFAULT_STYLE);
  assert.equal(validateStyle(''), DEFAULT_STYLE);
  assert.equal(validateStyle(null), DEFAULT_STYLE);
});

check('validatePalette accepts all 6 valid palettes and rejects invalid inputs', () => {
  for (const p of VALID_PALETTES) {
    assert.equal(validatePalette(p), p);
  }
  assert.equal(validatePalette('neon'), DEFAULT_PALETTE);
  assert.equal(validatePalette(''), DEFAULT_PALETTE);
  assert.equal(validatePalette(undefined), DEFAULT_PALETTE);
});

// 4. parseStateFromSearch
check('parseStateFromSearch parses valid query params and sanitizes invalid ones', () => {
  assert.deepEqual(
    parseStateFromSearch('?u=https%3A%2F%2Fgithub.com%2Fxallace&style=cyberpunk&palette=synthwave'),
    { url: 'https://github.com/xallace', style: 'cyberpunk', paletteId: 'synthwave' }
  );
  assert.deepEqual(
    parseStateFromSearch('u=https%3A%2F%2Fexample.com%2F%3Fa%3D1%26b%3D2&style=scifi&palette=blueprint'),
    { url: 'https://example.com/?a=1&b=2', style: 'scifi', paletteId: 'blueprint' }
  );
  assert.deepEqual(
    parseStateFromSearch('?u=&style=unknown&palette=invalid'),
    { url: DEFAULT_URL, style: DEFAULT_STYLE, paletteId: DEFAULT_PALETTE }
  );
  assert.deepEqual(
    parseStateFromSearch(''),
    { url: DEFAULT_URL, style: DEFAULT_STYLE, paletteId: DEFAULT_PALETTE }
  );
});

// 5. buildShareUrl & full roundtrip
check('buildShareUrl serializes full query from bare URL and strips hash/stale params', () => {
  const out = buildShareUrl('https://xallace.github.io/city-qr/?old=1#frag', {
    url: 'https://en.wikipedia.org/wiki/Skyscraper',
    style: 'artdeco',
    paletteId: 'sunset'
  });
  const parsed = new URL(out);
  assert.equal(parsed.origin + parsed.pathname, 'https://xallace.github.io/city-qr/');
  assert.equal(parsed.hash, '');
  assert.equal(parsed.searchParams.get('old'), null);
  assert.equal(parsed.searchParams.get('u'), 'https://en.wikipedia.org/wiki/Skyscraper');
  assert.equal(parsed.searchParams.get('style'), 'artdeco');
  assert.equal(parsed.searchParams.get('palette'), 'sunset');
});

check('buildShareUrl falls back cleanly on empty URL and invalid style/palette', () => {
  const out = buildShareUrl('http://127.0.0.1:8080/city-qr/', {
    url: '   ',
    style: 'nope',
    paletteId: 'nope'
  });
  const roundtrip = parseStateFromSearch(new URL(out).search);
  assert.deepEqual(roundtrip, {
    url: DEFAULT_URL,
    style: DEFAULT_STYLE,
    paletteId: DEFAULT_PALETTE
  });
});

check('buildShareUrl <-> parseStateFromSearch roundtrip preserves special query characters', () => {
  const original = {
    url: 'https://example.com/search?q=city+qr&lang=en#top',
    style: 'voxel',
    paletteId: 'matrix'
  };
  const built = buildShareUrl('https://xallace.github.io/city-qr/', original);
  const restored = parseStateFromSearch(new URL(built).search);
  assert.deepEqual(restored, original);
});

// 6. findMatchingPreset
check('findMatchingPreset matches exact and trailing-slash variants and rejects non-presets', () => {
  assert.equal(findMatchingPreset('https://xallace.github.io/')?.label, 'Portfolio');
  assert.equal(findMatchingPreset('https://xallace.github.io')?.label, 'Portfolio');
  assert.equal(findMatchingPreset('https://github.com/xallace')?.label, 'GitHub');
  assert.equal(findMatchingPreset('https://github.com/xallace/')?.label, 'GitHub');
  assert.equal(findMatchingPreset('https://en.wikipedia.org/wiki/Skyscraper')?.label, 'Wikipedia');
  assert.equal(findMatchingPreset('https://www.typingmind.com/'), null);
  assert.equal(findMatchingPreset('https://example.com/'), null);
  assert.equal(findMatchingPreset(''), null);
  assert.equal(findMatchingPreset('   '), null);
});

// 7. Static HTML, README, JS & redirect checks
check('TypingMind is completely removed from index.html and README.md', () => {
  const html = readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  const readme = readFileSync(path.join(APP_DIR, 'README.md'), 'utf8');
  assert.equal(/typingmind/i.test(html), false, 'index.html still mentions TypingMind');
  assert.equal(/typingmind/i.test(readme), false, 'README.md still mentions TypingMind');
});

check('index.html uses Precision Lab v1.1 opt-in, clean text, and accessible toast', () => {
  const html = readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  assert.match(html, /<html[^>]+data-design="precision-lab"/);
  assert.equal(/data-accent=/i.test(html), false, 'Precision Lab page must not set data-accent');
  assert.equal(/\/design\/xallace-ui\.css/i.test(html), false, 'Precision Lab page must not load xallace-ui.css');
  assert.match(html, /<meta[^>]+name="theme-color"[^>]+content="#090d16"/);
  assert.match(html, /<div id="toast-notice"[^>]*role="status"[^>]*aria-live="polite"[^>]*><\/div>/);
  assert.match(html, /id="share-fallback"/);
  assert.equal(/Three\.js 3D|Live Sync/.test(html), false, 'index.html still has clutter badges');
  assert.equal(/[🏙️🌆🏛️📐🛸📱✅📸]/u.test(html), false, 'index.html still contains UI emojis');
});

check('style.css defines all 16 Precision Lab v1.1 tokens and Iosevka Charon Mono readout', () => {
  const css = readFileSync(path.join(APP_DIR, 'style.css'), 'utf8');
  const tokens = [
    ['--bg-app', '#090d16'],
    ['--bg-panel', '#101927'],
    ['--bg-card', '#111d2b'],
    ['--bg-alt', '#0e1722'],
    ['--border', '#2b394a'],
    ['--border-subtle', '#223043'],
    ['--ink', '#edf4ff'],
    ['--text', '#e7eef9'],
    ['--muted', '#a4b5cc'],
    ['--dim', '#8da2bc'],
    ['--light', '#8496b1'],
    ['--primary', '#61c5ff'],
    ['--accent', '#ff846a'],
    ['--accent-2', '#f4ac63'],
    ['--ok', '#7fe7b6'],
    ['--bad', '#ff7b82']
  ];
  for (const [name, hex] of tokens) {
    assert.match(css, new RegExp(`${name}\\s*:\\s*${hex}\\b`, 'i'), `Missing Precision Lab token ${name}: ${hex}`);
  }
  assert.match(css, /--xt-mono|Iosevka Charon Mono/i);
});

check('app.js uses synchronous copy fallback without window.prompt and city-qr.html drops Metro QR', () => {
  const appJs = readFileSync(path.join(APP_DIR, 'app.js'), 'utf8');
  const redirectHtml = readFileSync(path.join(REPO_DIR, 'city-qr.html'), 'utf8');
  assert.equal(/\bprompt\s*\(/.test(appJs), false, 'app.js must not call prompt()');
  assert.match(appJs, /function syncExecCopy\(/, 'app.js must provide synchronous execCommand fallback');
  assert.match(appJs, /e\.clipboardData\.setData\('text\/plain'/, 'syncExecCopy must populate clipboardData on copy event');
  assert.equal(/selectNodeContents/.test(appJs), false, 'syncExecCopy must not wipe textarea selection with selectNodeContents');
  assert.equal(/Metro QR/i.test(redirectHtml), false, 'city-qr.html still mentions Metro QR');
});

console.log(`city-qr verify: ${passed} checks passed`);
