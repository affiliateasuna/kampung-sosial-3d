// Katalog item Kampung Sosial 3D (21 Des 2026).
// Data-driven: satu definisi per item. Tekstur/ikon dibuat prosedural
// dari pola + palet warna di main.js dan di-cache saat pertama dipakai,
// jadi 505 item tidak berarti 505 gambar besar dimuat di awal.
// Semua nama/tekstur buatan sendiri, bukan aset Minecraft.

export const KATEGORI = [
  { id: 'tas', nama: 'Tas' },
  { id: 'bangunan', nama: 'Blok Bangunan' },
  { id: 'alam', nama: 'Blok Alam' },
  { id: 'warna', nama: 'Blok Warna' },
  { id: 'kaca-lampu', nama: 'Kaca & Lampu' },
  { id: 'alat', nama: 'Alat & Lainnya' }
];

// Bentuk fisik blok: keluarga yang di Minecraft memang bukan kubus
// dibuat sesuai bentuknya (pagar seperti pagar, panel kaca lembaran
// tipis, karpet tipis di lantai, dst). Sisanya kubus penuh.
const BENTUK_DARI_POLA = {
  pagar: 'pagar', pintu: 'pintu', 'panel-kaca': 'panel',
  karpet: 'karpet', kasur: 'kasur', spanduk: 'spanduk',
  lentera: 'lentera'
};
// Kotak tabrakan per bentuk, relatif pusat sel blok (sel 1x1x1,
// dasar sel di y=-0.5): hx/hz setengah lebar, y0 dasar, y1 puncak.
// orientasi 0 = lembaran membentang sumbu x (tipis di z),
// orientasi 1 = membentang sumbu z (tipis di x).
export const BENTUK_BLOK = {
  kubus:   { hx: 0.5,  hz: 0.5,  y0: -0.5,  y1: 0.5 },
  // Pagar: tabrakan selebar blok dan 1,5 tinggi seperti Minecraft,
  // jadi tidak bisa dilompati begitu saja.
  pagar:   { hx: 0.5,  hz: 0.5,  y0: -0.5,  y1: 1.0 },
  pintu:   { hx: 0.5,  hz: 0.11, y0: -0.5,  y1: 1.4, lembaran: true },
  panel:   { hx: 0.5,  hz: 0.09, y0: -0.5,  y1: 0.5, lembaran: true },
  // Karpet: tidak menghalangi jalan, hanya pijakan tipis 0,07.
  karpet:  { hx: 0.5,  hz: 0.5,  y0: -0.5,  y1: -0.43, tembus: true },
  kasur:   { hx: 0.5,  hz: 0.5,  y0: -0.5,  y1: 0.06 },
  spanduk: { hx: 0.42, hz: 0.1,  y0: -0.5,  y1: 0.5, lembaran: true },
  lentera: { hx: 0.24, hz: 0.24, y0: -0.28, y1: 0.34 }
};
export function tabrakUntuk(bentuk, orientasi = 0) {
  const b = BENTUK_BLOK[bentuk] || BENTUK_BLOK.kubus;
  if (b.lembaran && orientasi === 1) return { ...b, hx: b.hz, hz: b.hx };
  return b;
}

const items = [];
const sudahAda = new Set();
function tambah(id, nama, kategori, opsi = {}) {
  if (sudahAda.has(id)) throw new Error('ID item duplikat: ' + id);
  sudahAda.add(id);
  items.push({
    id, nama, kategori,
    bentuk: opsi.alat ? null : (BENTUK_DARI_POLA[opsi.pola] || 'kubus'),
    pola: opsi.pola || 'bintik',
    warna: opsi.warna || '#9ca3af',
    warna2: opsi.warna2 || null,
    keras: opsi.keras ?? 1.2,
    bahan: opsi.bahan || 'batu',
    transparan: !!opsi.transparan,
    cahaya: opsi.cahaya || 0,
    alat: opsi.alat || null,          // 'flint' | 'beliung' | 'kapak' | 'senjata' | ...
    senjata: opsi.senjata || null,    // id statistik senjata di main.js
    kecepatan: opsi.kecepatan || 1,   // pengali kecepatan hancur alat
    blok: !opsi.alat                  // alat dipakai, bukan dipasang
  });
}

