'use strict';

/**
 * Utilitas pembulatan ratusan, pemformatan angka/CSV, highlight teks, dan dekompresi Gzip.
 */
const NjkbUtils = {
  roundUp100(val) {
    if (!Number.isFinite(val) || val <= 0) return 0;
    const clean = Math.round(val * 1e6) / 1e6;
    return Math.ceil(clean / 100) * 100;
  },

  round100(val) {
    if (!Number.isFinite(val) || val <= 0) return 0;
    const clean = Math.round(val * 1e6) / 1e6;
    return Math.round(clean / 100) * 100;
  },

  formatRp(num) {
    const n = Math.round(Number(num) || 0);
    return `Rp ${n.toLocaleString('id-ID')}`;
  },

  formatNum(num) {
    const n = Math.round(Number(num) || 0);
    return n.toLocaleString('id-ID');
  },

  parseFloatSafe(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    const parsed = Number.parseFloat(String(val).trim().replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  },

  parseIntSafe(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val) : null;
    const digits = String(val).replace(/[^\d]/g, '');
    return digits ? Number.parseInt(digits, 10) : null;
  },

  normalizeYearLabel(rawYear, hasLteFlag = false) {
    const yearInt = NjkbUtils.parseIntSafe(rawYear);
    if (!yearInt) return String(rawYear || '').trim();
    if (yearInt === 1980) return '≤1980';
    return hasLteFlag || String(rawYear).includes('≤') ? `≤${yearInt}` : String(yearInt);
  },

  extractYearInt(label) {
    const match = String(label || '').match(/\d{4}/);
    return match ? Number.parseInt(match[0], 10) : null;
  },

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  /**
   * Menyorot kata kunci pencarian secara aman setelah escape HTML.
   * @param {string} text
   * @param {string[]} tokens
   * @returns {string}
   */
  highlightHtml(text, tokens) {
    const raw = String(text || '');
    if (!tokens || tokens.length === 0) return NjkbUtils.escapeHtml(raw);
    const cleanTokens = tokens
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
      .sort((a, b) => b.length - a.length)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (cleanTokens.length === 0) return NjkbUtils.escapeHtml(raw);
    const re = new RegExp(`(${cleanTokens.join('|')})`, 'gi');
    return raw.split(re).map((part, idx) => (
      idx % 2 === 1
        ? `<mark class="hl">${NjkbUtils.escapeHtml(part)}</mark>`
        : NjkbUtils.escapeHtml(part)
    )).join('');
  },

  escapeCsv(val) {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  },

  async decodeEmbeddedGzipJson(b64) {
    const binaryStr = atob(b64.trim());
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser tidak mendukung DecompressionStream. Gunakan Chrome/Edge/Firefox versi terbaru.');
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }
};
