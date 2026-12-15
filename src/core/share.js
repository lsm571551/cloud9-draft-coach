/**
 * Series sharing: a compact, URL-safe code that carries a whole series
 * (teams, format, every game's draft, winners and notes) between coaches.
 *
 * Encoding is base64url over UTF-8 JSON. No compression: the payload for a full
 * Bo5 is a few kilobytes, short enough for a Discord message or a QR code, and
 * readable if someone needs to debug it.
 */

const toBase64Url = (text) => {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf-8').toString('base64url');
  }
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (code) => {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(code, 'base64url').toString('utf-8');
  }
  const padded = code.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '==='.slice((padded.length + 3) % 4));
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

export class ShareError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ShareError';
  }
}

/** @param {{toJSON: () => object}} series */
export function encodeSeries(series) {
  const payload = { v: 1, ...series.toJSON() };
  delete payload.createdAt;
  return toBase64Url(JSON.stringify(payload));
}

/** @param {string} code @param {{fromJSON: Function}} SeriesClass */
export function decodeSeries(code, SeriesClass, options = {}) {
  if (!code || typeof code !== 'string') throw new ShareError('Empty share code.');
  let json;
  try {
    json = JSON.parse(fromBase64Url(code.trim()));
  } catch {
    throw new ShareError('That share code is not valid (it is not base64 JSON).');
  }
  if (!json || json.v !== 1 || !Array.isArray(json.games)) {
    throw new ShareError('That share code is not a DraftCoach v1 series.');
  }
  return SeriesClass.fromJSON(json, options);
}

/** Human-readable summary used in the share dialog and the export file. */
export function seriesSummary(series) {
  const score = series.score();
  return `${series.blueName} ${score.blue} - ${score.red} ${series.redName} · ${series.format}${series.fearless ? ' · Fearless' : ''} · ${series.games.length} game${series.games.length > 1 ? 's' : ''}`;
}