// ---------- Keluarga warna 16 warna ----------
const WARNA = [
  ['putih', 'Putih', '#e8e8e4'], ['oranye', 'Oranye', '#e07b24'],
  ['magenta', 'Magenta', '#b84bb8'], ['biru-muda', 'Biru Muda', '#5aa7d6'],
  ['kuning', 'Kuning', '#e3c51f'], ['hijau-muda', 'Hijau Muda', '#7fb82e'],
  ['pink', 'Pink', '#e58bb0'], ['abu', 'Abu', '#5c6066'],
  ['abu-muda', 'Abu Muda', '#a8adb3'], ['sian', 'Sian', '#2e9aa6'],
  ['ungu', 'Ungu', '#7a3fa0'], ['biru', 'Biru', '#3355b8'],
  ['cokelat', 'Cokelat', '#7a4a28'], ['hijau', 'Hijau', '#3f7a2e'],
  ['merah', 'Merah', '#a83226'], ['hitam', 'Hitam', '#232326']
];
const KELUARGA_WARNA = [
  // [awalan id, awalan nama, kategori, pola, keras, bahan, opsi tambahan]
  ['wol', 'Wol', 'warna', 'wol', 0.35, 'tanah', {}],
  ['beton', 'Beton', 'warna', 'beton', 1.6, 'batu', {}],
  ['bubuk-beton', 'Bubuk Beton', 'warna', 'bubuk', 0.4, 'tanah', {}],
  ['terakota', 'Terakota', 'warna', 'terakota', 1.4, 'batu', {}],
  ['terakota-glasir', 'Terakota Glasir', 'warna', 'glasir', 1.4, 'batu', {}],
  ['karpet', 'Karpet', 'warna', 'karpet', 0.25, 'tanah', {}],
  ['shulker', 'Kotak Shulker', 'warna', 'shulker', 1.8, 'batu', {}],
  ['lilin', 'Blok Lilin', 'kaca-lampu', 'lilin', 0.3, 'tanah', { cahaya: 0.35 }],
  ['kasur', 'Tempat Tidur', 'warna', 'kasur', 0.4, 'kayu', {}],
  ['spanduk', 'Spanduk', 'warna', 'spanduk', 0.4, 'kayu', {}],
  ['kaca', 'Kaca', 'kaca-lampu', 'kaca', 0.3, 'kaca', { transparan: true }],
  ['panel-kaca', 'Panel Kaca', 'kaca-lampu', 'panel-kaca', 0.3, 'kaca', { transparan: true }]
];
for (const [awalan, nama, kategori, pola, keras, bahan, ekstra] of KELUARGA_WARNA) {
  for (const [slug, namaWarna, hex] of WARNA) {
    tambah(`${awalan}-${slug}`, `${nama} ${namaWarna}`, kategori,
      { pola, warna: hex, keras, bahan, ...ekstra });
  }
}

