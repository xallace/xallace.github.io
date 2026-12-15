/**
 * Pure state, validation, and share-URL helpers for City QR.
 * Kept DOM-free so model checks run directly under Node (`tests/verify.mjs`).
 */

export const DEFAULT_URL = 'https://xallace.github.io/';
export const DEFAULT_STYLE = 'metropolis';
export const DEFAULT_PALETTE = 'midnight';

export const VALID_STYLES = Object.freeze([
  'metropolis',
  'cyberpunk',
  'artdeco',
  'voxel',
  'scifi'
]);

export const VALID_PALETTES = Object.freeze([
  'midnight',
  'sunset',
  'daylight',
  'matrix',
  'synthwave',
  'blueprint'
]);

export const PRESETS = Object.freeze([
  Object.freeze({ label: 'Portfolio', url: 'https://xallace.github.io/' }),
  Object.freeze({ label: 'GitHub', url: 'https://github.com/xallace' }),
  Object.freeze({ label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Skyscraper' })
]);

export function normalizeUrl(value) {
  if (typeof value !== 'string') return DEFAULT_URL;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_URL;
}

export function validateStyle(value) {
  return typeof value === 'string' && VALID_STYLES.includes(value)
    ? value
    : DEFAULT_STYLE;
}

export function validatePalette(value) {
  return typeof value === 'string' && VALID_PALETTES.includes(value)
    ? value
    : DEFAULT_PALETTE;
}

export function parseStateFromSearch(search = '') {
  const params = new URLSearchParams(typeof search === 'string' ? search : '');
  return {
    url: normalizeUrl(params.get('u')),
    style: validateStyle(params.get('style')),
    paletteId: validatePalette(params.get('palette'))
  };
}

export function buildShareUrl(baseHref, state = {}) {
  const parsed = new URL(baseHref);
  parsed.search = '';
  parsed.hash = '';
  parsed.searchParams.set('u', normalizeUrl(state.url));
  parsed.searchParams.set('style', validateStyle(state.style));
  parsed.searchParams.set('palette', validatePalette(state.paletteId ?? state.palette));
  return parsed.toString();
}

function canonicalCompareUrl(value) {
  return value.trim().replace(/\/+$/, '');
}

export function findMatchingPreset(rawUrl, presets = PRESETS) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const target = canonicalCompareUrl(trimmed);
  for (const preset of presets) {
    const presetUrl = typeof preset === 'string' ? preset : preset?.url;
    if (typeof presetUrl !== 'string') continue;
    if (trimmed === presetUrl || target === canonicalCompareUrl(presetUrl)) {
      return preset;
    }
  }
  return null;
}
