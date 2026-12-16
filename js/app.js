'use strict';

/**
 * Controller aplikasi mandiri Pencari NJKB Pergub DIY 2026.
 */
class NjkbAppController {
  constructor() {
    this.db = new NjkbDatabaseModel();
    this.state = {
      selectedIdx: -1,
      selectedVehicle: null,
      currentMatches: [],
      textTokens: [],
      queriedOldYear: null,
      visibleLimit: NjkbConfig.PAGE_SIZE,
      kbRowCursor: -1,
      ubEnabled: false,
      ubValue: 0,
      ubSummary: ''
    };
    this.searchTimer = null;
    this.deferredInstallPrompt = null;
    this.cacheDom();
    this.bindEvents();
    this.initPwa();
  }

  cacheDom() {
    this.el = {
      dbStatusDot: document.getElementById('dbStatusDot'),
      dbStatusText: document.getElementById('dbStatusText'),
      dbSourceLabel: document.getElementById('dbSourceLabel'),
      btnInstallApp: document.getElementById('btnInstallApp'),
      btnExportCsv: document.getElementById('btnExportCsv'),
      btnOpenDbModal: document.getElementById('btnOpenDbModal'),
      searchInput: document.getElementById('searchInput'),
      catFilter: document.getElementById('catFilter'),
      yearFilter: document.getElementById('yearFilter'),
      sortSelect: document.getElementById('sortSelect'),
      btnResetSearch: document.getElementById('btnResetSearch'),
      oldYearBanner: document.getElementById('oldYearBanner'),
      resultsCount: document.getElementById('resultsCount'),
      sortStatusText: document.getElementById('sortStatusText'),
      resultsTableWrap: document.getElementById('resultsTableWrap'),
      resultsBody: document.getElementById('resultsBody'),
      btnLoadMore: document.getElementById('btnLoadMore'),
      // Detail Card
      detailCard: document.getElementById('detailCard'),
      detailTitle: document.getElementById('detailTitle'),
      detailSubMeta: document.getElementById('detailSubMeta'),
      btnCopyNjkb: document.getElementById('btnCopyNjkb'),
      btnCopyKoding: document.getElementById('btnCopyKoding'),
      btnCopyDetailRow: document.getElementById('btnCopyDetailRow'),
      btnCloseDetail: document.getElementById('btnCloseDetail'),
      detTotalNjkb: document.getElementById('detTotalNjkb'),
      detDpPkb: document.getElementById('detDpPkb'),
      detPokokPkb: document.getElementById('detPokokPkb'),
      detOpsenPkb: document.getElementById('detOpsenPkb'),
      detTotalPkb: document.getElementById('detTotalPkb'),
      detailTarifSelect: document.getElementById('detailTarifSelect'),
      detailTarifResult: document.getElementById('detailTarifResult'),
      // UB
      ubToggle: document.getElementById('ubToggle'),
      ubControls: document.getElementById('ubControls'),
      ubCategoryWarn: document.getElementById('ubCategoryWarn'),
      ubSheetSelect: document.getElementById('ubSheetSelect'),
      ubBaseSelect: document.getElementById('ubBaseSelect'),
      ubYearRangeWrap: document.getElementById('ubYearRangeWrap'),
      ubYearRangeSelect: document.getElementById('ubYearRangeSelect'),
      ubTypeModernWrap: document.getElementById('ubTypeModernWrap'),
      ubTypeSelect: document.getElementById('ubTypeSelect'),
      ubLegacyTypeWrap: document.getElementById('ubLegacyTypeWrap'),
      ubLegacyTypeSelect: document.getElementById('ubLegacyTypeSelect'),
      // Modal
      btnCloseDbModal: document.getElementById('btnCloseDbModal'),
      dbModal: document.getElementById('dbModal'),
      modalDbInfo: document.getElementById('modalDbInfo'),
      btnPickDbFile: document.getElementById('btnPickDbFile'),
      dbFileInput: document.getElementById('dbFileInput'),
      importProgress: document.getElementById('importProgress'),
      btnExportJson: document.getElementById('btnExportJson'),
      btnResetDefaultDb: document.getElementById('btnResetDefaultDb'),
      iosInstallModal: document.getElementById('iosInstallModal'),
      btnCloseIosModal: document.getElementById('btnCloseIosModal'),
      toast: document.getElementById('toast')
    };
  }

  bindEvents() {
    const triggerDebounced = () => {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => {
        this.state.visibleLimit = NjkbConfig.PAGE_SIZE;
        this.state.kbRowCursor = -1;
        this.runSearch();
      }, 100);
    };

    this.el.searchInput.addEventListener('input', triggerDebounced);
    this.el.yearFilter.addEventListener('input', triggerDebounced);

    this.el.catFilter.addEventListener('change', () => {
      this.state.visibleLimit = NjkbConfig.PAGE_SIZE;
      this.state.kbRowCursor = -1;
      this.runSearch();
    });