// ---------- Keluarga kayu 12 jenis ----------
const KAYU = [
  ['ek', 'Ek', '#b08a4f', '#6b5636', '#4d7c0f'],
  ['cemara', 'Cemara', '#7a5a38', '#4a3826', '#2f5d33'],
  ['birch', 'Birch', '#d8c9a3', '#e3e0d8', '#6fa544'],
  ['hutan', 'Hutan', '#b57a4a', '#5d4630', '#3e7d2c'],
  ['akasia', 'Akasia', '#c06a3a', '#6e625a', '#5d8a35'],
  ['ek-gelap', 'Ek Gelap', '#5d4226', '#3a2c1e', '#2e5d27'],
  ['bakau', 'Bakau', '#8a3b2e', '#5d4438', '#3f7a3a'],
  ['sakura', 'Sakura', '#e8c8c4', '#4a3438', '#e8a8c0'],
  ['bambu', 'Bambu', '#c9b458', '#a8a04a', '#7a9a3a'],
  ['crimson', 'Crimson', '#7a3a4a', '#5d2a38', '#8a2a3a'],
  ['warped', 'Warped', '#3a7a72', '#2e4a52', '#2e8a7a'],
  ['ek-pucat', 'Ek Pucat', '#cbbfae', '#8a8078', '#9aa88a']
];
for (const [slug, nama, papan, log, daun] of KAYU) {
  tambah(`log-${slug}`, `Log ${nama}`, 'alam',
    { pola: 'log', warna: log, warna2: papan, keras: 1.2, bahan: 'kayu' });
  tambah(`log-kupas-${slug}`, `Log Kupas ${nama}`, 'bangunan',
    { pola: 'log-kupas', warna: papan, keras: 1.2, bahan: 'kayu' });
  tambah(`papan-${slug}`, `Papan ${nama}`, 'bangunan',
    { pola: 'papan', warna: papan, keras: 1.1, bahan: 'kayu' });
  tambah(`batang-${slug}`, `Batang ${nama}`, 'bangunan',
    { pola: 'batang', warna: log, keras: 1.2, bahan: 'kayu' });
  tambah(`daun-${slug}`, slug === 'crimson' || slug === 'warped'
    ? `Blok Wart ${nama}` : `Daun ${nama}`, 'alam',
    { pola: 'daun', warna: daun, keras: 0.25, bahan: 'tanah' });
  tambah(`pagar-${slug}`, `Pagar ${nama}`, 'bangunan',
    { pola: 'pagar', warna: papan, keras: 1.1, bahan: 'kayu' });
  tambah(`pintu-${slug}`, `Pintu ${nama}`, 'bangunan',
    { pola: 'pintu', warna: papan, warna2: log, keras: 1.0, bahan: 'kayu' });
}

