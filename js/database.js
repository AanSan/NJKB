'use strict';

/**
 * Model database NJKB & Ubah Bentuk (Embedded Gzip + IndexedDB + Pencarian/Sortir + Excel/JSON Parser).
 */
class NjkbDatabaseModel {
  constructor() {
    this.dataset = null;
    this.searchIndex = [];
    this.isCustomDb = false;
  }

  openIdb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(NjkbConfig.DB_NAME, NjkbConfig.DB_VERSION);
      req.onupgradeneeded = (evt) => {
        const db = evt.target.result;
        if (!db.objectStoreNames.contains(NjkbConfig.STORE_NAME)) {
          db.createObjectStore(NjkbConfig.STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async loadFromIdb() {
    try {
      const db = await this.openIdb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(NjkbConfig.STORE_NAME, 'readonly');
        const req = tx.objectStore(NjkbConfig.STORE_NAME).get(NjkbConfig.ACTIVE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('IndexedDB tidak tersedia:', err);
      return null;
    }
  }

  async saveToIdb(data) {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(NjkbConfig.STORE_NAME, 'readwrite');
      tx.objectStore(NjkbConfig.STORE_NAME).put(data, NjkbConfig.ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearIdb() {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(NjkbConfig.STORE_NAME, 'readwrite');
      tx.objectStore(NjkbConfig.STORE_NAME).delete(NjkbConfig.ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadEmbeddedDefault() {
    if (typeof window !== 'undefined' && window.EMBEDDED_PERGUB_GZIP_B64) {
      return NjkbUtils.decodeEmbeddedGzipJson(window.EMBEDDED_PERGUB_GZIP_B64);
    }
    throw new Error('Data bawaan Pergub 2026 tidak ditemukan (pastikan file data/pergub-2026-data.js tersedia).');
  }

  async init() {
    const saved = await this.loadFromIdb();
    if (saved && Array.isArray(saved.vehicles) && saved.vehicles.length > 0) {
      this.setDataset(saved, true);
    } else {
      const embedded = await this.loadEmbeddedDefault();
      this.setDataset(embedded, false);
    }
  }

  setDataset(data, isCustom) {
    const cats = (data.meta && data.meta.categories) || NjkbConfig.VEHICLE_SHEETS;
    const normalizedVehicles = data.vehicles.map((v) => {
      const yr = NjkbUtils.normalizeYearLabel(v[4], String(v[4]).includes('≤'));
      return [v[0], v[1] || '', v[2] || '', v[3] || '', yr, Number(v[5]) || 0, Number(v[6]) || 1];
    });

    this.dataset = {
      meta: {
        ...data.meta,
        categories: cats,
        vehicleCount: normalizedVehicles.length
      },
      vehicles: normalizedVehicles,
      ub: data.ub || {}
    };
    this.isCustomDb = isCustom;

    this.searchIndex = normalizedVehicles.map((v) => {
      const catName = cats[v[0]] || '';
      return `${catName} ${v[1]} ${v[2]} ${v[3]} ${v[4]}`.toUpperCase();
    });
  }

  /**
   * Mencari kendaraan dengan dukungan multi-token, rentang tahun (2018-2022), <=1980 fallback, dan pengurutan.
   */
  search(rawQuery, catFilter, yearFilter, sortMode = 'default') {
    if (!this.dataset) return { matches: [], queriedOldYear: null, textTokens: [] };

    const vehicles = this.dataset.vehicles;
    const idxArr = this.searchIndex;
    const catIdxFilter = catFilter === 'ALL' ? -1 : Number.parseInt(catFilter, 10);

    const cleanQuery = (rawQuery || '').trim().toUpperCase();
    const cleanYearInput = (yearFilter || '').trim().toUpperCase().replace(/^<=\s*/, '≤');
    const rawTokens = cleanQuery ? cleanQuery.split(/\s+/).filter(Boolean) : [];

    // Deteksi apakah ada rentang tahun "2018-2022" pada yearFilter
    let yearRangeMin = null;
    let yearRangeMax = null;
    const rangeMatch = cleanYearInput.match(/^(\d{4})\s*-\s*(\d{4})$/);
    if (rangeMatch) {
      const a = Number.parseInt(rangeMatch[1], 10);
      const b = Number.parseInt(rangeMatch[2], 10);
      yearRangeMin = Math.min(a, b);
      yearRangeMax = Math.max(a, b);
    }

    const hasModernYearInQuery = rawTokens.some((tok) => /^\d{4}$/.test(tok) && Number.parseInt(tok, 10) > 1980)
      || (/^\d{4}$/.test(cleanYearInput) && Number.parseInt(cleanYearInput, 10) > 1980)
      || (yearRangeMin !== null);

    let queriedOldYear = null;
    let queriedOldYearToken = null;
    const textTokens = [];

    rawTokens.forEach((tok) => {
      if (/^\d{4}$/.test(tok) && !hasModernYearInQuery && queriedOldYear === null) {
        const yrNum = Number.parseInt(tok, 10);
        if (yrNum >= 1900 && yrNum <= 1980) {
          queriedOldYear = yrNum;
          queriedOldYearToken = tok;
          return;
        }
      }
      textTokens.push(tok);
    });

    let exactYearFilter = '';
    if (cleanYearInput && yearRangeMin === null) {
      if (/^\d{4}$/.test(cleanYearInput)) {
        const yrNum = Number.parseInt(cleanYearInput, 10);
        if (yrNum >= 1900 && yrNum <= 1980) {
          queriedOldYear = yrNum;
          queriedOldYearToken = null;
        } else {
          exactYearFilter = cleanYearInput;
        }
      } else {
        exactYearFilter = cleanYearInput;
      }
    }

    const exactMatches = [];
    const fallbackMatches = [];

    for (let i = 0; i < vehicles.length; i += 1) {
      const v = vehicles[i];
      if (catIdxFilter !== -1 && v[0] !== catIdxFilter) continue;

      const hay = idxArr[i];
      let allTextMatch = true;
      for (let t = 0; t < textTokens.length; t += 1) {
        if (!hay.includes(textTokens[t])) {
          allTextMatch = false;
          break;
        }
      }
      if (!allTextMatch) continue;

      const rowYearStr = String(v[4]).toUpperCase();
      if (yearRangeMin !== null) {
        const rowYrInt = NjkbUtils.extractYearInt(rowYearStr);
        const matchesRange = rowYrInt !== null && rowYrInt >= yearRangeMin && rowYrInt <= yearRangeMax;
        const legacyRangeHit = rowYearStr === '≤1980' && yearRangeMin <= 1980;
        if (!matchesRange && !legacyRangeHit) continue;
        exactMatches.push({ idx: i, row: v, isLegacyFallback: legacyRangeHit && yearRangeMin < 1980 });
        continue;
      }

      if (exactYearFilter && !rowYearStr.includes(exactYearFilter)) continue;

      if (queriedOldYear !== null) {
        if (rowYearStr === String(queriedOldYear)) {
          exactMatches.push({ idx: i, row: v, isLegacyFallback: false });
        } else if (rowYearStr === '≤1980') {
          fallbackMatches.push({ idx: i, row: v, isLegacyFallback: true });
        } else if (queriedOldYearToken && `${v[1]} ${v[2]} ${v[3]}`.toUpperCase().includes(queriedOldYearToken)) {
          exactMatches.push({ idx: i, row: v, isLegacyFallback: false });
        }
      } else {
        exactMatches.push({ idx: i, row: v, isLegacyFallback: false });
      }
    }

    let matches = queriedOldYear !== null ? exactMatches.concat(fallbackMatches) : exactMatches;

    if (sortMode && sortMode !== 'default') {
      matches = matches.slice().sort((a, b) => {
        const ra = a.row;
        const rb = b.row;
        if (sortMode === 'njkb_asc') return ra[5] - rb[5];
        if (sortMode === 'njkb_desc') return rb[5] - ra[5];
        if (sortMode === 'year_desc') {
          return (NjkbUtils.extractYearInt(rb[4]) || 0) - (NjkbUtils.extractYearInt(ra[4]) || 0);
        }
        if (sortMode === 'year_asc') {
          return (NjkbUtils.extractYearInt(ra[4]) || 0) - (NjkbUtils.extractYearInt(rb[4]) || 0);
        }
        if (sortMode === 'merek_asc') {
          const cmp = String(ra[2]).localeCompare(String(rb[2]), 'id');
          return cmp !== 0 ? cmp : String(ra[3]).localeCompare(String(rb[3]), 'id');
        }
        return a.idx - b.idx;
      });
    }

    return { matches, queriedOldYear, textTokens };
  }

  parsePergubExcel(buffer, filename) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Library SheetJS (XLSX) belum termuat. Pastikan koneksi internet aktif saat impor Excel, atau gunakan file .json hasil ekspor.');
    }

    const wb = XLSX.read(buffer, { type: 'array' });
    const vehicles = [];
    const catCounts = {};
    const sheetMap = {};
    wb.SheetNames.forEach((sn) => {
      sheetMap[sn.trim().toUpperCase()] = sn;
    });

    NjkbConfig.VEHICLE_SHEETS.forEach((catName, catIdx) => {
      const actualName = sheetMap[catName];
      if (!actualName) {
        catCounts[catName] = 0;
        return;
      }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[actualName], { header: 1, defval: null });
      let foundHdr = false;
      let count = 0;

      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || [];
        if (!foundHdr) {
          const up = row.map((c) => (c !== null && c !== undefined ? String(c).trim().toUpperCase() : ''));
          if (up.includes('KODING') && up.includes('MEREK')) foundHdr = true;
          continue;
        }
        const merek = row[1];
        const tipe = row[2];
        if ((merek === null || merek === undefined) && (tipe === null || tipe === undefined)) continue;
        const mStr = merek !== null && merek !== undefined ? String(merek).trim() : '';
        const tStr = tipe !== null && tipe !== undefined ? String(tipe).trim() : '';
        if ((mStr === '2' && tStr === '3') || mStr.toUpperCase() === 'MEREK' || (!mStr && !tStr)) continue;

        const koding = row[0] !== null && row[0] !== undefined ? String(row[0]).trim() : '';
        const lteFlag = row[3] !== null && row[3] !== undefined && String(row[3]).includes('≤');
        const thInt = NjkbUtils.parseIntSafe(row[4]);
        const njkb = NjkbUtils.parseIntSafe(row[6]);
        const bobot = NjkbUtils.parseFloatSafe(row[7]);

        if (thInt === null || njkb === null || bobot === null) continue;
        const thLabel = NjkbUtils.normalizeYearLabel(thInt, lteFlag);
        const bobotClean = Math.round(bobot * 10000) / 10000;
        vehicles.push([catIdx, koding, mStr, tStr, thLabel, njkb, bobotClean]);
        count += 1;
      }
      catCounts[catName] = count;
    });

    const ubData = {};
    if (sheetMap.UB19) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetMap.UB19], { header: 1, defval: null });
      const baseTypes19 = {};
      let currentBase = null;
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || [];
        const c0 = row[0];
        const c1 = row[1] !== null && row[1] !== undefined ? String(row[1]).trim() : '';
        const c1Up = c1.replace(/\s+/g, ' ').toUpperCase();
        if ([1, 2, 3, '1', '2', '3'].includes(c0) && (c1Up.includes('PICK') || c1Up.includes('TRUCK'))) {
          currentBase = c1Up;
          baseTypes19[currentBase] = [];
          continue;
        }
        if (currentBase && c1Up) {
          if (c1Up.includes('KETERANGAN') || c1Up.startsWith('*')) {
            currentBase = null;
            continue;
          }
          const vals = {};
          NjkbConfig.UB19_COLS.forEach((colLabel, idx) => {
            const num = NjkbUtils.parseIntSafe(row[idx + 2]);
            if (num && num > 0) vals[colLabel] = num;
          });
          if (Object.keys(vals).length > 0) {
            baseTypes19[currentBase].push({ yearLabel: c1.replace(/\s+/g, ' '), values: vals });
          }
        }
      }
      if (Object.keys(baseTypes19).length > 0) {
        ubData.UB19 = { type: 'legacy', label: 'Tahun ≤ 2019 (UB19)', baseTypes: baseTypes19 };
      }
    }

    wb.SheetNames.forEach((sn) => {
      const match = sn.trim().toUpperCase().match(/^UB(\d{2})$/);
      if (!match || sn.trim().toUpperCase() === 'UB19') return;
      const yr = 2000 + Number.parseInt(match[1], 10);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: null });
      const baseHeaders = [];
      const items = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || [];
        const rStrs = row.map((c) => (c !== null && c !== undefined ? String(c).trim().toUpperCase() : ''));
        if (baseHeaders.length === 0) {
          if (rStrs.includes('PICK UP') && (rStrs.includes('LIGHT TRUCK') || rStrs.includes('TRUCK'))) {
            for (let c = 2; c < rStrs.length; c += 1) {
              if (rStrs[c]) {
                baseHeaders.push([c, rStrs[c] === 'MIKROBUS' ? 'MICROBUS' : rStrs[c]]);
              }
            }
          }
          continue;
        }
        const noInt = NjkbUtils.parseIntSafe(row[0]);
        const ubName = row[1] !== null && row[1] !== undefined ? String(row[1]).trim().toUpperCase() : '';
        if (noInt === null || !ubName) continue;
        const vals = {};
        baseHeaders.forEach(([cIdx, hdr]) => {
          const num = NjkbUtils.parseIntSafe(row[cIdx]);
          if (num && num > 0) vals[hdr] = num;
        });
        if (Object.keys(vals).length > 0) {
          items.push({ name: ubName, values: vals });
        }
      }
      if (items.length > 0) {
        ubData[sn.trim().toUpperCase()] = {
          type: 'modern',
          year: yr,
          label: `Tahun ${yr} (${sn.trim().toUpperCase()})`,
          baseTypes: baseHeaders.map(([, h]) => h),
          items
        };
      }
    });

    if (vehicles.length === 0) {
      throw new Error('Tidak ditemukan data NJKB valid di file Excel. Pastikan format sheet mengikuti Lampiran Pergub DIY.');
    }

    const yrMatch = filename.match(/20\d{2}/);
    return {
      meta: {
        source: filename,
        pergubYear: yrMatch ? Number.parseInt(yrMatch[0], 10) : new Date().getFullYear(),
        generatedAt: new Date().toLocaleString('id-ID'),
        vehicleCount: vehicles.length,
        categories: NjkbConfig.VEHICLE_SHEETS,
        categoryCounts: catCounts,
        ubSheets: Object.keys(ubData)
      },
      vehicles,
      ub: ubData
    };
  }
}
