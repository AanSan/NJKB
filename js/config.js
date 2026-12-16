'use strict';

/**
 * Konfigurasi konstan aplikasi Pencari NJKB Samsat Bantul.
 */
const NjkbConfig = Object.freeze({
  DB_NAME: 'SamsatBantulNjkbSearchDB',
  DB_VERSION: 1,
  STORE_NAME: 'datasets',
  ACTIVE_KEY: 'activeDataset',
  OPSEN_RATE: 0.66,
  PAGE_SIZE: 100,
  VEHICLE_SHEETS: [
    'SEDAN', 'JEEP', 'MINIBUS', 'BUS', 'MIKROBUS',
    'PU', 'PU BOX', 'BLIND VAN', 'LT', 'TRUCK',
    'R2', 'R3', 'M.BRG R3', 'M.PN R3', 'S.PN R3'
  ],
  UB_COMPATIBLE_CATS: new Set(['PU', 'PU BOX', 'BLIND VAN', 'MIKROBUS', 'LT', 'TRUCK']),
  UB19_COLS: [
    'BUS',
    'STATIONWAGON / MINIBUS / MICROBUS',
    'DOUBLE CABIN',
    'BESTELWAGON / DELVAN / BOX',
    'TANGKI',
    'BAK TRUK TERBUKA / KAYU',
    'BAK TRONTON / TANDUM',
    'DUMP TRUCK',
    'MIXER',
    'DEREK',
    'CRANE',
    'LODGING TRUCK',
    'CAR CARRIER',
    'TRACTOR HEAD / TRAILER',
    'RIVER CONTAINER'
  ],
  TARIF_OPTIONS: [
    { id: 'pkb1', mode: 'PKB', label: 'PKB Putih/Hitam ke-1 (0,9%)', tarif: 0.009, insentif: 0, faktor: 1, roundMode: 'ceil' },
    { id: 'pkb2', mode: 'PKB', label: 'PKB Putih/Hitam ke-2 (1,4% | Insentif 13,94%)', tarif: 0.014, insentif: 0.1394, faktor: 1, roundMode: 'ceil' },
    { id: 'pkb3', mode: 'PKB', label: 'PKB Putih/Hitam ke-3 (1,9% | Insentif 20,73%)', tarif: 0.019, insentif: 0.2073, faktor: 1, roundMode: 'ceil' },
    { id: 'pkb4', mode: 'PKB', label: 'PKB Putih/Hitam ke-4 (2,4% | Insentif 24,69%)', tarif: 0.024, insentif: 0.2469, faktor: 1, roundMode: 'ceil' },
    { id: 'pkb5', mode: 'PKB', label: 'PKB Putih/Hitam ke-5 (2,9% | Insentif 27,29%)', tarif: 0.029, insentif: 0.2729, faktor: 1, roundMode: 'ceil' },
    { id: 'merah', mode: 'PKB', label: 'PKB Merah / Ambulance / Damkar / Sosial (0,5% | Insentif 39,75%)', tarif: 0.005, insentif: 0.3975, faktor: 1, roundMode: 'round' },
    { id: 'kuning_pnp_bdn', mode: 'PKB', label: 'PKB Plat Kuning Penumpang — Badan (0,5% × 40%)', tarif: 0.005, insentif: 0, faktor: 0.4, roundMode: 'ceil' },
    { id: 'kuning_pnp_org', mode: 'PKB', label: 'PKB Plat Kuning Penumpang — Perseorangan (0,5%)', tarif: 0.005, insentif: 0, faktor: 1.0, roundMode: 'round' },
    { id: 'kuning_brg_bdn', mode: 'PKB', label: 'PKB Plat Kuning Barang — Badan (0,5% × 60%)', tarif: 0.005, insentif: 0, faktor: 0.6, roundMode: 'round' },
    { id: 'kuning_brg_org', mode: 'PKB', label: 'PKB Plat Kuning Barang — Perseorangan (0,5%)', tarif: 0.005, insentif: 0, faktor: 1.0, roundMode: 'round' },
    { id: 'bn1_umum', mode: 'BN1', label: 'BBN-KB I Umum — Putih/Hitam (10% | Insentif 39,75%)', tarif: 0.10, insentif: 0.3975, faktor: 1.0, roundMode: 'ceil' },
    { id: 'bn1_kuning', mode: 'BN1', label: 'BBN-KB I Plat Kuning (10% | Insentif 39,75% × 60%)', tarif: 0.10, insentif: 0.3975, faktor: 0.6, roundMode: 'round' }
  ]
});