// ---------- Blok batu & bangunan (daftar kurasi) ----------
// [id, nama, pola, warna, warna2, keras]
const BATU = [
  ['batu', 'Batu', 'batu', '#8b939e', null, 2.0],
  ['batu-halus', 'Batu Halus', 'beton', '#9aa1a9', null, 2.0],
  ['cobblestone', 'Cobblestone', 'cobble', '#7d838c', null, 2.2],
  ['cobblestone-lumut', 'Cobblestone Lumut', 'cobble', '#6d7d6a', '#4d7c0f', 2.2],
  ['batu-bata', 'Batu Bata', 'bata', '#8a8f96', null, 2.2],
  ['batu-bata-lumut', 'Batu Bata Lumut', 'bata', '#7d8a7a', '#4d7c0f', 2.2],
  ['batu-bata-retak', 'Batu Bata Retak', 'bata-retak', '#82868e', null, 2.2],
  ['batu-bata-pahat', 'Batu Bata Pahat', 'pahat', '#8f949c', null, 2.2],
  ['andesit', 'Andesit', 'bintik', '#9a9a9c', null, 1.8],
  ['andesit-poles', 'Andesit Poles', 'beton', '#a4a4a6', null, 1.8],
  ['diorit', 'Diorit', 'bintik', '#cfcfd2', '#6b7280', 1.8],
  ['diorit-poles', 'Diorit Poles', 'beton', '#d8d8da', null, 1.8],
  ['granit', 'Granit', 'bintik', '#b07a63', null, 1.8],
  ['granit-poles', 'Granit Poles', 'beton', '#b98a72', null, 1.8],
  ['deepslate', 'Deepslate', 'garis', '#4a4d55', null, 2.6],
  ['deepslate-cobble', 'Cobble Deepslate', 'cobble', '#53565e', null, 2.6],
  ['deepslate-bata', 'Bata Deepslate', 'bata', '#4e5158', null, 2.6],
  ['deepslate-ubin', 'Ubin Deepslate', 'ubin', '#565a62', null, 2.6],
  ['deepslate-poles', 'Deepslate Poles', 'beton', '#5d6068', null, 2.6],
  ['tuff', 'Tuff', 'bintik', '#6f7a6a', null, 1.6],
  ['tuff-poles', 'Tuff Poles', 'beton', '#78826f', null, 1.6],
  ['tuff-bata', 'Bata Tuff', 'bata', '#707a6b', null, 1.6],
  ['kalsit', 'Kalsit', 'beton', '#e2e0da', null, 1.2],
  ['dripstone', 'Blok Dripstone', 'garis', '#8a6a52', null, 1.6],
  ['basalt', 'Basalt', 'garis', '#4c4a4e', null, 2.4],
  ['basalt-halus', 'Basalt Halus', 'beton', '#5a585c', null, 2.4],
  ['blackstone', 'Blackstone', 'bintik', '#2c2830', null, 2.4],
  ['blackstone-poles', 'Blackstone Poles', 'beton', '#36323c', null, 2.4],
  ['blackstone-bata', 'Bata Blackstone', 'bata', '#322e38', null, 2.4],
  ['bata-nether', 'Bata Nether', 'bata', '#4a2026', null, 2.2],
  ['bata-nether-merah', 'Bata Nether Merah', 'bata', '#7a2626', null, 2.2],
  ['bata-end', 'Bata End Stone', 'bata', '#d8dcae', null, 2.2],
  ['end-stone', 'End Stone', 'bintik', '#dde0b0', null, 2.2],
  ['purpur', 'Purpur', 'bintik', '#b08ab8', null, 1.8],
  ['purpur-pilar', 'Pilar Purpur', 'pilar', '#ac84b4', null, 1.8],
  ['kuarsa', 'Blok Kuarsa', 'beton', '#ece6da', null, 1.6],
  ['kuarsa-halus', 'Kuarsa Halus', 'beton', '#f2ede2', null, 1.6],
  ['kuarsa-pilar', 'Pilar Kuarsa', 'pilar', '#eae2d2', null, 1.6],
  ['kuarsa-bata', 'Bata Kuarsa', 'bata', '#e8e0ce', null, 1.6],
  ['prismarine', 'Prismarine', 'bintik', '#5f9a8a', null, 1.8],
  ['prismarine-bata', 'Bata Prismarine', 'bata', '#64a08e', null, 1.8],
  ['prismarine-gelap', 'Prismarine Gelap', 'bintik', '#33584c', null, 1.8],
  ['bata-merah', 'Bata Merah', 'bata', '#96503e', '#c8b8a8', 2.0],
  ['bata-lumpur', 'Bata Lumpur', 'bata', '#8a6f58', null, 1.6],
  ['bata-pasir', 'Bata Pasir', 'bata', '#d8c9a0', null, 1.8],
  ['bata-pasir-merah', 'Bata Pasir Merah', 'bata', '#b06a38', null, 1.8],
  ['obsidian', 'Obsidian', 'obsidian', '#2a1a3e', null, 4.5],
  ['obsidian-menangis', 'Obsidian Menangis', 'obsidian', '#33204a', '#7a4ae0', 4.5],
  ['bedrock', 'Bedrock', 'cobble', '#3a3a3e', null, 6.0],
  ['kayu', 'Kayu', 'kayu-lama', '#a16207', null, 1.25],
  ['papan-kayu', 'Papan Kayu', 'papan', '#b08a4f', null, 1.1],
  ['ubin-kuarsa', 'Ubin Kuarsa', 'ubin', '#eee8da', null, 1.6],
  ['pilar-basalt', 'Pilar Basalt', 'pilar', '#4c4a4e', null, 2.4],
  ['bata-prismarine-gelap', 'Bata Prismarine Gelap', 'bata', '#33584c', null, 1.8],
  ['deepslate-bata-retak', 'Bata Deepslate Retak', 'bata-retak', '#4e5158', null, 2.6],
  ['bata-andesit', 'Bata Andesit', 'bata', '#9a9a9c', null, 1.8],
  ['bata-diorit', 'Bata Diorit', 'bata', '#cfcfd2', null, 1.8],
  ['bata-granit', 'Bata Granit', 'bata', '#b07a63', null, 1.8]
];
for (const [id, nama, pola, warna, warna2, keras] of BATU) {
  tambah(id, nama, 'bangunan', { pola, warna, warna2, keras, bahan: 'batu' });
}