    this.el.sortSelect.addEventListener('change', () => {
      this.state.visibleLimit = NjkbConfig.PAGE_SIZE;
      this.state.kbRowCursor = -1;
      this.runSearch();
    });

    // Klik header kolom untuk toggle sortir cepat
    const thead = document.querySelector('.njkb-table thead');
    if (thead) {
      thead.addEventListener('click', (evt) => {
        const th = evt.target.closest('th[data-sort-col]');
        if (!th) return;
        const col = th.dataset.sortCol;
        const cur = this.el.sortSelect.value;
        if (col === 'njkb') {
          this.el.sortSelect.value = cur === 'njkb_desc' ? 'njkb_asc' : 'njkb_desc';
        } else if (col === 'year') {
          this.el.sortSelect.value = cur === 'year_desc' ? 'year_asc' : 'year_desc';
        } else if (col === 'merek') {
          this.el.sortSelect.value = cur === 'merek_asc' ? 'default' : 'merek_asc';
        }
        this.state.visibleLimit = NjkbConfig.PAGE_SIZE;
        this.runSearch();
      });
    }

    // Navigasi panah & Enter dari kotak pencarian
    this.el.searchInput.addEventListener('keydown', (evt) => {
      const maxIdx = Math.min(this.state.currentMatches.length, this.state.visibleLimit) - 1;
      if (maxIdx < 0) return;
      if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        this.state.kbRowCursor = Math.min(maxIdx, this.state.kbRowCursor + 1);
        this.updateKbRowHighlight();
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        this.state.kbRowCursor = Math.max(0, this.state.kbRowCursor - 1);
        this.updateKbRowHighlight();
      } else if (evt.key === 'Enter' && this.state.kbRowCursor >= 0) {
        evt.preventDefault();
        const item = this.state.currentMatches[this.state.kbRowCursor];
        if (item) this.selectVehicleByIndex(item.idx);
      }
    });

    this.el.btnResetSearch.addEventListener('click', () => {
      this.el.searchInput.value = '';
      this.el.catFilter.value = 'ALL';
      this.el.yearFilter.value = '';
      this.el.sortSelect.value = 'default';
      this.state.visibleLimit = NjkbConfig.PAGE_SIZE;
      this.state.kbRowCursor = -1;
      this.runSearch();
    });

    this.el.resultsBody.addEventListener('click', (evt) => {
      const tr = evt.target.closest('tr[data-idx]');
      if (!tr) return;
      const idx = Number.parseInt(tr.dataset.idx, 10);
      this.selectVehicleByIndex(idx);
    });

    this.el.btnLoadMore.addEventListener('click', () => {
      this.state.visibleLimit += NjkbConfig.PAGE_SIZE;
      this.renderSearchTable();
    });

    // Detail actions
    this.el.btnCloseDetail.addEventListener('click', () => this.clearSelection());
    this.el.detailTarifSelect.addEventListener('change', () => this.renderDetailMetrics());
    this.el.btnCopyNjkb.addEventListener('click', () => {
      if (!this.state.selectedVehicle) return;
      const total = this.state.selectedVehicle.njkb + (this.state.ubEnabled ? this.state.ubValue : 0);
      this.copyText(String(total), `NJKB ${NjkbUtils.formatNum(total)} disalin.`);
    });
    this.el.btnCopyKoding.addEventListener('click', () => {
      if (!this.state.selectedVehicle) return;
      const kod = this.state.selectedVehicle.koding || '-';
      this.copyText(kod, `Koding ${kod} disalin.`);
    });
    this.el.btnCopyDetailRow.addEventListener('click', () => this.copyFullDetail());

    // UB
    this.el.ubToggle.addEventListener('change', () => {
      this.state.ubEnabled = this.el.ubToggle.checked;
      this.el.ubControls.classList.toggle('hidden', !this.state.ubEnabled);
      this.updateUbCategoryWarning();
      this.updateUbValue();
    });
    this.el.ubSheetSelect.addEventListener('change', () => this.populateUbBaseOptions());
    this.el.ubBaseSelect.addEventListener('change', () => this.populateUbDetailOptions());
    this.el.ubYearRangeSelect.addEventListener('change', () => this.populateUbLegacyTypeOptions());
    this.el.ubTypeSelect.addEventListener('change', () => this.updateUbValue());
    this.el.ubLegacyTypeSelect.addEventListener('change', () => this.updateUbValue());

    // Export & Modal
    this.el.btnExportCsv.addEventListener('click', () => this.exportResultsCsv());
    this.el.btnOpenDbModal.addEventListener('click', () => this.openDbModal());
    this.el.btnCloseDbModal.addEventListener('click', () => this.el.dbModal.classList.remove('open'));
    this.el.dbModal.addEventListener('click', (evt) => {
      if (evt.target === this.el.dbModal) this.el.dbModal.classList.remove('open');
    });
    this.el.btnPickDbFile.addEventListener('click', () => this.el.dbFileInput.click());
    this.el.dbFileInput.addEventListener('change', (evt) => this.handleDbFileUpload(evt));
    this.el.btnExportJson.addEventListener('click', () => this.exportCleanJson());
    this.el.btnResetDefaultDb.addEventListener('click', () => this.resetToDefaultDb());

    if (this.el.btnInstallApp) {
      this.el.btnInstallApp.addEventListener('click', () => this.handleInstallClick());
    }
    if (this.el.btnCloseIosModal && this.el.iosInstallModal) {
      this.el.btnCloseIosModal.addEventListener('click', () => this.el.iosInstallModal.classList.remove('open'));
      this.el.iosInstallModal.addEventListener('click', (evt) => {
        if (evt.target === this.el.iosInstallModal) this.el.iosInstallModal.classList.remove('open');
      });
    }

    document.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape') {
        if (this.el.dbModal.classList.contains('open')) {
          this.el.dbModal.classList.remove('open');
          return;
        }
        if (this.el.iosInstallModal && this.el.iosInstallModal.classList.contains('open')) {
          this.el.iosInstallModal.classList.remove('open');
          return;
        }
      }
      const isInput = ['INPUT', 'SELECT', 'TEXTAREA'].includes((evt.target && evt.target.tagName) || '');
      if (evt.key === '/' && !isInput) {
        evt.preventDefault();
        this.el.searchInput.focus();
        this.el.searchInput.select();
      } else if (evt.altKey && !evt.ctrlKey && evt.key.toLowerCase() === '1') {
        evt.preventDefault();
        this.el.searchInput.focus();
        this.el.searchInput.select();
      }
    });
  }

  initPwa() {
    const isStandalone = (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
      || Boolean(window.navigator && window.navigator.standalone);
    const ua = (window.navigator && window.navigator.userAgent) || '';
    const isIos = /iphone|ipad|ipod/i.test(ua)
      || (window.navigator && window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);

    if (!isStandalone && isIos && this.el.btnInstallApp) {
      this.el.btnInstallApp.textContent = 'Install di iOS';
      this.el.btnInstallApp.classList.remove('hidden');
    }

    window.addEventListener('beforeinstallprompt', (evt) => {
      evt.preventDefault();
      this.deferredInstallPrompt = evt;
      if (this.el.btnInstallApp && !isStandalone) {
        this.el.btnInstallApp.textContent = 'Install Aplikasi';
        this.el.btnInstallApp.classList.remove('hidden');
      }
    });

    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      if (this.el.btnInstallApp) this.el.btnInstallApp.classList.add('hidden');
      this.showToast('Aplikasi Cari NJKB berhasil diinstall!');
    });

    window.addEventListener('offline', () => {
      this.showToast('Koneksi offline — pencarian NJKB tetap aktif.');
    });

    const isHttp = window.location && (window.location.protocol === 'https:' || window.location.protocol === 'http:');
    if (isHttp && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Registrasi Service Worker gagal:', err);
        });
      });
    }
  }

  async handleInstallClick() {
    if (this.deferredInstallPrompt) {
      this.deferredInstallPrompt.prompt();
      try {
        const choice = await this.deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          this.el.btnInstallApp.classList.add('hidden');
        }
      } finally {
        this.deferredInstallPrompt = null;
      }
      return;
    }
    if (this.el.iosInstallModal) {
      this.el.iosInstallModal.classList.add('open');
    }
  }

  async start() {
    this.populateTarifOptions();
    try {
      await this.db.init();
      this.onDatabaseReady();
    } catch (err) {
      console.error(err);
      this.el.dbStatusDot.style.background = '#ef4444';
      this.el.dbStatusText.textContent = 'Gagal memuat DB';
      this.showToast(`Gagal memuat database: ${err.message}`);
    }
  }

  populateTarifOptions() {
    this.el.detailTarifSelect.innerHTML = '';
    NjkbConfig.TARIF_OPTIONS.forEach((optItem) => {
      const opt = document.createElement('option');
      opt.value = optItem.id;
      opt.textContent = optItem.label;
      this.el.detailTarifSelect.appendChild(opt);
    });
  }

  onDatabaseReady() {
    const meta = this.db.dataset.meta;
    this.el.dbStatusDot.classList.remove('loading');
    this.el.dbStatusText.textContent = `Pergub ${meta.pergubYear} • ${NjkbUtils.formatNum(meta.vehicleCount)} NJKB`;
    this.el.dbSourceLabel.textContent = `${meta.source}${this.db.isCustomDb ? ' (Kustom)' : ' (Bawaan Penuh)'}`;

    this.clearSelection();

    const cats = meta.categories || NjkbConfig.VEHICLE_SHEETS;
    const counts = meta.categoryCounts || {};
    this.el.catFilter.innerHTML = `<option value="ALL">Semua Kategori (${NjkbUtils.formatNum(meta.vehicleCount)})</option>`;
    cats.forEach((cat, idx) => {
      const cnt = counts[cat] !== undefined ? ` (${NjkbUtils.formatNum(counts[cat])})` : '';
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${cat}${cnt}`;
      this.el.catFilter.appendChild(opt);
    });

    this.populateUbSheets();
    this.runSearch();
  }

  runSearch() {
    const { matches, queriedOldYear, textTokens } = this.db.search(
      this.el.searchInput.value,
      this.el.catFilter.value,
      this.el.yearFilter.value,
      this.el.sortSelect.value
    );
    this.state.currentMatches = matches;
    this.state.queriedOldYear = queriedOldYear;
    this.state.textTokens = textTokens;

    if (queriedOldYear !== null) {
      this.el.oldYearBanner.innerHTML = `<strong>Pencarian Tahun Lama (${queriedOldYear}):</strong> Kendaraan tahun 1980 ke bawah di Pergub dikelompokkan pada baris acuan <strong>≤ 1980</strong> (kecuali beberapa model klasik). Baris <span class="tag tag-amber">Acuan ≤1980</span> ikut ditampilkan.`;
      this.el.oldYearBanner.classList.add('show');
    } else {
      this.el.oldYearBanner.classList.remove('show');
    }

    const sortLbl = this.el.sortSelect.options[this.el.sortSelect.selectedIndex]?.textContent || '';
    this.el.sortStatusText.textContent = this.el.sortSelect.value === 'default' ? '' : `• Urutan: ${sortLbl}`;

    this.renderSearchTable();
  }

  renderSearchTable() {
    const matches = this.state.currentMatches;
    const total = matches.length;
    const limit = Math.min(total, this.state.visibleLimit);
    const cats = this.db.dataset.meta.categories;
    const tokens = this.state.textTokens;

    this.el.resultsCount.textContent = `Ditemukan ${NjkbUtils.formatNum(total)} data (menampilkan ${NjkbUtils.formatNum(limit)})`;

    if (total === 0) {
      this.el.resultsBody.innerHTML = `
        <tr>
          <td colspan="9" class="empty-cell">
            Tidak ada data kendaraan yang cocok dengan kata kunci atau filter tersebut.
          </td>
        </tr>`;
      this.el.btnLoadMore.classList.add('hidden');
      return;
    }

    const htmlParts = [];
    for (let i = 0; i < limit; i += 1) {
      const item = matches[i];
      const v = item.row;
      const isSelected = item.idx === this.state.selectedIdx;
      const isKbFocus = i === this.state.kbRowCursor;
      const catName = cats[v[0]] || '-';
      const dpPkb = Math.round(v[5] * v[6]);
      const pokokPkb = NjkbUtils.roundUp100(dpPkb * 0.009);
      const opsenPkb = NjkbUtils.roundUp100(pokokPkb * NjkbConfig.OPSEN_RATE);
      const tahunText = String(v[4]).startsWith('≤') ? `≤ ${String(v[4]).slice(1)}` : String(v[4]);
      const fallbackBadge = item.isLegacyFallback ? '<div><span class="tag tag-amber">Acuan ≤1980</span></div>' : '';
      const zeroNjkbBadge = v[5] === 0 ? '<div><span class="tag tag-amber">NJKB 0</span></div>' : '';
      const rowClasses = [isSelected ? 'selected' : '', isKbFocus ? 'kb-focus' : ''].filter(Boolean).join(' ');

      htmlParts.push(`
        <tr data-idx="${item.idx}" class="${rowClasses}">
          <td class="cell-koding">
            <div>${NjkbUtils.highlightHtml(v[1] || '-', tokens)}</div>
            <div class="subtext"><span class="tag">${NjkbUtils.escapeHtml(catName)}</span></div>
          </td>
          <td class="cell-merek">${NjkbUtils.highlightHtml(v[2], tokens)}</td>
          <td class="cell-type">${NjkbUtils.highlightHtml(v[3], tokens)}</td>
          <td class="cell-thn">${NjkbUtils.escapeHtml(tahunText)}${fallbackBadge}</td>
          <td class="num"><strong>${NjkbUtils.formatNum(v[5])}</strong>${zeroNjkbBadge}</td>
          <td class="num">${v[6]}</td>
          <td class="num">${NjkbUtils.formatNum(dpPkb)}</td>
          <td class="num"><strong>${NjkbUtils.formatNum(pokokPkb)}</strong></td>
          <td class="num">${NjkbUtils.formatNum(opsenPkb)}</td>
        </tr>
      `);
    }

    this.el.resultsBody.innerHTML = htmlParts.join('');
    if (total > limit) {
      const nextBatch = Math.min(NjkbConfig.PAGE_SIZE, total - limit);
      this.el.btnLoadMore.textContent = `Tampilkan +${nextBatch} Baris Lagi (Ditampilkan ${NjkbUtils.formatNum(limit)} dari ${NjkbUtils.formatNum(total)})`;
      this.el.btnLoadMore.classList.remove('hidden');
    } else {
      this.el.btnLoadMore.classList.add('hidden');
    }
  }

  updateKbRowHighlight() {
    const rows = this.el.resultsBody.querySelectorAll('tr[data-idx]');
    rows.forEach((tr, i) => {
      tr.classList.toggle('kb-focus', i === this.state.kbRowCursor);
      if (i === this.state.kbRowCursor && typeof tr.scrollIntoView === 'function') {
        tr.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  selectVehicleByIndex(idx) {
    const v = this.db.dataset.vehicles[idx];
    if (!v) return;
    const catName = this.db.dataset.meta.categories[v[0]] || '';

    this.state.selectedIdx = idx;
    this.state.selectedVehicle = {
      catIdx: v[0],
      catName,
      koding: v[1],
      merek: v[2],
      tipe: v[3],
      tahun: v[4],
      njkb: v[5],
      bobot: v[6]
    };

    this.el.detailCard.classList.remove('hidden');
    this.syncUbSuggestionFromVehicle(this.state.selectedVehicle);
    this.updateUbCategoryWarning();
    this.renderSearchTable();
    this.renderDetailMetrics();
  }

  clearSelection() {
    this.state.selectedIdx = -1;
    this.state.selectedVehicle = null;
    this.el.detailCard.classList.add('hidden');
    this.renderSearchTable();
  }

  renderDetailMetrics() {
    const veh = this.state.selectedVehicle;
    if (!veh) return;
    const ubAdd = this.state.ubEnabled ? this.state.ubValue : 0;
    const totalNjkb = veh.njkb + ubAdd;
    const dpPkb = Math.round(totalNjkb * veh.bobot);
    const pokok1 = NjkbUtils.roundUp100(dpPkb * 0.009);
    const opsen1 = NjkbUtils.roundUp100(pokok1 * NjkbConfig.OPSEN_RATE);
    const total1 = pokok1 + opsen1;

    this.el.detailTitle.textContent = `[${veh.catName}] ${veh.merek} ${veh.tipe} (${veh.tahun})`;
    this.el.detailSubMeta.textContent = `Koding: ${veh.koding || '-'} • NJKB Dasar: ${NjkbUtils.formatRp(veh.njkb)} • Bobot: ${veh.bobot}${ubAdd > 0 ? ` • UB: +${NjkbUtils.formatRp(ubAdd)} (${this.state.ubSummary})` : ''}`;

    this.el.detTotalNjkb.textContent = NjkbUtils.formatRp(totalNjkb);
    this.el.detDpPkb.textContent = NjkbUtils.formatRp(dpPkb);
    this.el.detPokokPkb.textContent = NjkbUtils.formatRp(pokok1);
    this.el.detOpsenPkb.textContent = NjkbUtils.formatRp(opsen1);
    this.el.detTotalPkb.textContent = NjkbUtils.formatRp(total1);

    const opt = NjkbConfig.TARIF_OPTIONS.find((t) => t.id === this.el.detailTarifSelect.value) || NjkbConfig.TARIF_OPTIONS[0];
    const roundFn = (val, rm) => (rm === 'round' ? NjkbUtils.round100(val) : NjkbUtils.roundUp100(val));

    if (opt.mode === 'BN1') {
      const dpp = NjkbUtils.roundUp100(totalNjkb * (1 - opt.insentif));
      const bbn = roundFn(dpp * opt.tarif * opt.faktor, opt.roundMode);
      const ops = NjkbUtils.roundUp100(bbn * NjkbConfig.OPSEN_RATE);
      this.el.detailTarifResult.textContent = `Pokok BBN-KB I: ${NjkbUtils.formatRp(bbn)} + Opsen 66%: ${NjkbUtils.formatRp(ops)} = Total ${NjkbUtils.formatRp(bbn + ops)}`;
    } else {
      const dpp = opt.insentif > 0 ? NjkbUtils.round100(dpPkb * (1 - opt.insentif)) : dpPkb;
      const pkb = roundFn(dpp * opt.tarif * opt.faktor, opt.roundMode);
      const ops = roundFn(pkb * NjkbConfig.OPSEN_RATE, opt.roundMode);
      this.el.detailTarifResult.textContent = `Pokok: ${NjkbUtils.formatRp(pkb)} + Opsen 66%: ${NjkbUtils.formatRp(ops)} = Total 1 Thn ${NjkbUtils.formatRp(pkb + ops)}`;
    }
  }

  copyFullDetail() {
    const veh = this.state.selectedVehicle;
    if (!veh) return;
    const ubAdd = this.state.ubEnabled ? this.state.ubValue : 0;
    const totalNjkb = veh.njkb + ubAdd;
    const dpPkb = Math.round(totalNjkb * veh.bobot);
    const pokok1 = NjkbUtils.roundUp100(dpPkb * 0.009);
    const opsen1 = NjkbUtils.roundUp100(pokok1 * NjkbConfig.OPSEN_RATE);
    const lines = [
      `Kategori  : ${veh.catName}`,
      `Koding    : ${veh.koding || '-'}`,
      `Merek/Tipe: ${veh.merek} — ${veh.tipe}`,
      `Th Buat   : ${veh.tahun}`,
      `NJKB      : ${NjkbUtils.formatRp(totalNjkb)}${ubAdd > 0 ? ` (Dasar ${NjkbUtils.formatNum(veh.njkb)} + UB ${NjkbUtils.formatNum(ubAdd)})` : ''}`,
      `Bobot     : ${veh.bobot}`,
      `DP PKB    : ${NjkbUtils.formatRp(dpPkb)}`,
      `Pokok PKB : ${NjkbUtils.formatRp(pokok1)}`,
      `Opsen 66% : ${NjkbUtils.formatRp(opsen1)}`,
      `Total 1Th : ${NjkbUtils.formatRp(pokok1 + opsen1)}`
    ].join('\n');
    this.copyText(lines, 'Detail lengkap NJKB berhasil disalin.');
  }

  /* ===== UBAH BENTUK (LAMPIRAN II) ===== */
  updateUbCategoryWarning() {
    const veh = this.state.selectedVehicle;
    if (this.state.ubEnabled && veh && !NjkbConfig.UB_COMPATIBLE_CATS.has(veh.catName)) {
      this.el.ubCategoryWarn.innerHTML = `<strong>Perhatian:</strong> Kategori <strong>${NjkbUtils.escapeHtml(veh.catName)}</strong> umumnya tidak memakai tambahan karoseri Ubah Bentuk. Nilai bawaan tetap Rp 0.`;
      this.el.ubCategoryWarn.classList.add('show');
    } else {
      this.el.ubCategoryWarn.classList.remove('show');
    }
  }

  populateUbSheets() {
    const ub = this.db.dataset.ub || {};
    const keys = Object.keys(ub);
    this.el.ubSheetSelect.innerHTML = '';
    keys.forEach((k) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = ub[k].label || k;
      this.el.ubSheetSelect.appendChild(opt);
    });
    if (keys.length > 0) {
      this.el.ubSheetSelect.value = keys[keys.length - 1];
      this.populateUbBaseOptions();
    }
  }

  populateUbBaseOptions() {
    const sheetKey = this.el.ubSheetSelect.value;
    const sheet = (this.db.dataset.ub || {})[sheetKey];
    this.el.ubBaseSelect.innerHTML = '';
    if (!sheet) return;
    const baseList = sheet.type === 'legacy' ? Object.keys(sheet.baseTypes || {}) : (sheet.baseTypes || []);
    baseList.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b;
      this.el.ubBaseSelect.appendChild(opt);
    });
    this.populateUbDetailOptions();
  }

  populateUbDetailOptions() {
    const sheetKey = this.el.ubSheetSelect.value;
    const baseKey = this.el.ubBaseSelect.value;
    const sheet = (this.db.dataset.ub || {})[sheetKey];
    if (!sheet) return;

    if (sheet.type === 'legacy') {
      this.el.ubYearRangeWrap.classList.remove('hidden');
      this.el.ubTypeModernWrap.classList.add('hidden');
      this.el.ubLegacyTypeWrap.classList.remove('hidden');

      const rows = (sheet.baseTypes && sheet.baseTypes[baseKey]) || [];
      this.el.ubYearRangeSelect.innerHTML = '';
      rows.forEach((r, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = r.yearLabel;
        this.el.ubYearRangeSelect.appendChild(opt);
      });
      this.populateUbLegacyTypeOptions();
    } else {
      this.el.ubYearRangeWrap.classList.add('hidden');
      this.el.ubTypeModernWrap.classList.remove('hidden');
      this.el.ubLegacyTypeWrap.classList.add('hidden');

      this.el.ubTypeSelect.innerHTML = '';
      const noneOpt = document.createElement('option');
      noneOpt.value = '0';
      noneOpt.textContent = '-- Tanpa Ubah Bentuk (Rp 0) --';
      noneOpt.dataset.name = 'TANPA UB';
      this.el.ubTypeSelect.appendChild(noneOpt);

      const items = (sheet.items || []).filter((it) => it.values && it.values[baseKey] > 0);
      items.forEach((it) => {
        const opt = document.createElement('option');
        opt.value = String(it.values[baseKey]);
        opt.textContent = `${it.name} (+${NjkbUtils.formatRp(it.values[baseKey])})`;
        opt.dataset.name = it.name;
        this.el.ubTypeSelect.appendChild(opt);
      });
      this.el.ubTypeSelect.value = '0';
      this.updateUbValue();
    }
  }

  populateUbLegacyTypeOptions() {
    const sheetKey = this.el.ubSheetSelect.value;
    const baseKey = this.el.ubBaseSelect.value;
    const rangeIdx = Number.parseInt(this.el.ubYearRangeSelect.value, 10);
    const sheet = (this.db.dataset.ub || {})[sheetKey];
    const rows = (sheet && sheet.baseTypes && sheet.baseTypes[baseKey]) || [];
    const target = rows[rangeIdx];

    this.el.ubLegacyTypeSelect.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '0';
    noneOpt.textContent = '-- Tanpa Ubah Bentuk (Rp 0) --';
    noneOpt.dataset.name = 'TANPA UB';
    this.el.ubLegacyTypeSelect.appendChild(noneOpt);

    if (target && target.values) {
      Object.entries(target.values).forEach(([name, val]) => {
        const opt = document.createElement('option');
        opt.value = String(val);
        opt.textContent = `${name} (+${NjkbUtils.formatRp(val)})`;
        opt.dataset.name = name;
        this.el.ubLegacyTypeSelect.appendChild(opt);
      });
    }
    this.el.ubLegacyTypeSelect.value = '0';
    this.updateUbValue();
  }

  syncUbSuggestionFromVehicle(veh) {
    if (!veh || !this.db.dataset || !this.db.dataset.ub) return;
    const ub = this.db.dataset.ub;
    const yr = NjkbUtils.extractYearInt(veh.tahun) || 2026;

    let targetSheet = '';
    if (yr <= 2019 && ub.UB19) {
      targetSheet = 'UB19';
    } else {
      const yrKey = `UB${String(yr).slice(-2)}`;
      if (ub[yrKey]) {
        targetSheet = yrKey;
      } else {
        const modernKeys = Object.keys(ub).filter((k) => k !== 'UB19').sort();
        targetSheet = modernKeys[modernKeys.length - 1] || Object.keys(ub)[0];
      }
    }

    if (!targetSheet || !ub[targetSheet]) return;
    this.el.ubSheetSelect.value = targetSheet;
    this.populateUbBaseOptions();

    const sheet = ub[targetSheet];
    const cat = veh.catName;
    const baseOpts = Array.from(this.el.ubBaseSelect.options).map((o) => o.value);
    const matchBase = (matchers) => {
      for (let i = 0; i < matchers.length; i += 1) {
        const m = matchers[i];
        const hit = baseOpts.find((b) => (typeof m === 'function' ? m(b) : b === m));
        if (hit) return hit;
      }
      return null;
    };

    let chosenBase = null;
    if (cat === 'PU' || cat === 'PU BOX') {
      chosenBase = matchBase(['PICK UP', (b) => b.includes('PICK UP')]);
    } else if (cat === 'LT') {
      chosenBase = matchBase(['LIGHT TRUCK', (b) => b.startsWith('LIGHT TRUCK')]);
    } else if (cat === 'TRUCK') {
      chosenBase = matchBase(['TRUCK', (b) => b.startsWith('TRUCK (>'), (b) => b.startsWith('TRUCK')]);
    } else if (cat === 'BLIND VAN') {
      chosenBase = matchBase(['BLINDVAN', 'BLIND VAN', (b) => b.includes('BLIND')]);
    } else if (cat === 'MIKROBUS') {
      chosenBase = matchBase(['MICROBUS', 'MIKROBUS', (b) => b.includes('MICROBUS') || b.includes('MIKROBUS')]);
    }

    if (chosenBase) {
      this.el.ubBaseSelect.value = chosenBase;
      this.populateUbDetailOptions();
    }

    if (sheet.type === 'legacy') {
      const rows = (sheet.baseTypes && sheet.baseTypes[this.el.ubBaseSelect.value]) || [];
      let foundIdx = 0;
      for (let i = 0; i < rows.length; i += 1) {
        const lbl = rows[i].yearLabel;
        if (yr <= 1990 && lbl.includes('1990')) {
          foundIdx = i;
          break;
        }
        const nums = lbl.match(/\d{4}/g);
        if (nums && nums.length === 1 && Number.parseInt(nums[0], 10) === yr) {
          foundIdx = i;
          break;
        }
        if (nums && nums.length === 2) {
          const a = Number.parseInt(nums[0], 10);
          const b = Number.parseInt(nums[1], 10);
          if (yr >= a && yr <= b) {
            foundIdx = i;
            break;
          }
        }
      }
      this.el.ubYearRangeSelect.value = String(foundIdx);
      this.populateUbLegacyTypeOptions();
    }
  }

  updateUbValue() {
    if (!this.state.ubEnabled) {
      this.state.ubValue = 0;
      this.state.ubSummary = '';
      this.renderDetailMetrics();
      return;
    }
    const sheetKey = this.el.ubSheetSelect.value;
    const sheet = (this.db.dataset.ub || {})[sheetKey];
    if (!sheet) {
      this.state.ubValue = 0;
      this.renderDetailMetrics();
      return;
    }

    const sel = sheet.type === 'legacy' ? this.el.ubLegacyTypeSelect : this.el.ubTypeSelect;
    const val = Number.parseInt(sel.value, 10) || 0;
    const opt = sel.options[sel.selectedIndex];
    this.state.ubValue = val;
    this.state.ubSummary = val > 0 && opt ? `${sheetKey} • ${this.el.ubBaseSelect.value} → ${opt.dataset.name || ''}` : '';
    this.renderDetailMetrics();
  }

  /* ===== EKSPOR & DB MODAL ===== */
  exportResultsCsv() {
    const matches = this.state.currentMatches;
    if (!matches || matches.length === 0) {
      this.showToast('Tidak ada data hasil pencarian untuk diekspor.');
      return;
    }
    const maxExport = 10000;
    const slice = matches.slice(0, maxExport);
    const cats = this.db.dataset.meta.categories;
    const headers = ['KATEGORI', 'KODING', 'MEREK', 'TYPE', 'TH BUAT', 'NJKB', 'BOBOT', 'DP PKB', 'POKOK PKB', 'OPSEN PKB'];
    const lines = [headers.map(NjkbUtils.escapeCsv).join(',')];

    slice.forEach(({ row }) => {
      const cat = cats[row[0]] || '-';
      const dp = Math.round(row[5] * row[6]);
      const pkb = NjkbUtils.roundUp100(dp * 0.009);
      const ops = NjkbUtils.roundUp100(pkb * NjkbConfig.OPSEN_RATE);
      lines.push([cat, row[1], row[2], row[3], row[4], row[5], row[6], dp, pkb, ops].map(NjkbUtils.escapeCsv).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hasil_pencarian_njkb_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast(
      matches.length > maxExport
        ? `Diekspor ${NjkbUtils.formatNum(maxExport)} baris teratas (gunakan filter untuk mempersempit).`
        : `Ekspor CSV berhasil (${NjkbUtils.formatNum(slice.length)} baris).`
    );
  }

  openDbModal() {
    const meta = this.db.dataset.meta;
    const ubList = NjkbUtils.escapeHtml((meta.ubSheets || []).join(', ') || '-');
    this.el.modalDbInfo.innerHTML = `
      <strong>Database Aktif:</strong> ${NjkbUtils.escapeHtml(meta.source)}<br>
      <strong>Jumlah NJKB:</strong> ${NjkbUtils.formatNum(meta.vehicleCount)} baris kendaraan •
      <strong>Tabel UB:</strong> ${ubList} •
      <strong>Status:</strong> ${this.db.isCustomDb ? 'Tersimpan di IndexedDB (Kustom)' : 'Tertanam Penuh (Bawaan Pergub 2026)'}
    `;
    this.el.importProgress.textContent = '';
    this.el.dbModal.classList.add('open');
  }

  async handleDbFileUpload(evt) {
    const file = evt.target.files[0];
    if (!file) return;
    this.el.importProgress.textContent = `Memproses ${file.name}...`;
    try {
      let newDataset;
      if (file.name.toLowerCase().endsWith('.json')) {
        const text = await file.text();
        newDataset = JSON.parse(text);
        if (!Array.isArray(newDataset.vehicles)) {
          throw new Error('Format JSON tidak valid (tidak ditemukan array vehicles).');
        }
      } else {
        const buf = await file.arrayBuffer();
        newDataset = this.db.parsePergubExcel(buf, file.name);
      }
      await this.db.saveToIdb(newDataset);
      this.db.setDataset(newDataset, true);
      this.onDatabaseReady();
      this.openDbModal();
      this.el.importProgress.textContent = `Berhasil! ${NjkbUtils.formatNum(newDataset.vehicles.length)} data NJKB tersimpan.`;
      this.showToast(`Database diperbarui (${NjkbUtils.formatNum(newDataset.vehicles.length)} baris).`);
    } catch (err) {
      console.error(err);
      this.el.importProgress.textContent = `Gagal: ${err.message}`;
      this.showToast(`Impor gagal: ${err.message}`);
    } finally {
      this.el.dbFileInput.value = '';
    }
  }

  exportCleanJson() {
    if (!this.db.dataset) return;
    const jsonStr = JSON.stringify(this.db.dataset);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const yr = (this.db.dataset.meta && this.db.dataset.meta.pergubYear) || '2026';
    a.href = url;
    a.download = `pergub_${yr}_clean_njkb.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast('File JSON bersih berhasil diunduh.');
  }

  async resetToDefaultDb() {
    try {
      await this.db.clearIdb();
      const embedded = await this.db.loadEmbeddedDefault();
      this.db.setDataset(embedded, false);
      this.onDatabaseReady();
      this.openDbModal();
      this.showToast('Database dikembalikan ke bawaan Pergub DIY 2026 (66.720 baris).');
    } catch (err) {
      this.showToast(`Gagal reset database: ${err.message}`);
    }
  }

  async copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(successMsg);
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.showToast(successMsg);
    }
  }

  showToast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('show');
    }, 2600);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new NjkbAppController();
  app.start();
});