// ---------- Blok alam (daftar kurasi) ----------
const ALAM = [
  ['tanah', 'Tanah', 'tanah-lama', '#8a5a33', null, 0.65, 'tanah'],
  ['blok-rumput', 'Blok Rumput', 'rumput', '#65a30d', '#8a5a33', 0.65, 'tanah'],
  ['tanah-kasar', 'Tanah Kasar', 'tanah', '#7a5230', null, 0.65, 'tanah'],
  ['podzol', 'Podzol', 'rumput', '#6e5636', '#7a5230', 0.65, 'tanah'],
  ['miselium', 'Miselium', 'rumput', '#8a7a8c', '#7a5230', 0.65, 'tanah'],
  ['jalur-tanah', 'Jalur Tanah', 'tanah', '#9a7a4a', null, 0.65, 'tanah'],
  ['lumpur', 'Lumpur', 'tanah', '#4e423c', null, 0.5, 'tanah'],
  ['lumpur-padat', 'Lumpur Padat', 'tanah', '#8a6a52', null, 0.9, 'tanah'],
  ['akar-lumpur', 'Akar Lumpur', 'tanah', '#5d4a3a', '#3f7a3a', 0.9, 'tanah'],
  ['pasir', 'Pasir', 'pasir', '#dcd2a0', null, 0.5, 'tanah'],
  ['pasir-merah', 'Pasir Merah', 'pasir', '#c07a3a', null, 0.5, 'tanah'],
  ['batu-pasir', 'Batu Pasir', 'pasir-batu', '#d8c9a0', null, 1.4, 'batu'],
  ['batu-pasir-merah', 'Batu Pasir Merah', 'pasir-batu', '#b06a38', null, 1.4, 'batu'],
  ['batu-pasir-halus', 'Batu Pasir Halus', 'beton', '#e0d2aa', null, 1.4, 'batu'],
  ['kerikil', 'Kerikil', 'kerikil', '#8a8078', null, 0.6, 'tanah'],
  ['tanah-liat', 'Tanah Liat', 'beton', '#a8a8b0', null, 0.6, 'tanah'],
  ['salju', 'Blok Salju', 'beton', '#f4fbfb', null, 0.3, 'tanah'],
  ['es', 'Es', 'es', '#a8d8f0', null, 0.5, 'kaca'],
  ['es-padat', 'Es Padat', 'es', '#8ac4e8', null, 0.6, 'kaca'],
  ['es-biru', 'Es Biru', 'es', '#6aa8e0', null, 0.8, 'kaca'],
  ['magma', 'Blok Magma', 'magma', '#8a2a12', '#ff7a1a', 1.2, 'batu'],
  ['netherrack', 'Netherrack', 'netherrack', '#6e2a22', null, 0.8, 'tanah'],
  ['pasir-jiwa', 'Pasir Jiwa', 'pasir-jiwa', '#5d4638', null, 0.5, 'tanah'],
  ['tanah-jiwa', 'Tanah Jiwa', 'tanah', '#4e3a30', null, 0.5, 'tanah'],
  ['spons', 'Spons', 'bintik', '#c8c84a', null, 0.4, 'tanah'],
  ['spons-basah', 'Spons Basah', 'bintik', '#a8a83a', null, 0.4, 'tanah'],
  ['blok-madu', 'Blok Madu', 'madu', '#e0a81f', null, 0.3, 'tanah'],
  ['blok-slime', 'Blok Slime', 'slime', '#6ac84a', null, 0.3, 'tanah'],
  ['sarang-lebah', 'Sarang Lebah', 'sarang', '#d8a83a', null, 0.5, 'kayu'],
  ['sarang-ternak', 'Sarang Ternak Lebah', 'sarang', '#b08a4f', null, 0.8, 'kayu'],
  ['jamur-merah', 'Blok Jamur Merah', 'jamur', '#b83226', '#f0e8e0', 0.4, 'tanah'],
  ['jamur-cokelat', 'Blok Jamur Cokelat', 'jamur', '#8a6a52', null, 0.4, 'tanah'],
  ['batang-jamur', 'Batang Jamur', 'beton', '#ddd5c8', null, 0.4, 'tanah'],
  ['labu', 'Labu', 'labu', '#d88a1f', null, 0.8, 'kayu'],
  ['labu-ukir', 'Labu Ukir', 'labu-ukir', '#d88a1f', null, 0.8, 'kayu'],
  ['melon', 'Melon', 'melon', '#7ab82e', '#3f7a2e', 0.8, 'tanah'],
  ['bal-jerami', 'Bal Jerami', 'jerami', '#d8b83a', null, 0.5, 'tanah'],
  ['kelp-kering', 'Blok Kelp Kering', 'bintik', '#4a6a3a', null, 0.5, 'tanah'],
  ['blok-tulang', 'Blok Tulang', 'tulang', '#e8e2d2', null, 1.4, 'batu'],
  ['koral-tanduk', 'Blok Koral Tanduk', 'koral', '#e3c51f', null, 0.6, 'batu'],
  ['koral-api', 'Blok Koral Api', 'koral', '#c83a2a', null, 0.6, 'batu'],
  ['koral-otak', 'Blok Koral Otak', 'koral', '#d66aa8', null, 0.6, 'batu'],
  ['koral-gelembung', 'Blok Koral Gelembung', 'koral', '#b84bb8', null, 0.6, 'batu'],
  ['koral-tabung', 'Blok Koral Tabung', 'koral', '#3355b8', null, 0.6, 'batu'],
  ['ametis', 'Blok Ametis', 'ametis', '#9a6ac8', null, 1.6, 'kaca'],
  ['sculk', 'Sculk', 'sculk', '#123a3a', '#2ee8d8', 0.6, 'tanah'],
  ['kalsit-alam', 'Kalsit Alam', 'beton', '#e8e4da', null, 1.2, 'batu'],
  ['lumut', 'Blok Lumut', 'daun', '#4d7c2e', null, 0.4, 'tanah'],
  ['akar-menggantung', 'Blok Akar', 'tanah', '#5d4630', '#3f7a3a', 0.6, 'tanah'],
  ['bunga-azalea', 'Daun Azalea Berbunga', 'daun', '#5d8a35', '#e58bb0', 0.3, 'tanah']
];
for (const [id, nama, pola, warna, warna2, keras, bahan] of ALAM) {
  tambah(id, nama, 'alam', { pola, warna, warna2, keras, bahan });
}

// ---------- Bijih & blok mineral ----------
const MINERAL = [
  ['batubara', 'Batubara', '#2a2a2e'], ['besi', 'Besi', '#d8b8a0'],
  ['tembaga', 'Tembaga', '#c87a52'], ['emas', 'Emas', '#e8c83a'],
  ['redstone', 'Redstone', '#c81f1f'], ['lapis', 'Lapis Lazuli', '#2a4ac8'],
  ['berlian', 'Berlian', '#5ee8d8'], ['emerald', 'Emerald', '#2ec84a']
];
for (const [slug, nama, hex] of MINERAL) {
  tambah(`bijih-${slug}`, `Bijih ${nama}`, 'alam',
    { pola: 'bijih', warna: '#8b939e', warna2: hex, keras: 2.6, bahan: 'batu' });
  tambah(`bijih-deepslate-${slug}`, `Bijih Deepslate ${nama}`, 'alam',
    { pola: 'bijih', warna: '#4a4d55', warna2: hex, keras: 3.0, bahan: 'batu' });
  tambah(`blok-${slug}`, `Blok ${nama}`, 'bangunan',
    { pola: 'mineral', warna: hex, keras: 3.0, bahan: 'batu' });
}
for (const [id, nama, warna] of [
  ['blok-besi-mentah', 'Blok Besi Mentah', '#c8a88a'],
  ['blok-emas-mentah', 'Blok Emas Mentah', '#d8a83a'],
  ['blok-tembaga-mentah', 'Blok Tembaga Mentah', '#b86a48'],
  ['blok-netherite', 'Blok Netherite', '#4a3a3a'],
  ['tembaga-potong', 'Tembaga Potong', '#c87a52'],
  ['tembaga-oksidasi', 'Tembaga Teroksidasi', '#5aa88a'],
  ['tembaga-karat', 'Tembaga Berkarat', '#3a9a7a'],
  ['blok-kuarsa-nether', 'Bijih Kuarsa Nether', '#6e2a22'],
  ['bijih-emas-nether', 'Bijih Emas Nether', '#6e2a22'],
  ['puing-kuno', 'Puing Kuno', '#5d4638']
]) {
  tambah(id, nama, 'bangunan', {
    pola: id.includes('bijih') || id === 'puing-kuno' ? 'bijih' : 'mineral',
    warna, warna2: id.includes('kuarsa') ? '#f0e8da' : id.includes('emas-nether') ? '#e8c83a' : null,
    keras: 3.0, bahan: 'batu'
  });
}

// ---------- Kaca bening & lampu ----------
for (const [id, nama, pola, warna, ekstra] of [
  ['kaca-bening', 'Kaca Bening', 'kaca', '#dff4f8', { transparan: true, bahan: 'kaca', keras: 0.3 }],
  ['kaca-es', 'Kaca Es', 'es', '#c8e8f4', { transparan: true, bahan: 'kaca', keras: 0.3 }],
  ['glowstone', 'Glowstone', 'lampu', '#e8b84a', { cahaya: 0.8 }],
  ['lentera-laut', 'Lentera Laut', 'lampu', '#b8e8e0', { cahaya: 0.8 }],
  ['lampu-redstone', 'Lampu Redstone', 'lampu', '#a85a2a', { cahaya: 0.7 }],
  ['shroomlight', 'Shroomlight', 'lampu', '#e8a85a', { cahaya: 0.75 }],
  ['froglight-mutiara', 'Froglight Mutiara', 'lampu', '#e8e0d0', { cahaya: 0.7 }],
  ['froglight-hijau', 'Froglight Hijau', 'lampu', '#a8d88a', { cahaya: 0.7 }],
  ['froglight-oker', 'Froglight Oker', 'lampu', '#e0d88a', { cahaya: 0.7 }],
  ['blok-lentera', 'Blok Lentera', 'lentera', '#e8c87a', { cahaya: 0.6, bahan: 'kayu' }],
  ['lentera-jiwa', 'Blok Lentera Jiwa', 'lentera', '#7ad8e8', { cahaya: 0.6, bahan: 'kayu' }],
  ['jack-o-lantern', 'Jack o Lantern', 'labu-ukir', '#e09a2a', { cahaya: 0.7, bahan: 'kayu' }],
  ['blok-ametis-lampu', 'Gugus Ametis', 'ametis', '#b88ae0', { cahaya: 0.35, bahan: 'kaca', transparan: true }],
  ['lampu-tembaga', 'Lampu Tembaga', 'lampu', '#e0a87a', { cahaya: 0.65 }],
  ['lampu-tembaga-oksidasi', 'Lampu Tembaga Oksidasi', 'lampu', '#7ac8a8', { cahaya: 0.65 }]
]) {
  tambah(id, nama, 'kaca-lampu',
    { pola, warna, keras: ekstra.keras ?? 0.9, bahan: ekstra.bahan || 'batu', ...ekstra });
}

// ---------- Fungsional & lainnya (blok kubus) ----------
const FUNGSIONAL = [
  ['meja-kerajinan', 'Meja Kerajinan', 'meja', '#b08a4f', 'kayu'],
  ['tungku', 'Tungku', 'tungku', '#7d838c', 'batu'],
  ['tungku-ledak', 'Tungku Ledak', 'tungku', '#6a6e76', 'batu'],
  ['pengasap', 'Pengasap', 'tungku', '#8a6a4a', 'kayu'],
  ['meja-pesona', 'Meja Pesona', 'mesin', '#3a2a4a', 'batu'],
  ['landasan', 'Landasan', 'mesin', '#4a4d55', 'batu'],
  ['batu-asah', 'Batu Asah', 'mesin', '#8b939e', 'batu'],
  ['meja-pandai', 'Meja Pandai Besi', 'mesin', '#5d4a3a', 'kayu'],
  ['alat-tenun', 'Alat Tenun', 'mesin', '#b08a4f', 'kayu'],
  ['meja-peta', 'Meja Peta', 'meja', '#a87a4a', 'kayu'],
  ['meja-panah', 'Meja Pemanah', 'meja', '#c8b88a', 'kayu'],
  ['laras', 'Laras', 'laras', '#8a6a42', 'kayu'],
  ['peti', 'Peti', 'peti', '#a87a3a', 'kayu'],
  ['peti-jebakan', 'Peti Jebakan', 'peti', '#9a6a32', 'kayu'],
  ['peti-ender', 'Peti Ender', 'peti', '#2a3a3a', 'batu'],
  ['rak-buku', 'Rak Buku', 'buku', '#8a6a42', 'kayu'],
  ['rak-buku-pahat', 'Rak Buku Pahat', 'buku', '#9a7a4a', 'kayu'],
  ['mimbar', 'Mimbar', 'meja', '#b08a4f', 'kayu'],
  ['komposter', 'Komposter', 'laras', '#7a5a38', 'kayu'],
  ['kotak-musik', 'Kotak Musik', 'mesin', '#8a6a42', 'kayu'],
  ['blok-nada', 'Blok Nada', 'mesin', '#7a5230', 'kayu'],
  ['dispenser', 'Dispenser', 'tungku', '#7d838c', 'batu'],
  ['dropper', 'Dropper', 'tungku', '#82868e', 'batu'],
  ['hopper', 'Hopper', 'mesin', '#5c6066', 'batu'],
  ['piston', 'Piston', 'piston', '#a8a29a', 'batu'],
  ['piston-lengket', 'Piston Lengket', 'piston', '#8aa86a', 'batu'],
  ['pengamat', 'Pengamat', 'mesin', '#6a6e76', 'batu'],
  ['tnt', 'TNT', 'tnt', '#c83a26', 'tanah'],
  ['target', 'Blok Target', 'target', '#e8e0d0', 'tanah'],
  ['jangkar-respawn', 'Jangkar Respawn', 'mesin', '#4a2a4a', 'batu'],
  ['lodestone', 'Lodestone', 'mesin', '#7d838c', 'batu'],
  ['suar', 'Suar', 'lampu', '#b8e8e0', 'kaca'],
  ['konduit', 'Konduit', 'ametis', '#a88a6a', 'batu'],
  ['kuali', 'Kuali', 'mesin', '#3a3a3e', 'batu'],
  ['penyeduh', 'Stand Penyeduh', 'mesin', '#8a7a5a', 'batu'],
  ['perancah-bambu', 'Perancah Bambu', 'pagar', '#c9b458', 'kayu']
];
for (const [id, nama, pola, warna, bahan] of FUNGSIONAL) {
  tambah(id, nama, 'alat', { pola, warna, keras: 1.4, bahan });
}

// ---------- Alat (dipakai, bukan dipasang) ----------
tambah('flint', 'Flint and Steel', 'alat',
  { pola: 'flint', warna: '#8b939e', warna2: '#ff8c1a', alat: 'flint', bahan: 'batu' });
const BAHAN_ALAT = [
  ['kayu', 'Kayu', '#b08a4f', 1.6], ['batu', 'Batu', '#8b939e', 2.2],
  ['besi', 'Besi', '#e8e8e8', 3.2], ['emas', 'Emas', '#e8c83a', 3.6],
  ['berlian', 'Berlian', '#5ee8d8', 4.5], ['netherite', 'Netherite', '#4a3a3a', 5.5]
];
const JENIS_ALAT = [
  ['beliung', 'Beliung'], ['kapak', 'Kapak'], ['sekop', 'Sekop'],
  ['pedang', 'Pedang'], ['cangkul', 'Cangkul']
];
for (const [jenis, namaJenis] of JENIS_ALAT) {
  for (const [slug, namaBahan, hex, kecepatan] of BAHAN_ALAT) {
    tambah(`${jenis}-${slug}`, `${namaJenis} ${namaBahan}`, 'alat',
      { pola: jenis, warna: hex, alat: jenis, kecepatan, bahan: 'kayu' });
  }
}

// ---------- Senjata tembak (22 Des 2026, permintaan Haru) ----------
// Pistol, SMG, rifle, shotgun, sniper. Statistik damage/recoil/
// magasin ada di SENJATA pada main.js. Ditambah di AKHIR katalog
// agar indeks item lama yang dikirim multiplayer tidak bergeser.
// Katalog sekarang 505 item: 469 blok + 36 alat (termasuk 5 senjata).
for (const [id, nama, warna, warna2] of [
  ['pistol', 'Pistol', '#3a3f47', '#8a6a42'],
  ['smg', 'SMG', '#2f3a3a', '#5aa7d6'],
  ['rifle', 'Rifle', '#37402e', '#b08a4f'],
  ['shotgun', 'Shotgun', '#4a3428', '#a83226'],
  ['sniper', 'Sniper', '#2c3038', '#5ee8d8']
]) {
  tambah(id, nama, 'alat',
    { pola: 'senjata', warna, warna2, alat: 'senjata', senjata: id, bahan: 'batu' });
}

export const ITEM_CATALOG = items;
export const ITEM_BY_ID = Object.fromEntries(items.map(i => [i.id, i]));
