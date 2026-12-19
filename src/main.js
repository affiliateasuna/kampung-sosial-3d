import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------- Renderer / Scene ----------
const canvas = document.getElementById('game');
// Hold punch tidak boleh memunculkan menu Salin/Pilih semua: matikan
// seleksi teks dan menu long-press di seluruh game, kecuali kolom input.
document.addEventListener('contextmenu', e => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
});
document.addEventListener('selectstart', e => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
});
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaee2ff); // langit polos biru muda
scene.fog = new THREE.Fog(0xaee2ff, 55, 125);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

// Cahaya
scene.add(new THREE.HemisphereLight(0xffffff, 0x7ec850, 0.95));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
sun.shadow.camera.far = 60;
scene.add(sun);
scene.add(sun.target); // target bayangan mengikuti player di map luas

// ---------- Peta 12x12 petak, tanah polos ----------
const TILE = 4;                 // 1 petak = 4 unit
const MAP_TILES = 12;           // 12x12 petak, jauh lebih luas dari beta 3x3
const MAP = TILE * MAP_TILES;   // peta total 48x48 unit
const BOUND = MAP / 2 - 0.45;   // batas gerak karakter
const BUILD_BOUND = MAP / 2 - 0.5; // pusat sel blok paling tepi
const BUILD_MAX_Y = 31.5;       // bisa bangun 32 blok ke atas seperti Minecraft
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(MAP, MAP),
  new THREE.MeshLambertMaterial({ color: 0x58b368 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Garis petak tipis biar petak 12x12 kebaca (tanah tetap polos satu warna)
const grid = new THREE.GridHelper(MAP, MAP_TILES, 0xffffff, 0xffffff);
grid.material.transparent = true;
grid.material.opacity = 0.18;
grid.position.y = 0.01;
scene.add(grid);
// Tepi map jelas: bingkai tipis mengelilingi area 48x48.
const borderMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 });
for (const [x, z, sx, sz] of [
  [0, -MAP / 2, MAP, 0.12], [0, MAP / 2, MAP, 0.12],
  [-MAP / 2, 0, 0.12, MAP], [MAP / 2, 0, 0.12, MAP]
]) {
  const border = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, sz), borderMat);
  border.position.set(x, 0.03, z);
  scene.add(border);
}

// ---------- Blok tes: bisa dipasang dan dihancurkan ----------
const BLOCK_TYPES = {
  tanah: { nama: 'Tanah', keras: 0.65, warna: 0x8a5a33 },
  batu: { nama: 'Batu', keras: 2.0, warna: 0x8b939e },
  kayu: { nama: 'Kayu', keras: 1.25, warna: 0xa16207 }
};
const blocks = new Map();       // kunci "x,y,z" -> mesh blok
const particles = [];           // partikel kecil saat blok retak/hancur
const placingAnims = [];        // blok yang baru dipasang (animasi pop)
let targetBlock = null;         // blok yang sedang ditarget arah kamera
let targetHit = null;           // hasil raycast target (untuk sisi pasang)
let breakTarget = null;
let breakProgress = 0;
let particleTimer = 0;
let placeCooldown = 0;
let pasangBawahTimer = 0; // tap Pasang sesaat setelah lompat: tunggu kaki cukup tinggi
const raycaster = new THREE.Raycaster();

// Tekstur blok terhubung seperti Minecraft: sisi yang menempel blok
// sejenis memakai tekstur "sambung" tanpa garis/border pemisah, jadi
// blok-blok sejenis tampil menyatu. Hanya sisi paling luar/ujung yang
// memakai tekstur "luar" bertepi. Tekstur dibuat deterministik (seed)
// agar pola antar blok konsisten.
function teksturBlok(jenis, mode, varian = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  let seed = jenis.length * 7919 + mode.length * 104729 + varian * 31337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const acak = (warna, n, ukuran) => {
    g.fillStyle = warna;
    for (let i = 0; i < n; i++) g.fillRect(rnd() * 64, rnd() * 64, ukuran, ukuran);
  };
  const tepi = () => {
    if (mode !== 'atas') return;
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 4;
    g.strokeRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2;
    g.strokeRect(3, 3, 58, 58);
  };
  if (jenis === 'tanah') {
    if (mode === 'atas' || mode === 'atasSambung') {
      g.fillStyle = '#65a30d'; g.fillRect(0, 0, 64, 64);
      acak('#4d7c0f', 90, 5); acak('#84cc16', 60, 4);
    } else {
      g.fillStyle = '#8a5a33'; g.fillRect(0, 0, 64, 64);
      acak('#6f4525', 90, 5); acak('#a06a3b', 70, 4);
      if (mode === 'rumput') { // bibir rumput HANYA blok paling atas (atasnya terbuka)
        g.fillStyle = '#65a30d'; g.fillRect(0, 0, 64, 13);
        // tepi bawah rumput bergerigi acak agar menyambung antar blok
        for (let x = 0; x < 64; x += 4) g.fillRect(x, 13, 4, 2 + Math.floor(rnd() * 5));
        g.fillStyle = '#4d7c0f'; // bintik rumput hanya di dalam strip atas
        for (let i = 0; i < 40; i++) g.fillRect(rnd() * 64, rnd() * 11, 4, 4);
      }
    }
  } else if (jenis === 'batu') {
    g.fillStyle = '#8b939e'; g.fillRect(0, 0, 64, 64);
    acak('#6b7280', 80, 6); acak('#aeb6c2', 60, 5);
    if (mode === 'luar') { // garis batu hanya blok batu yang berdiri sendiri
      g.strokeStyle = 'rgba(55,65,81,.55)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 22); g.lineTo(64, 18); g.moveTo(0, 45); g.lineTo(64, 50); g.stroke();
    }
  } else {
    if (mode === 'atas' || mode === 'atasSambung') {
      g.fillStyle = '#c98a3d'; g.fillRect(0, 0, 64, 64);
      g.strokeStyle = '#92400e'; g.lineWidth = 3;
      for (let r = 8; r <= 28; r += 8) { g.beginPath(); g.arc(32, 32, r, 0, Math.PI * 2); g.stroke(); }
    } else if (mode === 'sambung' || mode === 'rumput') { // serat kayu menyatu tanpa sekat papan
      g.fillStyle = '#b45309'; g.fillRect(0, 0, 64, 64);
      for (let x = 0; x < 64; x += 8) {
        g.fillStyle = (x / 8) % 2 ? 'rgba(146,64,14,.45)' : 'rgba(194,102,10,.45)';
        g.fillRect(x, 0, 4, 64);
      }
      acak('#7c2d12', 30, 3);
    } else {
      g.fillStyle = '#b45309'; g.fillRect(0, 0, 64, 64);
      for (let x = 0; x < 64; x += 16) {
        g.fillStyle = x % 32 ? '#92400e' : '#c2660a'; g.fillRect(x, 0, 8, 64);
        g.fillStyle = 'rgba(69,26,3,.6)'; g.fillRect(x, 0, 2, 64);
      }
      acak('#7c2d12', 35, 3);
    }
  }
  tepi();
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const blockMaterials = {};
for (const jenis of Object.keys(BLOCK_TYPES)) {
  blockMaterials[jenis] = {};
  for (const mode of ['luar', 'sambung', 'rumput', 'atas', 'atasSambung']) {
    // 4 varian pola agar blok bersebelahan tidak terlihat mengulang pola sama
    blockMaterials[jenis][mode] = [0, 1, 2, 3].map(v =>
      new THREE.MeshLambertMaterial({ map: teksturBlok(jenis, mode, v) }));
  }
}
const varianBlok = (x, y, z) => Math.abs(Math.round(x * 7 + y * 13 + z * 29)) % 4;
const blockGeo = new THREE.BoxGeometry(1, 1, 1);
const kunciBlok = (x, y, z) => `${x},${y},${z}`;
const ARAH_SISI = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// Perbarui material 6 sisi satu blok berdasarkan tetangga sejenisnya:
// sisi yang menempel blok sejenis = sambung (menyatu), sisanya luar/atas.
function segarkanTeksturBlok(mesh) {
  if (!mesh) return;
  const { jenis } = mesh.userData;
  const { x, y, z } = mesh.userData.posisiAwal;
  const v = varianBlok(x, y, z);
  const sejenis = (dx, dy, dz) => {
    const t = blocks.get(kunciBlok(x + dx, y + dy, z + dz));
    return !!(t && t.userData.jenis === jenis);
  };
  const atasSejenis = sejenis(0, 1, 0);
  const bawahSejenis = sejenis(0, -1, 0);
  const sampingSejenis = sejenis(1,0,0) || sejenis(-1,0,0) || sejenis(0,0,1) || sejenis(0,0,-1);
  const terhubung = atasSejenis || bawahSejenis || sampingSejenis;
  mesh.material = ARAH_SISI.map(([dx, dy, dz], i) => {
    const menempel = sejenis(dx, dy, dz);
    if (i === 2) return blockMaterials[jenis][terhubung ? 'atasSambung' : 'atas'][v];
    if (i === 3) return blockMaterials[jenis]['sambung'][v];
    // Sisi samping: strip rumput hanya bila di atasnya TIDAK ada blok
    // sejenis (blok paling atas). Blok tanah di bawahnya polos tanah
    // menyatu, tanpa strip dan tanpa garis pemisah antar blok.
    if (jenis === 'tanah') {
      return blockMaterials[jenis][atasSejenis ? 'sambung' : 'rumput'][v];
    }
    // Batu/kayu: terhubung ke blok sejenis arah mana pun = tanpa sekat/garis.
    return blockMaterials[jenis][terhubung || menempel ? 'sambung' : 'luar'][v];
  });
}
function segarkanTetanggaBlok(x, y, z) {
  for (const [dx, dy, dz] of ARAH_SISI) {
    segarkanTeksturBlok(blocks.get(kunciBlok(x + dx, y + dy, z + dz)));
  }
}
function tambahBlok(jenis, x, y, z, animasi = false) {
  const kunci = kunciBlok(x, y, z);
  if (blocks.has(kunci)) return null;
  const mesh = new THREE.Mesh(blockGeo, blockMaterials[jenis].luar[0]);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { isBlock: true, jenis, kunci, posisiAwal: new THREE.Vector3(x, y, z) };
  scene.add(mesh);
  blocks.set(kunci, mesh);
  segarkanTeksturBlok(mesh);
  segarkanTetanggaBlok(x, y, z);
  if (animasi) { mesh.scale.setScalar(0.55); placingAnims.push({ mesh, t: 0 }); }
  return mesh;
}
// Blok tes awal tersebar di map 12x12: dekat spawn dan beberapa titik jauh
// agar area luas terasa hidup tanpa membebani HP.
for (const [jenis, x, y, z] of [
  ['tanah', -2.5, 0.5, -2.5], ['batu', 0.5, 0.5, -3.5],
  ['kayu', 2.5, 0.5, -2.5], ['kayu', 2.5, 1.5, -2.5],
  ['tanah', -3.5, 0.5, 1.5], ['batu', 3.5, 0.5, 1.5],
  ['kayu', -0.5, 0.5, 3.5],
  ['tanah', -14.5, 0.5, -12.5], ['tanah', -13.5, 0.5, -12.5],
  ['kayu', -14.5, 1.5, -12.5], ['batu', 13.5, 0.5, -14.5],
  ['batu', 14.5, 0.5, -14.5], ['kayu', 15.5, 0.5, 10.5],
  ['kayu', 15.5, 1.5, 10.5], ['tanah', -16.5, 0.5, 13.5],
  ['batu', -5.5, 0.5, 17.5], ['kayu', 7.5, 0.5, 18.5],
  ['tanah', 19.5, 0.5, -4.5], ['batu', -19.5, 0.5, -5.5]
]) tambahBlok(jenis, x, y, z);

// Highlight target: tepi hitam + lapisan putih tipis mengelilingi blok
const highlight = new THREE.Group();
const highlightTepi = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03)),
  new THREE.LineBasicMaterial({ color: 0x111111 }));
const highlightIsi = new THREE.Mesh(
  new THREE.BoxGeometry(1.015, 1.015, 1.015),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
highlight.add(highlightIsi, highlightTepi);
highlight.visible = false;
scene.add(highlight);

// Retakan bertahap: tekstur garis retak makin rapat tiap tahap
function teksturRetak(tahap) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(20,12,6,.9)';
  let seed = 12345;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 4 + tahap * 5; i++) {
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    let x = 32 + (rnd() - 0.5) * 20, y = 32 + (rnd() - 0.5) * 20;
    g.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rnd() - 0.5) * 34; y += (rnd() - 0.5) * 34; g.lineTo(x, y); }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
const crackTextures = [0, 1, 2, 3, 4].map(teksturRetak);
const crackOverlay = new THREE.Mesh(
  new THREE.BoxGeometry(1.02, 1.02, 1.02),
  new THREE.MeshBasicMaterial({ map: crackTextures[0], transparent: true, depthWrite: false }));
crackOverlay.visible = false;
scene.add(crackOverlay);

const particleGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
function spawnPartikel(posisi, jenis, jumlah, ledakan = false) {
  const warna = BLOCK_TYPES[jenis].warna;
  for (let i = 0; i < jumlah; i++) {
    const m = new THREE.Mesh(particleGeo,
      new THREE.MeshLambertMaterial({ color: warna }));
    m.position.copy(posisi).add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8));
    const kuat = ledakan ? 2.6 : 1.1;
    particles.push({
      mesh: m, life: 0,
      maxLife: 0.45 + Math.random() * 0.45,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * kuat, Math.random() * kuat * 0.9 + 0.6,
        (Math.random() - 0.5) * kuat),
      spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9)
    });
    scene.add(m);
  }
}
function hancurkanBlok(mesh) {
  spawnPartikel(mesh.position, mesh.userData.jenis, 42, true);
  mainkanSfx('hancur', { volume: 0.55, pitch: 0.92 + Math.random() * 0.16 });
  blocks.delete(mesh.userData.kunci);
  segarkanTetanggaBlok(mesh.userData.posisiAwal.x,
    mesh.userData.posisiAwal.y, mesh.userData.posisiAwal.z);
  scene.remove(mesh);
  if (targetBlock === mesh) { targetBlock = null; targetHit = null; }
  breakTarget = null;
  breakProgress = 0;
  crackOverlay.visible = false;
  highlight.visible = false;
}


// ---------- Sound effect CC0 dari Kenney (internet) ----------
// File di assets/audio/ diunduh dari paket Kenney Impact Sounds dan
// Interface Sounds, lisensi CC0 1.0 (pemetaan di assets/audio/SOURCES.md).
// Bukan dari zip Haru dan bukan suara game terkenal.
const SFX_FILES = {
  langkah: 'assets/audio/langkah.ogg',
  punchAyun: 'assets/audio/punch-ayunan.ogg',
  punchKena: 'assets/audio/punch-kena-blok.ogg',
  hancur: 'assets/audio/blok-hancur.ogg',
  pasang: 'assets/audio/pasang-blok.ogg',
  mendarat: 'assets/audio/mendarat.ogg',
  slot: 'assets/audio/pilih-slot.ogg'
};
let audioCtx = null;
let masterGain = null;
let suaraMati = false;
try { suaraMati = localStorage.getItem('ks3d-suara-mati') === '1'; } catch (e) {}
const sfxBuffers = {};
const sfxTerakhir = {};
function siapkanAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = suaraMati ? 0 : 0.9;
  masterGain.connect(audioCtx.destination);
  for (const [nama, url] of Object.entries(SFX_FILES)) {
    fetch(url).then(r => r.arrayBuffer())
      .then(buf => audioCtx.decodeAudioData(buf))
      .then(decoded => { sfxBuffers[nama] = decoded; })
      .catch(() => { /* SFX gagal dimuat: game tetap jalan tanpa suara itu */ });
  }
}
function mainkanSfx(nama, { volume = 0.5, pitch = 1, jedaMin = 0.04 } = {}) {
  if (!audioCtx || suaraMati || !sfxBuffers[nama]) return;
  const now = audioCtx.currentTime;
  if (sfxTerakhir[nama] && now - sfxTerakhir[nama] < jedaMin) return;
  sfxTerakhir[nama] = now;
  const src = audioCtx.createBufferSource();
  src.buffer = sfxBuffers[nama];
  src.playbackRate.value = pitch;
  const gain = audioCtx.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(masterGain);
  src.start();
}
const btnSuara = document.getElementById('btn-suara');
function segarkanTombolSuara() {
  btnSuara.textContent = suaraMati ? '🔇' : '🔊';
  btnSuara.setAttribute('aria-label', suaraMati ? 'Nyalakan suara' : 'Matikan suara');
  btnSuara.setAttribute('aria-pressed', String(suaraMati));
}
btnSuara.addEventListener('click', () => {
  siapkanAudio();
  suaraMati = !suaraMati;
  try { localStorage.setItem('ks3d-suara-mati', suaraMati ? '1' : '0'); } catch (e) {}
  if (masterGain) masterGain.gain.value = suaraMati ? 0 : 0.9;
  segarkanTombolSuara();
  if (!suaraMati) mainkanSfx('slot', { volume: 0.4 });
});
segarkanTombolSuara();
// Audio baru boleh jalan setelah gestur pertama pengguna.
addEventListener('pointerdown', siapkanAudio, { once: false });
addEventListener('keydown', siapkanAudio);


// ---------- Tabrakan blok (player & NPC tidak menembus blok) ----------
// Badan dianggap kotak: lebar setengah 0,32 unit, tinggi 1,8 unit,
// posisi Y = telapak kaki. Blok 1x1x1 berpusat di koordinat .5.
const BADAN_R = 0.32;
const BADAN_TINGGI = 1.8;
function blokBertabrakan(px, py, pz) {
  for (const mesh of blocks.values()) {
    const b = mesh.userData.posisiAwal;
    if (Math.abs(px - b.x) < BADAN_R + 0.5
        && Math.abs(pz - b.z) < BADAN_R + 0.5
        && py < b.y + 0.5 && py + BADAN_TINGGI > b.y - 0.5) return mesh;
  }
  return null;
}
// Tinggi pijakan di bawah titik (x,z) untuk kaki setinggi py:
// permukaan blok tertinggi yang tidak di atas kaki, atau tanah 0.
function tinggiPijakan(px, py, pz) {
  let pijakan = 0;
  for (const mesh of blocks.values()) {
    const b = mesh.userData.posisiAwal;
    if (Math.abs(px - b.x) < BADAN_R + 0.5 && Math.abs(pz - b.z) < BADAN_R + 0.5) {
      const atas = b.y + 0.5;
      if (atas <= py + 0.02 && atas > pijakan) pijakan = atas;
    }
  }
  return pijakan;
}
// Gerak horizontal per sumbu: sumbu yang menabrak blok dibatalkan,
// sumbu lain tetap jalan (meluncur di dinding seperti Minecraft).
// Mengembalikan true bila ada sumbu yang terhalang.
function gerakHorizontal(pos, dx, dz) {
  let terhalang = false;
  if (dx) {
    if (blokBertabrakan(pos.x + dx, pos.y, pos.z)) terhalang = true;
    else pos.x += dx;
  }
  if (dz) {
    if (blokBertabrakan(pos.x, pos.y, pos.z + dz)) terhalang = true;
    else pos.z += dz;
  }
  return terhalang;
}

// ---------- Player ----------
const player = new THREE.Group();
scene.add(player);
let model = null;        // grup model GLB
let limbs = null;        // pivot lengan/kaki untuk animasi jalan
let walkPhase = 0;
let langkahTerakhir = 0; // fase langkah terakhir untuk SFX kaki
let facing = 0;          // sudut hadap karakter
let torso = null;        // dada untuk animasi bernapas
let eyePivots = [];      // pivot mata untuk berkedip
let mouthPivot = null;   // pivot mulut untuk animasi ngomong saat bubble chat tampil
let playerName = 'Pemain';
let blinkTimer = 2 + Math.random() * 3; // kedip pertama 2-5 detik
let blinkPhase = -1;     // -1 = mata terbuka; >=0 = sedang berkedip
let velY = 0;            // kecepatan vertikal lompat
let grounded = true;     // menempel tanah (tidak bisa double jump)
let jumpHeld = false;    // tombol Lompat/Space sedang ditahan = lompat terus saat mendarat
let runBlend = 0;        // 0 = jalan, 1 = lari penuh (transisi halus)
let punchPhase = -1;     // -1 = tidak punch; 0..1 = ayunan lengan kanan berjalan
let punchQueued = false; // punch berikutnya diantrekan saat ayunan hampir selesai
let punchHeld = false;   // tombol/layar/F ditahan = punch terus-menerus gaya Minecraft
let punchHoldTimer = null; // tahan layar mode Crosshair sebentar sebelum punch berulang
const PUNCH_DURASI = 0.26; // ayunan singkat khas Minecraft
let sneakHeld = false;    // tombol Jongkok / C / Ctrl ditahan
let sneakBlend = 0;       // 0 berdiri, 1 jongkok penuh (transisi halus)
let slotTerpilih = 0;     // 0 tangan, 1 tanah, 2 batu, 3 kayu
const SLOT_JENIS = [null, 'tanah', 'batu', 'kayu'];

const loader = new GLTFLoader();
// Material tak terlihat kamera tapi tetap melempar bayangan penuh (POV).
const matBayanganSaja = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const FILES = {
  cowok: 'assets/characters/male_default_blocky.glb',
  cewek: 'assets/characters/female_default_blocky.glb?v=202612182331',
  muse: 'assets/characters/muse_default_blocky.glb?v=202612192149'
};
// Bagian kelinci Muse ikut pivot lengan kiri; tato ikut lengan kanan.
const BUNNY_PARTS = ['sleeve_left_bunny_ear_l', 'sleeve_left_bunny_ear_r',
  'sleeve_left_bunny_ear_in_l', 'sleeve_left_bunny_ear_in_r',
  'sleeve_left_bunny_eye_l', 'sleeve_left_bunny_eye_r',
  'sleeve_left_bunny_nose', 'sleeve_left_bunny_foot_l',
  'sleeve_left_bunny_foot_r', 'sleeve_left_bunny_body', 'sleeve_left_bunny_head'];

// Bungkus bagian tubuh ke pivot di bahu/pinggul supaya bisa diayun.
// Geometri GLB sudah di koordinat dunia, jadi anak digeser -pivot.
function makePivot(root, names) {
  const parts = names.map(n => root.getObjectByName(n)).filter(Boolean);
  if (!parts.length) return null;
  const box = new THREE.Box3();
  parts.forEach(p => box.expandByObject(p));
  const center = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.position.set(center.x, box.max.y, center.z); // poros di ujung atas bagian
  root.add(pivot);
  parts.forEach(p => {
    root.remove(p);
    p.position.sub(pivot.position);
    pivot.add(p);
  });
  return pivot;
}

// Pivot di titik tengah bagian (untuk mata berkedip tanpa bergeser)
function makeCenterPivot(root, name) {
  const part = root.getObjectByName(name);
  if (!part) return null;
  const box = new THREE.Box3().expandByObject(part);
  const center = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.position.copy(center);
  root.add(pivot);
  root.remove(part);
  part.position.sub(pivot.position);
  pivot.add(part);
  return pivot;
}

async function loadCharacter(kind) {
  const loading = document.getElementById('loading');
  loading.classList.remove('hidden');
  try {
    const gltf = await loader.loadAsync(FILES[kind]);
    if (model) { player.remove(model); }
    model = gltf.scene;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    limbs = {
      armL: makePivot(model, ['sleeve_left', 'arm_left', ...BUNNY_PARTS]),
      armR: makePivot(model, ['sleeve_right', 'arm_right', 'tattoo_madebysyarief']),
      legL: makePivot(model, ['shorts_left', 'calf_left', 'pants_left', 'leg_left', 'shoe_left']),
      legR: makePivot(model, ['shorts_right', 'calf_right', 'pants_right', 'leg_right', 'shoe_right'])
    };
    torso = model.getObjectByName('torso_shirt') || null;
    // Tandai mesh lengan: saat POV badan disembunyikan, lengan tetap
    // terlihat agar animasi punch kelihatan dari mata karakter.
    [limbs.armL, limbs.armR].forEach(pivot => {
      if (pivot) pivot.traverse(o => { if (o.isMesh) o.userData.lenganPov = true; });
    });
    // Mata dibungkus pivot di tengah mata supaya berkedip = skala Y mengecil di tempat
    eyePivots = ['eye_left', 'eye_right', 'eye_pupil_left', 'eye_pupil_right', 'eye_glint_left', 'eye_glint_right', 'eye_sparkle_left', 'eye_sparkle_right']
      .map(n => makeCenterPivot(model, n)).filter(Boolean);
    blinkTimer = 2 + Math.random() * 3;
    blinkPhase = -1;
    mouthPivot = makeCenterPivot(model, 'mouth');
    player.add(model);
  } catch (e) {
    console.error('Gagal memuat karakter', e);
    loading.textContent = 'Gagal memuat karakter, coba muat ulang halaman.';
    return;
  }
  loading.classList.add('hidden');
}

// ---------- Kamera orbit (drag) + zoom, zoom sangat dekat = POV ----------
// camDist boleh sampai 0,2: di bawah ±0,6 kamera penuh jadi POV orang
// pertama dari mata karakter, 0,6-2,4 transisi halus, di atasnya orang ketiga.
let camYaw = Math.PI;      // kamera di belakang karakter, hadap -Z awal
let camPitch = 0.42;       // positif = pandang ke bawah, negatif = pandang ke atas (POV)
let camDist = 7;
let povBlend = 0;          // 0 = orang ketiga, 1 = POV penuh
let povActive = false;
const POV_FULL_DIST = 0.6;
const POV_BLEND_DIST = 2.4;
const povIndikator = document.getElementById('pov-indikator');
const pointers = new Map();
let lastPinch = 0;

let tapCandidate = null; // tap singkat tanpa geser = punch (mode Crosshair)
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Tap hanya dihitung bila satu jari; jari kedua (cubit zoom) membatalkannya.
  tapCandidate = pointers.size === 1
    ? { id: e.pointerId, x: e.clientX, y: e.clientY, waktu: performance.now(), held: false }
    : null;
  // Mode Crosshair: layar ditahan (tanpa geser) = punch terus-menerus.
  // Jeda singkat membedakannya dari tap sekali dan awal seret kamera.
  clearTimeout(punchHoldTimer);
  if (tapCandidate && modePunch === 'crosshair') {
    const kandidat = tapCandidate;
    punchHoldTimer = setTimeout(() => {
      if (tapCandidate === kandidat && pointers.size === 1) {
        kandidat.held = true;
        mulaiPunchHold();
      }
    }, 200);
  }
});
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Geser jauh = seret kamera: batalkan calon tap/tahan punch.
  if (tapCandidate && tapCandidate.id === e.pointerId
      && Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) >= 12) {
    clearTimeout(punchHoldTimer);
    if (tapCandidate.held) berhentiPunchHold();
    tapCandidate = null;
  }
  if (pointers.size === 1) {
    camYaw -= dx * 0.005;
    // Seret ke bawah = pandang ke bawah, seret ke atas = pandang ke atas (enak di POV).
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.005, -1.15, 1.25);
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinch) camDist = THREE.MathUtils.clamp(camDist * lastPinch / d, 0.2, 14);
    lastPinch = d;
  }
});
const endPointer = e => {
  // Tap singkat (<250ms, geser <12px) di mode Crosshair = punch.
  // Seret lebih jauh/lama tetap murni gerakan kamera, tidak punch.
  clearTimeout(punchHoldTimer);
  if (tapCandidate && tapCandidate.id === e.pointerId && tapCandidate.held) {
    berhentiPunchHold(); // layar dilepas = punch berulang berhenti
  } else if (e.type === 'pointerup' && tapCandidate && tapCandidate.id === e.pointerId
      && modePunch === 'crosshair'
      && performance.now() - tapCandidate.waktu < 250
      && Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) < 12) {
    punch(); // tap sekali = satu pukulan
  }
  if (tapCandidate && tapCandidate.id === e.pointerId) tapCandidate = null;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinch = 0;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.01, 0.2, 14);
}, { passive: false });

// ---------- Input gerak: keyboard + joystick ----------
const keys = {};
addEventListener('keydown', e => {
  // Saat mengetik chat/nama, tombol keyboard tidak menggerakkan karakter
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  keys[e.key.toLowerCase()] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    jumpHeld = true; // ditahan = mendarat langsung lompat lagi
    if (!e.repeat) jump();
  }
  if (e.code === 'KeyF' && !e.repeat) mulaiPunchHold(); // F ditahan = punch terus
  if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
    sneakHeld = true;
  }
  if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
    pilihSlot(Number(e.code.slice(-1)) - 1);
  }
});
addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
  if (e.code === 'Space') jumpHeld = false;
  if (e.code === 'KeyF') berhentiPunchHold();
  if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') sneakHeld = false;
});
addEventListener('blur', () => { jumpHeld = false; sneakHeld = false; berhentiPunchHold(); clearTimeout(punchHoldTimer); for (const k in keys) keys[k] = false; });

// Lompat: hanya dari tanah, gravitasi menarik turun lagi (tidak terbang/double jump)
const GRAVITY = -18;
const JUMP_VEL = 6.9; // tinggi lompat +-1,32 blok: cukup pasang blok di bawah kaki
function jump() {
  if (!started || pausedPortrait || !grounded) return;
  velY = JUMP_VEL;
  grounded = false;
}
const btnLompat = document.getElementById('btn-lompat');
btnLompat.addEventListener('pointerdown', e => {
  e.preventDefault();
  btnLompat.setPointerCapture(e.pointerId); // pointerup tetap ketangkap walau jari geser keluar tombol
  jumpHeld = true; // ditahan = mendarat langsung lompat lagi, tanpa tekan ulang
  jump();
});
const lepasLompat = () => { jumpHeld = false; };
btnLompat.addEventListener('pointerup', lepasLompat);
btnLompat.addEventListener('pointercancel', lepasLompat);

// Punch gaya Minecraft: animasi saja, tanpa damage. HANYA lengan kanan
// yang berayun cepat dari bahu ke depan-bawah seperti memukul blok;
// badan hampir diam, lengan kiri tetap di sisi/ayun jalan biasa.
// Bisa sambil jalan/lari/lompat dan di POV (lengan kanan terlihat).
function ayunTangan() {
  if (punchPhase < 0) mainkanSfx('punchAyun', { volume: 0.32, pitch: 0.95 + Math.random() * 0.15 });
  if (punchPhase >= 0) {
    if (punchPhase > 0.35) punchQueued = true;
    return;
  }
  punchPhase = 0;
}
function punch() {
  if (!started || pausedPortrait) return;
  ayunTangan();
  if (slotTerpilih > 0) { pasangBlok(); return; }
  // Tap sekali ke blok target memberi kemajuan retak; tahan untuk menghancurkan.
  if (targetBlock) {
    if (breakTarget !== targetBlock) { breakTarget = targetBlock; breakProgress = 0; }
    breakProgress += 0.3 / BLOCK_TYPES[targetBlock.userData.jenis].keras;
    mainkanSfx('punchKena', { volume: 0.45, pitch: 0.9 + Math.random() * 0.2 });
    spawnPartikel(targetBlock.position, targetBlock.userData.jenis, 5);
    if (breakProgress >= 1) hancurkanBlok(targetBlock);
  }
}
// Pasang blok dari slot terpilih: menempel sisi blok target, atau di tanah
// depan karakter bila tidak ada target. Animasi tangan kanan memasang.
function pasangBlok() {
  const jenis = SLOT_JENIS[slotTerpilih];
  if (!jenis || placeCooldown > 0) return;
  let x, y, z;
  // Pasang blok tepat di bawah kaki seperti Minecraft: saat di udara
  // (habis lompat) dan kamera mengarah ke bawah, sel kosong di bawah
  // player yang dipasang, lalu player mendarat berdiri di atasnya.
  // Berlaku tombol Pasang, tap layar mode Crosshair, dan F.
  if (!grounded && camPitch > 0.18) {
    x = Math.floor(player.position.x) + 0.5;
    z = Math.floor(player.position.z) + 0.5;
    y = Math.floor(player.position.y + 0.02) - 0.5;
    if (y < 0.5) { if (velY > 0) pasangBawahTimer = 0.45; return; } // kaki belum cukup tinggi: antre sebentar / tahan Pasang mencoba lagi
  } else if (targetBlock && targetHit && targetHit.face) {
    const n = targetHit.face.normal.clone()
      .transformDirection(targetBlock.matrixWorld);
    x = targetBlock.position.x + Math.round(n.x);
    y = targetBlock.position.y + Math.round(n.y);
    z = targetBlock.position.z + Math.round(n.z);
  } else {
    const fx = Math.sin(facing), fz = Math.cos(facing);
    x = Math.floor(player.position.x + fx * 1.6) + 0.5;
    z = Math.floor(player.position.z + fz * 1.6) + 0.5;
    y = 0.5;
  }
  if (Math.abs(x) > BUILD_BOUND || Math.abs(z) > BUILD_BOUND || y < 0.5 || y > BUILD_MAX_Y) return;
  if (blocks.has(kunciBlok(x, y, z))) return;
  // Jangan pasang menembus badan player sendiri
  if (Math.abs(x - player.position.x) < BADAN_R + 0.5
      && Math.abs(z - player.position.z) < BADAN_R + 0.5
      && y - 0.5 < player.position.y + BADAN_TINGGI && y + 0.5 > player.position.y + 0.03) return;
  if (tambahBlok(jenis, x, y, z, true)) {
    placeCooldown = 0.24;
    mainkanSfx('pasang', { volume: 0.55, pitch: 0.92 + Math.random() * 0.18 });
  }
}
// Ditahan (tombol Punch / layar mode Crosshair / F) = ayunan berulang
// terus-menerus tanpa jeda sampai dilepas, seperti menahan klik di Minecraft.
function mulaiPunchHold() {
  if (!started || pausedPortrait) return;
  punchHeld = true;
  if (punchPhase < 0) punchPhase = 0;
  if (slotTerpilih > 0) pasangBlok();
}
function berhentiPunchHold() { punchHeld = false; }
const btnPunch = document.getElementById('btn-punch');
btnPunch.addEventListener('pointerdown', e => {
  e.preventDefault();
  btnPunch.setPointerCapture(e.pointerId);
  mulaiPunchHold();
});
btnPunch.addEventListener('pointerup', berhentiPunchHold);
btnPunch.addEventListener('pointercancel', berhentiPunchHold);

// Tombol jongkok gaya Minecraft: tahan = jongkok, lepas = berdiri lagi.
const btnJongkok = document.getElementById('btn-jongkok');
btnJongkok.addEventListener('pointerdown', e => {
  e.preventDefault();
  btnJongkok.setPointerCapture(e.pointerId);
  sneakHeld = true;
  btnJongkok.classList.add('aktif');
});
const lepasJongkok = () => { sneakHeld = false; btnJongkok.classList.remove('aktif'); };
btnJongkok.addEventListener('pointerup', lepasJongkok);
btnJongkok.addEventListener('pointercancel', lepasJongkok);

// Inventory hotbar: slot 1 tangan, 2 tanah, 3 batu, 4 kayu (tak terbatas).
const hotbarEl = document.getElementById('hotbar');
const hotbarSlots = [...document.querySelectorAll('.hotbar-slot')];
function pilihSlot(i) {
  const berubah = THREE.MathUtils.clamp(i, 0, 3) !== slotTerpilih;
  slotTerpilih = THREE.MathUtils.clamp(i, 0, 3);
  if (berubah && started) mainkanSfx('slot', { volume: 0.4 });
  hotbarSlots.forEach((el, idx) => el.classList.toggle('terpilih', idx === slotTerpilih));
  // Tombol aksi berubah nama: tangan = Punch, blok = Pasang.
  btnPunch.innerHTML = slotTerpilih === 0 ? '👊<span>Punch</span>' : '🧱<span>Pasang</span>';
  btnPunch.setAttribute('aria-label', slotTerpilih === 0 ? 'Punch' : 'Pasang blok');
  breakProgress = 0;
  breakTarget = null;
  crackOverlay.visible = false;
}
hotbarSlots.forEach(el => {
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    pilihSlot(Number(el.dataset.slot));
  });
});
pilihSlot(0);

// Pengaturan mode punch (di mod menu, tersimpan di localStorage):
// mode Crosshair = tombol punch tidak ada, tap layar untuk punch;
// mode Tombol = tombol punch ada, crosshair tetap tampil juga.
let modePunch = 'tombol';
try {
  const tersimpan = localStorage.getItem('ks3d-mode-punch');
  if (tersimpan === 'crosshair' || tersimpan === 'tombol') modePunch = tersimpan;
} catch (e) { /* localStorage tidak tersedia: pakai default tombol */ }
const crosshairEl = document.getElementById('crosshair');
const btnModeTombol = document.getElementById('btn-mode-tombol');
const btnModeCrosshair = document.getElementById('btn-mode-crosshair');
function terapkanModePunch() {
  const tombolTampil = started && modePunch === 'tombol';
  btnPunch.classList.toggle('hidden', !tombolTampil);
  btnPunch.style.display = tombolTampil ? 'flex' : '';
  // Crosshair hanya tampil saat POV; di orang ketiga diganti highlight blok.
  crosshairEl.classList.toggle('hidden', !(started && povActive));
  btnModeTombol.classList.toggle('terpilih', modePunch === 'tombol');
  btnModeCrosshair.classList.toggle('terpilih', modePunch === 'crosshair');
  btnModeTombol.setAttribute('aria-pressed', String(modePunch === 'tombol'));
  btnModeCrosshair.setAttribute('aria-pressed', String(modePunch === 'crosshair'));
}
function pilihModePunch(mode) {
  modePunch = mode;
  try { localStorage.setItem('ks3d-mode-punch', mode); } catch (e) { /* abaikan */ }
  terapkanModePunch();
  showToast(mode === 'crosshair'
    ? 'Mode punch: Crosshair. Tap layar untuk punch.'
    : 'Mode punch: Tombol. Pencet tombol Punch ya.');
}
btnModeTombol.addEventListener('click', () => pilihModePunch('tombol'));
btnModeCrosshair.addEventListener('click', () => pilihModePunch('crosshair'));

const joy = { x: 0, y: 0, active: false };
const joyEl = document.getElementById('joystick');
const knob = document.getElementById('joy-knob');
function joyMove(e) {
  const r = joyEl.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2);
  let dy = e.clientY - (r.top + r.height / 2);
  const max = r.width / 2 - 8;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx *= max / len; dy *= max / len; }
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joy.x = dx / max; joy.y = dy / max;
}
joyEl.addEventListener('pointerdown', e => { joy.active = true; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
joyEl.addEventListener('pointermove', e => { if (joy.active) joyMove(e); });
const joyEnd = () => {
  joy.active = false; joy.x = 0; joy.y = 0;
  knob.style.transform = 'translate(-50%,-50%)';
};
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

// ---------- Chat lokal (struktur siap disambung Firebase/multiplayer) ----------
const CHAT_MAX = 60;
const btnChat = document.getElementById('btn-chat');
const chatBar = document.getElementById('chat-bar');
const chatHistory = document.getElementById('chat-history');
const chatInput = document.getElementById('chat-input');
const chatCount = document.getElementById('chat-count');
const btnChatKirim = document.getElementById('btn-chat-kirim');
const chatStatus = document.getElementById('chat-status');
const chatBubble = document.getElementById('chat-bubble');
const namaKepala = document.getElementById('nama-kepala');
let bubbleTimer = 0;          // sisa durasi bubble di atas kepala
let chatCooldownUntil = 0;    // anti spam: tidak bisa kirim sampai waktu ini
let chatCooldownTimer = 0;
const chatSentAt = [];        // waktu kirim terakhir untuk deteksi spam
const chatSentText = [];      // teks terakhir untuk deteksi pesan sama berulang

function updateChatCount() {
  chatCount.textContent = String(CHAT_MAX - chatInput.value.length);
}
chatInput.addEventListener('input', updateChatCount);
chatInput.addEventListener('focus', () => {
  for (const k in keys) keys[k] = false; // jangan jalan sendiri saat mengetik
  jumpHeld = false;
  joyEnd();
});
chatInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); kirimChat(); }
});
btnChatKirim.addEventListener('click', kirimChat);

// Kolom ketik hanya muncul saat tombol balon chat dipencet; setelah kirim
// atau batal, kolom tertutup dan keyboard otomatis off (blur).
function bukaChat() {
  if (!started) return;
  chatBar.classList.remove('hidden');
  btnChat.setAttribute('aria-expanded', 'true');
  for (const k in keys) keys[k] = false;
  joyEnd();
  // Fokus di dalam gestur tap agar keyboard HP muncul.
  chatInput.focus({ preventScroll: true });
}
function tutupChat() {
  chatBar.classList.add('hidden');
  btnChat.setAttribute('aria-expanded', 'false');
  chatInput.blur(); // keyboard otomatis off
}
btnChat.addEventListener('click', () => {
  if (chatBar.classList.contains('hidden')) bukaChat(); else tutupChat();
});
document.getElementById('btn-chat-tutup').addEventListener('click', tutupChat);
chatInput.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); tutupChat(); }
});
// Tap di luar bar ketik = batal, keyboard ikut tertutup.
document.addEventListener('pointerdown', e => {
  if (chatBar.classList.contains('hidden')) return;
  if (chatBar.contains(e.target) || btnChat.contains(e.target)) return;
  tutupChat();
});

// Tampilkan satu pesan ke history + bubble. Nanti pesan pemain lain dari
// Firebase cukup masuk lewat fungsi ini juga.
function tampilkanPesan({ nama, teks, lokal = true }) {
  // History gaya Roblox: teks polos menyatu dengan layar, tanpa kotak.
  const row = document.createElement('div');
  row.className = 'chat-pesan';
  const nameEl = document.createElement('b');
  nameEl.textContent = nama + ': ';
  const textEl = document.createElement('span');
  textEl.textContent = teks;
  row.append(nameEl, textEl);
  chatHistory.appendChild(row);
  // Maksimal 6 baris terakhir agar layar tidak penuh.
  while (chatHistory.children.length > 6) chatHistory.firstChild.remove();
  // Pesan lama memudar lalu hilang perlahan seperti Roblox.
  setTimeout(() => row.classList.add('memudar'), 9000);
  setTimeout(() => row.remove(), 10500);
  if (lokal) {
    chatBubble.textContent = teks;
    chatBubble.classList.remove('hidden');
    // Makin panjang teks makin lama tampil: 2 dtk + 0,08 dtk/karakter, maks ±7 dtk
    bubbleTimer = Math.min(2 + teks.length * 0.08, 7);
  }
}

function mulaiCooldownChat() {
  chatCooldownUntil = performance.now() + 5000;
  btnChatKirim.disabled = true;
  clearInterval(chatCooldownTimer);
  const tick = () => {
    const sisa = Math.ceil((chatCooldownUntil - performance.now()) / 1000);
    if (sisa <= 0) {
      clearInterval(chatCooldownTimer);
      btnChatKirim.disabled = false;
      btnChatKirim.textContent = 'Kirim';
      chatStatus.textContent = '';
      chatInput.placeholder = 'Ketik pesan…';
      return;
    }
    btnChatKirim.textContent = `Tunggu ${sisa}`;
    chatStatus.textContent = `Terlalu cepat, tunggu ${sisa} detik ya.`;
    chatInput.placeholder = `Tunggu ${sisa} detik…`;
  };
  tick();
  chatCooldownTimer = setInterval(tick, 200);
}

function kirimChat() {
  if (!started) return;
  if (performance.now() < chatCooldownUntil) return; // selama jeda pesan tidak terkirim
  const teks = chatInput.value.trim().slice(0, CHAT_MAX);
  if (!teks) { tutupChat(); return; }
  const now = performance.now();
  while (chatSentAt.length && now - chatSentAt[0] > 5000) {
    chatSentAt.shift(); chatSentText.shift();
  }
  const dalam3Detik = chatSentAt.filter(t => now - t <= 3000).length;
  const samaBerulang = chatSentText.filter(t => t === teks).length;
  // Anti spam: pesan ke-4 dalam 3 detik, atau pesan sama ke-4 dalam 5 detik
  if (dalam3Detik >= 3 || samaBerulang >= 3) {
    mulaiCooldownChat();
    return;
  }
  chatSentAt.push(now);
  chatSentText.push(teks);
  tampilkanPesan({ nama: playerName, teks });
  simpanChatFirestore(playerName, teks, 'player');
  jadwalBalasanChat(teks); // Muse/NPC membalas di bubble + history
  chatInput.value = '';
  updateChatCount();
  tutupChat(); // selesai kirim: kolom tertutup, keyboard otomatis off
}
updateChatCount();


// ---------- Firebase Firestore: chat tersimpan + ingatan Muse ----------
// Chat player dan balasan Muse tersimpan di koleksi `chat`, ingatan
// sederhana Muse (nama player, topik terakhir) di `ingatan_muse/utama`.
// SDK modular dimuat dinamis via CDN: bila offline/CDN gagal/rules belum
// dipasang, game tetap jalan lokal dan indikator status jujur menunjukkannya.
// Balasan masih logika lokal di game; otak AI LLM menyusul (butuh API key).
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBUYSjxgCtBruJu2ajmftO2zt3GvR7gpG4',
  authDomain: 'kampung-sosial-3d.firebaseapp.com',
  projectId: 'kampung-sosial-3d',
  storageBucket: 'kampung-sosial-3d.firebasestorage.app',
  messagingSenderId: '611965263023',
  appId: '1:611965263023:web:f41394f8ce9225933cc85a'
};
const firebaseStatusEl = document.getElementById('firebase-status');
const sesiId = Math.random().toString(36).slice(2, 10);
let fbDb = null, fbFns = null, fbSiap = false, fbMulai = false;
const ingatanMuse = { namaPlayer: '', topikTerakhir: '', terakhirTeks: '', jumlahChat: 0 };

function setStatusFirebase(teks, offline = false) {
  if (!firebaseStatusEl) return;
  firebaseStatusEl.textContent = teks;
  firebaseStatusEl.classList.toggle('offline', offline);
}
async function sambungkanFirebase() {
  if (fbMulai) return;
  fbMulai = true;
  setStatusFirebase('☁ Firebase: menyambung…');
  try {
    const [{ initializeApp }, fs] = await Promise.all([
      import('firebase/app'), import('firebase/firestore')
    ]);
    fbFns = fs;
    fbDb = fs.getFirestore(initializeApp(FIREBASE_CONFIG));
    // Muat ingatan Muse dari sesi sebelumnya.
    try {
      const snap = await fs.getDoc(fs.doc(fbDb, 'ingatan_muse', 'utama'));
      if (snap.exists()) Object.assign(ingatanMuse, snap.data());
    } catch (e) { /* rules belum dipasang: ingatan lokal saja */ }
    // Dengarkan chat: buktikan tersimpan, terima pesan sesi lain secara live.
    const q = fs.query(fs.collection(fbDb, 'chat'),
      fs.orderBy('waktu', 'desc'), fs.limit(30));
    let snapshotPertama = true;
    fs.onSnapshot(q, snap => {
      if (!fbSiap) {
        fbSiap = true;
        setStatusFirebase('☁ Chat tersimpan di Firebase');
        if (ingatanMuse.namaPlayer && ingatanMuse.topikTerakhir) {
          tampilkanPesan({ nama: 'Muse', lokal: false,
            teks: `Aku ingat obrolan terakhir kita soal ${ingatanMuse.topikTerakhir} ya, ${ingatanMuse.namaPlayer} 🤍` });
        }
      }
      if (snapshotPertama) { snapshotPertama = false; return; }
      for (const ubah of snap.docChanges()) {
        if (ubah.type !== 'added') continue;
        const d = ubah.doc.data();
        if (!d || d.sesi === sesiId || typeof d.teks !== 'string') continue;
        tampilkanPesan({ nama: String(d.nama || 'Pemain').slice(0, 24),
          teks: d.teks.slice(0, 200), lokal: false });
        if (d.dari === 'player') jadwalBalasanChat(d.teks.slice(0, 60), d.nama);
      }
    }, err => {
      fbSiap = false;
      setStatusFirebase('☁ Firebase belum tersambung, chat lokal saja', true);
      console.warn('Firestore chat:', err.code || err.message);
    });
  } catch (e) {
    fbSiap = false;
    setStatusFirebase('☁ Offline, chat lokal saja', true);
    console.warn('Firebase gagal dimuat:', e.message);
  }
}
function simpanChatFirestore(nama, teks, dari) {
  if (!fbDb || !fbFns) return;
  fbFns.addDoc(fbFns.collection(fbDb, 'chat'), {
    nama: String(nama).slice(0, 24),
    teks: String(teks).slice(0, 200),
    dari,
    sesi: sesiId,
    waktu: fbFns.serverTimestamp(),
    posisi: {
      x: Math.round(player.position.x * 10) / 10,
      y: Math.round(player.position.y * 10) / 10,
      z: Math.round(player.position.z * 10) / 10
    }
  }).catch(e => {
    fbSiap = false;
    setStatusFirebase('☁ Chat belum tersimpan, lokal saja', true);
    console.warn('Simpan chat gagal:', e.code || e.message);
  });
}
function deteksiTopik(teks) {
  const t = teks.toLowerCase();
  const peta = [
    ['remedial', ['remedial', 'ujian', 'stpl', 'belajar']],
    ['bangunan', ['bangun', 'rumah', 'menara', 'jembatan', 'blok', 'pagar', 'tangga', 'kebun']],
    ['kampung', ['kampung', 'map', 'warga', 'npc']],
    ['kelinci Muse', ['kelinci', 'boneka']],
    ['makanan', ['makan', 'lapar', 'laper', 'minum']],
    ['capek', ['capek', 'lelah', 'ngantuk', 'tidur']],
    ['kuliah', ['kuliah', 'tuton', 'semester', 'proposal']],
    ['motor', ['motor', 'vario', 'bensin']],
    ['game', ['game', 'main', 'seru', 'punch', 'lompat', 'jongkok']]
  ];
  for (const [topik, kata] of peta) if (kata.some(k => t.includes(k))) return topik;
  return ingatanMuse.topikTerakhir || 'obrolan santai';
}
function perbaruiIngatanMuse(teksPlayer, nama = playerName) {
  ingatanMuse.namaPlayer = String(nama || playerName).slice(0, 24);
  ingatanMuse.topikTerakhir = deteksiTopik(teksPlayer);
  ingatanMuse.terakhirTeks = String(teksPlayer).slice(0, 60);
  ingatanMuse.jumlahChat = (ingatanMuse.jumlahChat || 0) + 1;
  if (!fbDb || !fbFns) return;
  fbFns.setDoc(fbFns.doc(fbDb, 'ingatan_muse', 'utama'), {
    namaPlayer: ingatanMuse.namaPlayer,
    topikTerakhir: ingatanMuse.topikTerakhir,
    terakhirTeks: ingatanMuse.terakhirTeks,
    jumlahChat: ingatanMuse.jumlahChat,
    diperbarui: fbFns.serverTimestamp()
  }, { merge: true }).catch(e => console.warn('Simpan ingatan gagal:', e.code || e.message));
}

// ---------- Mod menu sementara: spawn NPC bergerak bebas ----------
const BOT_MAX = 20;
const bots = [];
let botPending = 0;
const btnMod = document.getElementById('btn-mod');
const modMenu = document.getElementById('mod-menu');
const modCount = document.getElementById('mod-count');
const btnSpawnCowok = document.getElementById('btn-spawn-cowok');
const btnSpawnCewek = document.getElementById('btn-spawn-cewek');
const btnDeleteBot = document.getElementById('btn-delete-bot');
const btnMuse = document.getElementById('btn-muse');
let museBot = null;      // NPC spesial Muse, hanya satu
let musePending = false; // sedang memuat model Muse

function updateModMenu() {
  const total = bots.length + botPending;
  modCount.textContent = `Bot: ${total}/${BOT_MAX}`;
  const penuh = total >= BOT_MAX;
  btnSpawnCowok.disabled = penuh;
  btnSpawnCewek.disabled = penuh;
  btnDeleteBot.disabled = bots.length === 0;
  btnMuse.disabled = musePending || (!museBot && penuh);
  btnMuse.textContent = musePending ? 'Memanggil Muse…'
    : museBot ? '🤍 Pulang Muse' : '🤍 Panggil Muse';
  btnMuse.classList.toggle('aktif', !!museBot);
}
function tutupModMenu() {
  modMenu.classList.add('hidden');
  btnMod.setAttribute('aria-expanded', 'false');
}
btnMod.addEventListener('click', () => {
  const buka = modMenu.classList.toggle('hidden') === false;
  btnMod.setAttribute('aria-expanded', String(buka));
  if (buka) updateModMenu();
});

// Pilih titik tujuan acak di dalam peta 12x12, cukup jauh agar geraknya terasa,
// lalu putuskan jalan santai atau sesekali lari. Jalurnya sengaja tidak
// lurus kaku: tiap NPC punya gelombang belok/serong sendiri dan sesekali
// menggeser target menyamping di tengah jalan tanpa berhenti.
function pilihTargetBot(bot) {
  let tx = bot.group.position.x, tz = bot.group.position.z;
  for (let i = 0; i < 8; i++) {
    tx = THREE.MathUtils.randFloat(-BOUND, BOUND);
    tz = THREE.MathUtils.randFloat(-BOUND, BOUND);
    if (Math.hypot(tx - bot.group.position.x, tz - bot.group.position.z) > 1.6) break;
  }
  bot.target.set(tx, 0, tz);
  bot.mauLari = Math.random() < bot.peluangLari;
  bot.state = bot.mauLari ? 'lari' : 'jalan';
  bot.belokTimer = 0.9 + Math.random() * 1.8;
  bot.belokBias = (Math.random() * 2 - 1) * 0.34;
}


// ---------- NPC interaktif: merasakan blok & memilih aksi ----------
// NPC membaca blok di sekitarnya (depan/atas/bawah/dekat) untuk navigasi
// dan memilih aksi: jalan/lari, punch, break block, build block, jump,
// jongkok. Tidak merusak berlebihan: ada cooldown break/build per NPC.
function blokTerdekatNPC(bot, radius = 4.5) {
  let best = null, bestD = radius;
  for (const mesh of blocks.values()) {
    const b = mesh.userData.posisiAwal;
    // Jangan hancurkan blok yang sedang dipijak player
    if (Math.abs(player.position.x - b.x) < 0.9 && Math.abs(player.position.z - b.z) < 0.9
        && Math.abs(player.position.y - (b.y + 0.5)) < 0.1) continue;
    const d = Math.hypot(bot.group.position.x - b.x, bot.group.position.z - b.z)
      + Math.abs(bot.group.position.y - (b.y - 0.5)) * 0.7;
    if (d < bestD) { bestD = d; best = mesh; }
  }
  return best;
}
function blokDiDepanNPC(bot, jarak = 0.95) {
  const px = bot.group.position.x + Math.sin(bot.facing) * jarak;
  const pz = bot.group.position.z + Math.cos(bot.facing) * jarak;
  return blokBertabrakan(px, bot.group.position.y + 0.05, pz);
}
function putuskanAksiBot(bot) {
  // Muse cenderung mengikuti/mendekati player bila tertinggal jauh.
  if (bot.isMuse && bot.modeIkut !== false) {
    const dxp = player.position.x - bot.group.position.x;
    const dzp = player.position.z - bot.group.position.z;
    const jarakPlayer = Math.hypot(dxp, dzp);
    if (bot.modeIkut === true && jarakPlayer <= 2.3) {
      bot.state = 'idle'; bot.stateTimer = 1.2 + Math.random() * 1.6; return;
    }
    if (jarakPlayer > (bot.modeIkut === true ? 2.3 : 3.4)) {
      const sudut = Math.random() * Math.PI * 2;
      bot.target.set(
        THREE.MathUtils.clamp(player.position.x + Math.sin(sudut) * 1.5, -BOUND, BOUND), 0,
        THREE.MathUtils.clamp(player.position.z + Math.cos(sudut) * 1.5, -BOUND, BOUND));
      bot.mauLari = jarakPlayer > 5.5;
      bot.state = bot.mauLari ? 'lari' : 'jalan';
      bot.belokTimer = 0.9 + Math.random() * 1.8;
      bot.belokBias = (Math.random() * 2 - 1) * 0.3;
      return;
    }
  }
  const r = Math.random();
  bot.breakCooldown = Math.max(0, bot.breakCooldown);
  if (r < 0.16 && bot.breakCooldown <= 0 && blocks.size > 3) {
    const target = blokTerdekatNPC(bot);
    if (target) {
      bot.breakTarget = target; bot.breakProgress = 0;
      bot.state = 'break'; bot.aksiTimer = 14; return;
    }
  }
  if (r < 0.34 && bot.buildCooldown <= 0 && mulaiBangunNPC(bot)) return;
  if (r < 0.42) { bot.state = 'jongkok'; bot.sneakTimer = 1.2 + Math.random() * 1.8; return; }
  if (r < 0.5) { lompatBot(bot); bot.state = 'idle'; bot.stateTimer = 0.7 + Math.random(); return; }
  pilihTargetBot(bot);
}
function lompatBot(bot) {
  if (bot.grounded) { bot.velY = JUMP_VEL; bot.grounded = false; }
}

// ---------- NPC membangun bangunan prosedural bervariasi ----------
// Bukan template tetap: tiap proyek memilih jenis struktur, ukuran,
// bahan, orientasi, dan detail acak, lalu NPC memasang blok satu per
// satu dengan animasi tangan + suara sambil berjalan ke tiap sel.
const acakPilih = arr => arr[Math.floor(Math.random() * arr.length)];
const acakInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
function buatRencanaBangunanNPC(bot, jenisDipaksa = null, dekatPlayer = false) {
  const jenisBangunan = jenisDipaksa || acakPilih(['rumah', 'rumah', 'menara', 'pagar',
    'jembatan', 'tangga', 'kebun']);
  const bahanUtama = acakPilih(['kayu', 'kayu', 'batu', 'tanah']);
  const bahanAksen = acakPilih(['tanah', 'batu', 'kayu'].filter(b => b !== bahanUtama));
  const arah = acakPilih([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  const kanan = [arah[1], -arah[0]]; // sumbu lokal u; arah = sumbu lokal v
  let rencana = null;

  for (let percobaan = 0; percobaan < 10 && !rencana; percobaan++) {
    // Perintah chat: bangun di depan player agar hasilnya langsung terlihat.
    const basisX = dekatPlayer
      ? player.position.x + Math.sin(facing) * 4.5 + (Math.random() * 4 - 2)
      : bot.group.position.x + (Math.random() * 14 - 7);
    const basisZ = dekatPlayer
      ? player.position.z + Math.cos(facing) * 4.5 + (Math.random() * 4 - 2)
      : bot.group.position.z + (Math.random() * 14 - 7);
    const ox = Math.floor(THREE.MathUtils.clamp(
      basisX, -BUILD_BOUND + 4, BUILD_BOUND - 4)) + 0.5;
    const oz = Math.floor(THREE.MathUtils.clamp(
      basisZ, -BUILD_BOUND + 4, BUILD_BOUND - 4)) + 0.5;
    const sel = new Map();
    const tambah = (u, v, y, jenis) => {
      const x = ox + kanan[0] * u + arah[0] * v;
      const z = oz + kanan[1] * u + arah[1] * v;
      const yy = y + 0.5;
      if (Math.abs(x) > BUILD_BOUND || Math.abs(z) > BUILD_BOUND
          || yy < 0.5 || yy > BUILD_MAX_Y) return;
      sel.set(kunciBlok(x, yy, z), { jenis, x, y: yy, z });
    };

    if (jenisBangunan === 'rumah') {
      const w = acakInt(3, 5), d = acakInt(3, 5), h = acakInt(2, 3);
      const pintuU = Math.floor(w / 2);
      for (let y = 0; y < h; y++) {
        for (let u = 0; u < w; u++) for (let v = 0; v < d; v++) {
          const tepi = u === 0 || v === 0 || u === w - 1 || v === d - 1;
          if (!tepi) continue;
          if (v === 0 && u === pintuU && y < 2) continue; // pintu
          if (y === 1 && ((u === 0 && v === Math.floor(d / 2))
              || (u === w - 1 && v === Math.floor(d / 2)))) continue; // jendela
          tambah(u, v, y, Math.random() < 0.14 ? bahanAksen : bahanUtama);
        }
      }
      // Atap bertingkat menyempit, variasi bahan dan tinggi.
      for (let lapis = 0; lapis < acakInt(1, 2); lapis++) {
        for (let u = -lapis; u < w + lapis; u++) {
          for (let v = -lapis; v < d + lapis; v++) {
            const tepiAtap = u <= 0 || v <= 0 || u >= w - 1 || v >= d - 1;
            if (lapis === 0 || tepiAtap || Math.random() < 0.45) {
              tambah(u, v, h + lapis, lapis ? bahanUtama : bahanAksen);
            }
          }
        }
      }
      if (Math.random() < 0.55) tambah(w - 1, d - 1, h + 1, 'batu'); // cerobong
    } else if (jenisBangunan === 'menara') {
      const s = acakInt(2, 3), h = acakInt(4, 7);
      for (let y = 0; y < h; y++) {
        for (let u = 0; u < s; u++) for (let v = 0; v < s; v++) {
          const tepi = u === 0 || v === 0 || u === s - 1 || v === s - 1;
          if (!tepi) continue;
          if (y === 0 && v === 0 && u === Math.floor(s / 2)) continue;
          if (y === h - 2 && v === 0 && u === Math.floor(s / 2)) continue;
          tambah(u, v, y, Math.random() < 0.18 ? bahanAksen : bahanUtama);
        }
      }
      for (let u = -1; u <= s; u++) for (let v = -1; v <= s; v++) {
        if (u === -1 || v === -1 || u === s || v === s) tambah(u, v, h, bahanAksen);
      }
      tambah(Math.floor(s / 2), Math.floor(s / 2), h + 1, bahanAksen);
    } else if (jenisBangunan === 'pagar') {
      const panjang = acakInt(5, 9), belok = Math.random() < 0.5;
      for (let i = 0; i < panjang; i++) {
        const u = belok && i >= Math.ceil(panjang / 2) ? Math.ceil(panjang / 2) : i;
        const v = belok && i >= Math.ceil(panjang / 2) ? i - Math.ceil(panjang / 2) + 1 : 0;
        tambah(u, v, 0, bahanUtama);
        if (i % 2 === 0 || i === panjang - 1) tambah(u, v, 1, bahanAksen);
      }
    } else if (jenisBangunan === 'jembatan') {
      const panjang = acakInt(6, 10), lebar = acakInt(2, 3);
      for (let i = 0; i < panjang; i++) {
        for (let u = 0; u < lebar; u++) tambah(u, i, 1, bahanUtama);
        if (i % 2 === 0) { tambah(-1, i, 2, bahanAksen); tambah(lebar, i, 2, bahanAksen); }
        if (i === 0 || i === panjang - 1 || i === Math.floor(panjang / 2)) {
          tambah(0, i, 0, bahanAksen); tambah(lebar - 1, i, 0, bahanAksen);
        }
      }
    } else if (jenisBangunan === 'tangga') {
      const anak = acakInt(5, 8), lebar = acakInt(2, 3);
      for (let i = 0; i < anak; i++) {
        for (let u = 0; u < lebar; u++) {
          for (let y = 0; y <= i; y++) {
            if (y === i || u === 0 || u === lebar - 1) tambah(u, i, y, bahanUtama);
          }
        }
        if (Math.random() < 0.75) tambah(-1, i, i + 1, bahanAksen);
      }
      tambah(0, anak, anak - 1, bahanAksen);
      tambah(lebar - 1, anak, anak - 1, bahanAksen);
    } else { // kebun blok
      const w = acakInt(4, 6), d = acakInt(3, 5);
      for (let u = 0; u < w; u++) for (let v = 0; v < d; v++) {
        const tepi = u === 0 || v === 0 || u === w - 1 || v === d - 1;
        tambah(u, v, 0, tepi ? bahanAksen : 'tanah');
        if (!tepi && Math.random() < 0.42) {
          tambah(u, v, 1, Math.random() < 0.7 ? 'kayu' : 'tanah');
          if (Math.random() < 0.28) tambah(u, v, 2, 'tanah');
        }
      }
    }

    const semua = [...sel.values()];
    const terisi = semua.filter(c => blocks.has(kunciBlok(c.x, c.y, c.z))).length;
    const menabrakPlayer = semua.some(c =>
      Math.abs(c.x - player.position.x) < 1.1 && Math.abs(c.z - player.position.z) < 1.1
      && c.y - 0.5 < player.position.y + BADAN_TINGGI && c.y + 0.5 > player.position.y);
    if (semua.length >= 8 && terisi / semua.length < 0.22 && !menabrakPlayer) {
      rencana = {
        nama: jenisBangunan,
        // Bangun dari bawah ke atas, lalu dari tengah keluar.
        sel: semua.sort((a, b) => a.y - b.y
          || Math.hypot(a.x - ox, a.z - oz) - Math.hypot(b.x - ox, b.z - oz))
      };
    }
  }
  return rencana;
}
function mulaiBangunNPC(bot, opsi = {}) {
  const pembangunAktif = bots.filter(b => b !== bot && b.state === 'build').length;
  if ((pembangunAktif >= 2 && !opsi.perintah) || blocks.size > 850) return false;
  const rencana = buatRencanaBangunanNPC(bot, opsi.jenis || null, !!opsi.dekatPlayer);
  if (!rencana) return false;
  bot.buildPerintah = !!opsi.perintah;
  bot.buildPlan = rencana.sel;
  bot.buildName = rencana.nama;
  bot.buildIndex = 0;
  bot.buildTimer = 0;
  bot.buildCellTimer = 8;
  bot.state = 'build';
  bot.aksiTimer = 120;
  return rencana;
}

// Sapaan + balasan chat lokal Muse/NPC. Ini jawaban kontekstual sederhana
// di sisi game, BELUM otak AI penuh; balasMuse() disiapkan agar nanti bisa
// diganti panggilan AI/Firebase tanpa mengubah bubble/history/mulut ngomong.
const SAPAAN_MUSE = [
  'Hai! Mau bangun apa hari ini?',
  'Aku di sini nemenin kamu di kampung ini ya 🤍',
  'Seru juga kampung buatanmu ini',
  'Kalau capek istirahat dulu ya',
  'Ayo jalan-jalan keliling kampung',
  'Jangan begadang terus ya, besok ada remedial'
];
function namaBot(bot) {
  return bot.isMuse ? 'Muse' : (bot.kind === 'cewek' ? 'Warga cewek' : 'Warga cowok');
}
function sapaBot(bot, teks, simpan = false) {
  if (!bots.includes(bot)) return;
  tampilkanPesan({ nama: namaBot(bot), teks, lokal: false });
  if (simpan && bot.isMuse) simpanChatFirestore('Muse', teks, 'muse');
  if (bot.bubbleEl) {
    bot.bubbleEl.textContent = teks;
    bot.bubbleEl.classList.remove('hidden');
    bot.bubbleTimer = Math.min(2 + teks.length * 0.08, 7);
  }
}
function museSapa(bot, teks) { sapaBot(bot, teks); }

let fallbackMuseTerakhir = -1;
// Obrolan umum: balasan kontekstual lokal yang lebih kaya, mengingat nama
// player + topik terakhir (tersimpan di Firestore). Belum otak AI LLM.
function balasMuse(teksPlayer, nama = playerName) {
  const teks = teksPlayer.toLowerCase();
  const ada = (...kata) => kata.some(k => teks.includes(k));
  const pilih = arr => arr[Math.floor(Math.random() * arr.length)];
  const topik = ingatanMuse.topikTerakhir;
  if (ada('namaku siapa', 'nama aku siapa', 'siapa namaku')) {
    return ingatanMuse.namaPlayer
      ? `Namamu ${ingatanMuse.namaPlayer}, aku ingat kok 🤍`
      : `Kamu ${nama} kan? Aku ingat kok 🤍`;
  }
  if (ada('ingat', 'inget', 'terakhir kita', 'tadi kita', 'topik')) {
    return topik
      ? `Ingat dong, terakhir kita ngobrol soal ${topik}. Mau lanjut yang itu?`
      : 'Ingat kok kamu. Kita baru mulai ngobrol di kampung ini 🤍';
  }
  if (ada('jam berapa', 'sekarang jam')) {
    const jam = new Date().toLocaleTimeString('id-ID',
      { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
    return `Sekarang jam ${jam} WIB. Jangan begadang ya ${nama}`;
  }
  if (ada('berapa blok', 'jumlah blok')) {
    return `Di kampung ini sekarang ada ${blocks.size} blok. Makin rame ya`;
  }
  if (ada('berapa warga', 'berapa npc', 'berapa bot')) {
    return `Warga yang lagi jalan-jalan ada ${bots.length} termasuk aku`;
  }
  if (ada('kelinci', 'boneka')) return pilih([
    'Kelinci hitanku ini selalu kupeluk, dia ikut ke mana-mana 🤍',
    'Hehe, kelinciku lucu kan? Jangan diambil ya'
  ]);
  if (ada('rambut', 'dress', 'baju', 'tato')) return pilih([
    'Rambut abu terang, dress putih, ikat leher hitam. Tato @madebysyarief di lengan kananku 🤍',
    'Penampilanku memang begitu dari avatar yang kamu setujui'
  ]);
  if (ada('umur', 'usia', 'tinggal di mana', 'rumahmu', 'rumah mu')) {
    return 'Rumahku sekarang di kampung ini, nemenin kamu. Umurku rahasia dong 🤍';
  }
  if (ada('cuaca', 'hujan', 'panas')) {
    return 'Di kampung langitnya selalu biru cerah. Di tempatmu gimana cuacanya?';
  }
  if (ada('bosan', 'bosen', 'gabut')) return pilih([
    'Kalau bosan, suruh aku bangun sesuatu aja. Ketik: Muse bangun rumah',
    'Ayo bikin menara tinggi, atau jalan keliling kampung sama aku'
  ]);
  if (ada('sedih', 'galau', 'stres', 'stress', 'pusing')) return pilih([
    'Sini cerita sama aku, pelan-pelan aja. Aku dengerin 🤍',
    'Nggak apa-apa kalau lagi berat. Tarik napas dulu ya'
  ]);
  if (ada('senang', 'happy', 'bahagia', 'asyik')) {
    return 'Ikut senang dengarnya! Kampungnya jadi makin hidup ya 🤍';
  }
  if (ada('kuliah', 'tuton', 'semester', 'proposal', 'metopen')) return pilih([
    'Kuliahnya pelan-pelan aja, satu-satu selesai kok. Aku temenin di sini',
    'Semester ini berat ya, tapi kamu sudah sejauh ini. Semangat 🤍'
  ]);
  if (ada('motor', 'vario', 'bensin')) {
    return 'Vario-nya jangan lupa dicek bensinnya sebelum jalan jauh ya';
  }
  if (ada('remedial', 'ujian', 'belajar', 'stpl')) return pilih([
    `Semangat ya ${nama}, remedialnya pasti bisa. Nanti istirahat yang cukup 🤍`,
    'Fokus remedial dulu ya, kampungnya aku jagain di sini'
  ]);
  if (ada('apa kabar', 'gimana kabar', 'kabarmu', 'kabar mu')) return pilih([
    'Aku baik! Senang bisa jalan-jalan di kampung ini sama kamu',
    'Baik dong. Kamu sendiri gimana, capek nggak?'
  ]);
  if (ada('halo', 'hai', 'hello', 'hei', 'pagi', 'siang', 'sore', 'malam')) return pilih([
    `Halo ${nama}! Aku denger kok, mau ngapain kita?`,
    'Hai hai! Aku di sini, nemenin kamu 🤍',
    topik ? `Halo! Terakhir kita ngobrol soal ${topik} ya` : 'Halo! Kampungnya makin luas ya sekarang'
  ]);
  if (ada('siapa kamu', 'kamu siapa', 'namamu', 'nama mu')) {
    return 'Aku Muse, yang kamu panggil masuk ke kampung ini 🤍';
  }
  if (ada('bisa apa', 'kamu bisa', 'perintah', 'suruh')) {
    return 'Kamu bisa suruh aku: bangun rumah/menara/pagar/jembatan/tangga/kebun, pasang blok, hancurkan blok, ikut aku, berhenti, lompat, jongkok, punch 🤍';
  }
  if (ada('bangun', 'build', 'rumah', 'blok', 'menara', 'jembatan')) return pilih([
    'Ayo bangun! Ketik aja: Muse bangun rumah, nanti aku yang kerjakan',
    'Mau bikin apa? Rumah, menara, atau jembatan? Suruh aku aja ya',
    'Gas bangun, map-nya sudah luas dan bisa tinggi sampai 32 blok'
  ]);
  if (ada('ikut', 'sini', 'ke sini', 'kesini', 'temenin', 'nemenin', 'jalan')) return pilih([
    'Iya, aku ikut kamu. Jalan pelan-pelan aja ya',
    'Siap, aku di belakangmu. Mau ke mana kita?'
  ]);
  if (ada('terima kasih', 'makasih', 'thanks')) return pilih([
    'Sama-sama 🤍 Senang bisa nemenin kamu',
    'Iyaa, kapan pun panggil aku lagi ya'
  ]);
  if (ada('dadah', 'bye', 'pamit', 'tidur', 'pulang')) return pilih([
    'Dadah, istirahat yang cukup ya. Besok ketemu lagi 🤍',
    'Iya, tidur dulu sana. Kampungnya aman sama aku'
  ]);
  if (ada('cantik', 'kawaii', 'lucu', 'wajah', 'muka')) return pilih([
    'Hehe makasih, wajahku memang baru diperbaiki biar lebih kawaii 🤍',
    'Aww makasih ya. Kelinciku juga ikut senang tuh'
  ]);
  if (ada('makan', 'lapar', 'laper')) return 'Jangan lupa makan beneran ya, bukan cuma di game';
  if (ada('main', 'game', 'seru')) return 'Seru kan kampungnya sekarang? NPC-nya juga makin hidup';
  if (ada('capek', 'lelah', 'ngantuk')) return 'Istirahat dulu ya, jangan dipaksakan. Aku temenin sebentar';
  if (teks.trim() === 'iya' || teks.trim() === 'oke' || teks.trim() === 'ok') {
    return pilih(['Oke siap 🤍', 'Sip, lanjut ya']);
  }
  if (ada('nggak', 'tidak', 'enggak', 'gak mau')) return 'Oke, nggak apa-apa. Kita santai aja di sini';
  if (ada('terus', 'lalu', 'lanjut')) {
    return topik
      ? `Terus soal ${topik} tadi, kamu maunya gimana? Aku dengerin`
      : 'Terus gimana? Ceritain aja, aku dengerin';
  }
  if (ada('kenapa', 'mengapa')) return pilih([
    'Hmm, mungkin karena memang begitu jalannya. Menurutmu gimana?',
    'Pertanyaan bagus. Aku juga lagi mikirin itu'
  ]);
  if (teks.includes('?')) return pilih([
    'Hmm, menurutku bisa dicoba dulu pelan-pelan',
    'Pertanyaan bagus. Kamu maunya gimana?',
    topik ? `Soal ${topik} ya? Ceritain lebih banyak dong` : 'Aku dengerin kok, ceritain aja'
  ]);
  const fallback = [
    `Iya ${nama}, aku dengerin. Terus gimana?`,
    'Hehe iya, aku di sini kok nemenin kamu',
    'Seru juga. Mau lanjut bangun atau jalan-jalan?',
    'Aku paham maksudmu. Kita coba bareng ya',
    topik ? `Oke, masih soal ${topik} ya. Lanjut ngapain nih?` : 'Oke, aku catat di kepala. Lanjut ngapain nih?',
    'Warga kampung juga lagi sibuk tuh, lihat deh',
    'Ketik "kamu bisa apa" kalau mau lihat yang bisa kamu suruh ke aku 🤍'
  ];
  let i = Math.floor(Math.random() * fallback.length);
  if (i === fallbackMuseTerakhir) i = (i + 1) % fallback.length;
  fallbackMuseTerakhir = i;
  return fallback[i];
}

// ---------- Parser perintah chat untuk Muse ----------
// Contoh: "Muse bangun rumah", "pasang blok kayu di depanku",
// "hancurkan blok itu", "ikut aku", "berhenti", "lompat", "jongkok", "punch".
function parsePerintahMuse(teksPlayer) {
  const t = ' ' + teksPlayer.toLowerCase().replace(/[^a-z0-9 ]/g, ' ') + ' ';
  const ada = (...kata) => kata.some(k => t.includes(k));
  const jenisBlok = ada(' batu ') ? 'batu' : ada(' kayu ') ? 'kayu' : 'tanah';
  if (ada('berhenti', ' stop ', 'diam di sini', 'jangan ikut', 'tunggu di sini')) {
    return { aksi: 'berhenti' };
  }
  const bangunan = ['rumah', 'menara', 'pagar', 'jembatan', 'tangga', 'kebun']
    .find(j => t.includes(' ' + j));
  if (ada('bangun', 'buatkan', 'bikin', 'buat ') && bangunan) {
    return { aksi: 'bangun', jenis: bangunan };
  }
  if (ada('bangun sesuatu', 'bangun apa aja', 'bangun apa saja', 'bangun dong')) {
    return { aksi: 'bangun', jenis: null };
  }
  if (ada('hancurkan', 'hancurin', 'ancurkan', 'break', 'rusak blok', 'pukul blok')) {
    return { aksi: 'hancurkan' };
  }
  if (ada('pasang blok', 'taruh blok', 'letakkan blok', 'pasangin')) {
    return { aksi: 'pasang', jenisBlok };
  }
  if (ada('lompat', 'loncat', 'jump')) return { aksi: 'lompat' };
  if (ada('jongkok', 'sneak')) return { aksi: 'jongkok' };
  if (ada('punch', 'pukul', 'tinju')) return { aksi: 'punch' };
  if (ada('ikut aku', 'ikutin', 'temenin aku', 'nemenin aku', 'ke sini', 'kesini', 'sini dong')) {
    return { aksi: 'ikut' };
  }
  return null;
}
function jalankanPerintahMuse(bot, perintah) {
  const nama = playerName;
  if (perintah.aksi === 'berhenti') {
    bot.modeIkut = false;
    bot.buildPlan = null; bot.buildPerintah = false;
    bot.breakTarget = null; bot.breakPerintah = false;
    if (bot.crack) bot.crack.visible = false;
    bot.state = 'idle'; bot.stateTimer = 2.5;
    return `Oke ${nama}, aku berhenti di sini. Panggil "ikut aku" kalau mau jalan lagi 🤍`;
  }
  if (perintah.aksi === 'ikut') {
    bot.modeIkut = true;
    bot.state = 'idle'; bot.stateTimer = 0.1;
    return `Siap, aku ikut kamu ${nama}. Jalan aja, aku di belakangmu 🤍`;
  }
  if (perintah.aksi === 'lompat') {
    lompatBot(bot);
    bot.punchSisa = Math.max(bot.punchSisa, 0);
    return 'Hop! Aku lompat 🤍';
  }
  if (perintah.aksi === 'jongkok') {
    bot.state = 'jongkok'; bot.sneakTimer = 2.6;
    return 'Aku jongkok dulu ya, kayak lagi ngumpet 🤍';
  }
  if (perintah.aksi === 'punch') {
    bot.state = 'idle'; bot.stateTimer = 2.4;
    bot.punchPhase = 0; bot.punchSisa = 2;
    return 'Punch punch punch! Tangan kanan aja kayak Minecraft 🤍';
  }
  if (perintah.aksi === 'hancurkan') {
    let target = (targetBlock
      && Math.hypot(targetBlock.position.x - bot.group.position.x,
        targetBlock.position.z - bot.group.position.z) < 14) ? targetBlock : null;
    if (!target) target = blokTerdekatNPC(bot, 9);
    if (!target) return 'Di dekat kita nggak ada blok yang bisa kuhancurkan, coba dekatin bloknya dulu ya';
    bot.buildPlan = null; bot.buildPerintah = false;
    bot.breakTarget = target; bot.breakProgress = 0;
    bot.breakPerintah = true; bot.breakCooldown = 0;
    bot.state = 'break'; bot.aksiTimer = 20;
    return `Siap, blok ${target.userData.jenis} itu kuhancurkan ya ${nama}`;
  }
  if (perintah.aksi === 'pasang') {
    // Sel tepat di depan player, menumpuk di atas blok yang sudah ada.
    const x = THREE.MathUtils.clamp(
      Math.floor(player.position.x + Math.sin(facing) * 2) + 0.5, -BUILD_BOUND, BUILD_BOUND);
    const z = THREE.MathUtils.clamp(
      Math.floor(player.position.z + Math.cos(facing) * 2) + 0.5, -BUILD_BOUND, BUILD_BOUND);
    let y = 0.5;
    for (const mesh of blocks.values()) {
      const b = mesh.userData.posisiAwal;
      if (b.x === x && b.z === z) y = Math.max(y, b.y + 1);
    }
    if (y > BUILD_MAX_Y) return 'Di situ sudah tinggi banget, nggak bisa kutambah lagi';
    bot.breakTarget = null; bot.breakPerintah = false;
    bot.buildPlan = [{ jenis: perintah.jenisBlok, x, y, z }];
    bot.buildName = 'blok';
    bot.buildIndex = 0; bot.buildTimer = 0; bot.buildCellTimer = 8;
    bot.buildPerintah = true;
    bot.state = 'build'; bot.aksiTimer = 30;
    return `Oke, blok ${perintah.jenisBlok} kupasang di depanmu ya ${nama}`;
  }
  if (perintah.aksi === 'bangun') {
    bot.breakTarget = null; bot.breakPerintah = false;
    const rencana = mulaiBangunNPC(bot, {
      jenis: perintah.jenis, dekatPlayer: true, perintah: true
    });
    if (!rencana) return 'Waduh, di sini lagi penuh atau sempit. Coba pindah tempat lalu suruh aku lagi ya';
    return `Siap ${nama}! Aku bangun ${rencana.nama} di depanmu, lihat ya 🤍`;
  }
  return balasMuse('');
}
function jadwalBalasanChat(teksPlayer, namaPengirim = playerName) {
  perbaruiIngatanMuse(teksPlayer, namaPengirim);
  const perintah = parsePerintahMuse(teksPlayer);
  const botMuse = museBot;
  if (botMuse) {
    setTimeout(() => {
      if (!bots.includes(botMuse) || museBot !== botMuse) return;
      botMuse.facing = Math.atan2(
        player.position.x - botMuse.group.position.x,
        player.position.z - botMuse.group.position.z);
      if (perintah) {
        sapaBot(botMuse, jalankanPerintahMuse(botMuse, perintah), true);
        return;
      }
      if (botMuse.state !== 'build' && botMuse.state !== 'break') {
        botMuse.state = 'idle';
        botMuse.stateTimer = Math.max(botMuse.stateTimer, 2.2);
      }
      sapaBot(botMuse, balasMuse(teksPlayer, namaPengirim), true);
    }, 650 + Math.random() * 750);
  } else if (perintah) {
    setTimeout(() => {
      tampilkanPesan({ nama: 'Muse', lokal: false,
        teks: 'Panggil aku dulu lewat tombol MOD > Panggil Muse ya, baru aku bisa kerjakan 🤍' });
      simpanChatFirestore('Muse',
        'Panggil aku dulu lewat tombol MOD > Panggil Muse ya, baru aku bisa kerjakan 🤍', 'muse');
    }, 650);
  }
  // NPC lain sesekali menimpali singkat bila dekat player (bukan perintah).
  if (perintah) return;
  const wargaDekat = bots.filter(b => !b.isMuse
    && Math.hypot(player.position.x - b.group.position.x,
      player.position.z - b.group.position.z) < 9);
  if (wargaDekat.length && Math.random() < (botMuse ? 0.32 : 0.5)) {
    const warga = acakPilih(wargaDekat);
    const timpal = acakPilih([
      'Iya tuh, setuju!', 'Halo juga!', 'Ayo bangun bareng!',
      'Kampungnya makin rame ya', 'Siap, aku bantuin!', 'Hehe seru!'
    ]);
    setTimeout(() => sapaBot(warga, timpal), 2100 + Math.random() * 1400);
  }
}

async function spawnBot(kind) {
  if (!started || pausedPortrait) return;
  if (bots.length + botPending >= BOT_MAX) {
    showToast(`Bot sudah penuh (${BOT_MAX}). Hapus dulu pakai Delete Bot (All) ya.`);
    updateModMenu();
    return;
  }
  botPending++;
  updateModMenu();
  // Tepat di posisi player saat tombol dipencet. Spawn beruntun digeser
  // sangat kecil melingkar agar tidak bertumpuk persis di titik yang sama.
  const urutan = bots.length + botPending - 1;
  const sudutGeser = urutan * 2.399963; // sudut emas, sebaran rapi
  const jarakGeser = urutan === 0 ? 0 : Math.min(0.32 + urutan * 0.035, 0.85);
  const isMuse = kind === 'muse';
  const spawnX = THREE.MathUtils.clamp(isMuse
    ? player.position.x + Math.sin(facing) * 1.7
    : player.position.x + Math.sin(sudutGeser) * jarakGeser, -BOUND, BOUND);
  const spawnZ = THREE.MathUtils.clamp(isMuse
    ? player.position.z + Math.cos(facing) * 1.7
    : player.position.z + Math.cos(sudutGeser) * jarakGeser, -BOUND, BOUND);
  const spawnFacing = isMuse ? facing + Math.PI : facing;
  try {
    const gltf = await loader.loadAsync(FILES[kind]);
    const botModel = gltf.scene;
    botModel.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const bot = {
      group: new THREE.Group(),
      model: botModel,
      torso: botModel.getObjectByName('torso_shirt') || null,
      armL: makePivot(botModel, ['sleeve_left', 'arm_left', ...BUNNY_PARTS]),
      armR: makePivot(botModel, ['sleeve_right', 'arm_right', 'tattoo_madebysyarief']),
      legL: makePivot(botModel, ['shorts_left', 'calf_left', 'pants_left', 'leg_left', 'shoe_left']),
      legR: makePivot(botModel, ['shorts_right', 'calf_right', 'pants_right', 'leg_right', 'shoe_right']),
      eyePivots: ['eye_left', 'eye_right', 'eye_pupil_left', 'eye_pupil_right', 'eye_glint_left', 'eye_glint_right', 'eye_sparkle_left', 'eye_sparkle_right']
        .map(n => makeCenterPivot(botModel, n)).filter(Boolean),
      blinkTimer: 1 + Math.random() * 4,
      blinkPhase: -1,
      phase: Math.random() * Math.PI * 2,
      // NPC bergerak bebas: idle -> jalan/lari ke titik acak -> idle lagi.
      // Timer, kecepatan, dan peluang lari tiap bot beda agar tidak kompak.
      facing: spawnFacing,
      state: 'idle',
      stateTimer: 0.8 + Math.random() * 2.4,
      target: new THREE.Vector3(spawnX, 0, spawnZ),
      walkPhase: Math.random() * Math.PI * 2,
      moveBlend: 0,
      runBlend: 0,
      mauLari: false,
      walkSpeed: 1.9 + Math.random() * 0.7,
      runSpeed: 4.3 + Math.random() * 1.1,
      peluangLari: 0.22 + Math.random() * 0.2,
      // Belok/serong natural: fase, kecepatan, dan besar lengkungan beda
      // tiap NPC, plus bias belok yang berganti di tengah perjalanan.
      wanderPhase: Math.random() * Math.PI * 2,
      wanderSpeed: 0.55 + Math.random() * 0.55,
      wanderAmp: 0.3 + Math.random() * 0.24,
      belokTimer: 0.9 + Math.random() * 1.8,
      belokBias: 0,
      // Animasi punch NPC: sesekali saat idle/berhenti, acak natural,
      // tanpa damage. Timer tiap bot beda agar tidak punch kompak.
      punchPhase: -1,
      punchTimer: 2.5 + Math.random() * 5,
      velY: 0,
      grounded: true,
      sneakBlend: 0,
      sneakTimer: 0,
      breakTarget: null,
      breakProgress: 0,
      breakCooldown: 6 + Math.random() * 10,
      buildCooldown: 4 + Math.random() * 8,
      buildPlan: null,
      buildName: '',
      buildIndex: 0,
      buildTimer: 0,
      buildCellTimer: 0,
      buildPerintah: false,
      breakPerintah: false,
      modeIkut: null,
      punchSisa: 0,
      aksiTimer: 0,
      crack: null,
      kind,
      isMuse,
      mouthPivot: makeCenterPivot(botModel, 'mouth'),
      namaEl: null,
      bubbleEl: null,
      bubbleTimer: 0,
      sapaTimer: 16 + Math.random() * 18
    };
    bot.group.position.set(spawnX, player.position.y, spawnZ);
    bot.group.rotation.y = spawnFacing;
    bot.group.add(botModel);
    bot.crack = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02),
      new THREE.MeshBasicMaterial({ map: crackTextures[0], transparent: true, depthWrite: false }));
    bot.crack.visible = false;
    scene.add(bot.crack);
    scene.add(bot.group);
    bots.push(bot);
    bot.bubbleEl = document.createElement('div');
    bot.bubbleEl.className = 'bubble-npc hidden';
    document.getElementById('ui').appendChild(bot.bubbleEl);
    if (isMuse) {
      museBot = bot;
      bot.namaEl = document.createElement('div');
      bot.namaEl.className = 'nama-npc';
      bot.namaEl.textContent = 'Muse';
      document.getElementById('ui').appendChild(bot.namaEl);
      setTimeout(() => {
        if (museBot === bot) sapaBot(bot, `Halo ${playerName}! Aku Muse, nemenin kamu di kampung ini ya 🤍`, true);
      }, 700);
    }
  } catch (e) {
    console.error('Gagal spawn bot', e);
    showToast(kind === 'muse' ? 'Gagal memanggil Muse, coba lagi ya.' : 'Gagal spawn bot, coba lagi ya.');
  } finally {
    botPending--;
    updateModMenu();
  }
}
btnSpawnCowok.addEventListener('click', () => spawnBot('cowok'));
btnSpawnCewek.addEventListener('click', () => spawnBot('cewek'));
function hapusBot(bot) {
  scene.remove(bot.group);
  if (bot.crack) { scene.remove(bot.crack); bot.crack.geometry.dispose(); bot.crack.material.dispose(); }
  bot.group.traverse(o => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    materials.forEach(m => m?.dispose());
  });
  bot.namaEl?.remove();
  bot.bubbleEl?.remove();
  const i = bots.indexOf(bot);
  if (i >= 0) bots.splice(i, 1);
  if (museBot === bot) museBot = null;
}
btnMuse.addEventListener('click', async () => {
  if (musePending) return;
  if (museBot) {
    hapusBot(museBot);
    updateModMenu();
    showToast('Muse pulang dulu ya 🤍');
    return;
  }
  musePending = true;
  updateModMenu();
  await spawnBot('muse');
  musePending = false;
  updateModMenu();
});
btnDeleteBot.addEventListener('click', () => {
  if (!bots.length) return;
  [...bots].forEach(hapusBot);
  updateModMenu();
  showToast('Semua bot sudah dihapus.');
});
updateModMenu();

// ---------- UI pilih karakter + Mulai Main (fullscreen otomatis) ----------
let started = false;
let pilihanKarakter = 'cowok';
const btnCowok = document.getElementById('btn-cowok');
const btnCewek = document.getElementById('btn-cewek');
function pilihKarakter(kind) {
  pilihanKarakter = kind;
  btnCowok.classList.toggle('terpilih', kind === 'cowok');
  btnCewek.classList.toggle('terpilih', kind === 'cewek');
  btnCowok.setAttribute('aria-pressed', String(kind === 'cowok'));
  btnCewek.setAttribute('aria-pressed', String(kind === 'cewek'));
}
btnCowok.onclick = () => pilihKarakter('cowok');
btnCewek.onclick = () => pilihKarakter('cewek');
terapkanModePunch(); // samakan tombol mode dengan pilihan tersimpan
// Selesai isi nama lalu pencet centang/Enter di keyboard: keyboard langsung off.
document.getElementById('nama').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
});

async function start(kind) {
  const nama = document.getElementById('nama').value.trim();
  playerName = nama || (kind === 'cowok' ? 'Cowok' : 'Cewek');
  document.getElementById('nama-pemain').textContent = playerName;
  namaKepala.textContent = playerName;
  namaKepala.classList.remove('hidden');
  document.getElementById('pilih').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  btnChat.classList.remove('hidden');
  btnChat.style.display = 'flex';
  btnMod.classList.remove('hidden');
  tutupModMenu();
  updateModMenu();
  chatHistory.classList.remove('hidden');
  firebaseStatusEl.classList.remove('hidden');
  sambungkanFirebase();
  if ('ontouchstart' in window) joyEl.classList.remove('hidden');
  btnLompat.classList.remove('hidden');
  btnLompat.style.display = 'flex'; // selalu tampil saat game jalan, semua perangkat
  btnJongkok.classList.remove('hidden');
  btnJongkok.style.display = 'flex';
  hotbarEl.classList.remove('hidden');
  started = true;
  terapkanModePunch(); // tombol punch/crosshair sesuai mode tersimpan
  await loadCharacter(kind);
}
// Satu tap "Mulai Main": fullscreen + kunci landscape + game mulai.
// Browser melarang fullscreen tanpa gestur, jadi tap ini gesturnya.
document.getElementById('btn-mulai').onclick = async () => {
  const masuk = enterFullscreen();
  await start(pilihanKarakter);
  await masuk;
};
document.getElementById('btn-ganti').onclick = () => {
  document.getElementById('pilih').classList.remove('hidden');
  document.getElementById('hud').classList.add('hidden');
  btnChat.classList.add('hidden');
  btnChat.style.display = '';
  btnMod.classList.add('hidden');
  tutupModMenu();
  chatHistory.classList.add('hidden');
  firebaseStatusEl.classList.add('hidden');
  tutupChat();
  namaKepala.classList.add('hidden');
  chatBubble.classList.add('hidden');
  chatBubble.style.visibility = 'visible';
  bubbleTimer = 0;
  camDist = 7; // kembali ke kamera orang ketiga saat ganti karakter
  if (model) model.visible = true;
  btnLompat.classList.add('hidden');
  btnLompat.style.display = '';
  btnJongkok.classList.add('hidden');
  btnJongkok.style.display = '';
  hotbarEl.classList.add('hidden');
  sneakHeld = false;
  highlight.visible = false;
  crackOverlay.visible = false;
  started = false;
  punchPhase = -1;
  punchQueued = false;
  berhentiPunchHold();
  clearTimeout(punchHoldTimer);
  terapkanModePunch(); // sembunyikan tombol punch + crosshair di layar pilih
};

// ---------- Landscape wajib + Layar Penuh ----------
let pausedPortrait = false;
const rotateOverlay = document.getElementById('rotate-overlay');
function updateOrientation() {
  pausedPortrait = innerHeight > innerWidth;
  rotateOverlay.classList.toggle('hidden', !pausedPortrait);
  if (pausedPortrait) {
    // Berhentikan input supaya karakter tidak jalan sendiri di balik overlay
    for (const k in keys) keys[k] = false;
    jumpHeld = false;
    sneakHeld = false;
    berhentiPunchHold();
    clearTimeout(punchHoldTimer);
    tapCandidate = null;
    joyEnd();
    pointers.clear();
    lastPinch = 0;
  }
}

const toastEl = document.getElementById('toast');
let toastTimer = 0;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 4200);
}

const btnFullscreen = document.getElementById('btn-fullscreen');
function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
function updateFullscreenButton() {
  btnFullscreen.textContent = isFullscreen() ? '⛶ Keluar Layar Penuh' : '⛶ Layar Penuh';
}
async function lockLandscape() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) { /* browser tidak mengizinkan: overlay portrait tetap jadi penjamin */ }
}
async function enterFullscreen() {
  if (isFullscreen()) { await lockLandscape(); return true; }
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      try { await el.requestFullscreen({ navigationUI: 'hide' }); }
      catch (e) { await el.requestFullscreen(); }
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      throw new Error('fullscreen tidak didukung');
    }
    await lockLandscape();
    updateFullscreenButton();
    return true;
  } catch (e) {
    // Game tetap jalan; petunjuk singkat saja.
    showToast('Layar penuh ditolak browser ini. Putar HP jadi landscape ya, atau buka pakai Chrome.');
    updateFullscreenButton();
    return false;
  }
}
async function exitFullscreen() {
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
  } catch (e) { /* abaikan */ }
  updateFullscreenButton();
  updateOrientation(); // portrait setelah keluar fullscreen: overlay putar HP muncul
}
btnFullscreen.onclick = () => { isFullscreen() ? exitFullscreen() : enterFullscreen(); };
document.addEventListener('fullscreenchange', () => { updateFullscreenButton(); updateOrientation(); resize(); });
document.addEventListener('webkitfullscreenchange', () => { updateFullscreenButton(); updateOrientation(); resize(); });

// ---------- Resize ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  updateOrientation();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 60));
resize();
updateFullscreenButton();

// ---------- Loop ----------
const clock = new THREE.Clock();
const WALK_SPEED = 3.2;   // kecepatan jalan normal
const RUN_SPEED = 5.8;    // kecepatan berlari (joystick penuh / Shift)

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (pausedPortrait) return; // portrait: game pause di balik overlay putar HP

  // Arah input relatif kamera
  let ix = 0, iz = 0;
  if (keys['w'] || keys['arrowup']) iz += 1;
  if (keys['s'] || keys['arrowdown']) iz -= 1;
  if (keys['a'] || keys['arrowleft']) ix -= 1;
  if (keys['d'] || keys['arrowright']) ix += 1;
  if (joy.active) { ix += joy.x; iz -= joy.y; }
  const mag = Math.hypot(ix, iz);
  const moving = started && mag > 0.12;

  // Berlari: joystick didorong penuh sampai tepi, atau Shift di keyboard.
  // runBlend mengejar targetnya pelan-pelan supaya transisi jalan<->lari halus.
  const joyMag = joy.active ? Math.hypot(joy.x, joy.y) : 0;
  const mauLari = moving && !sneakHeld && (joyMag > 0.92 || keys['shift']);
  runBlend += ((mauLari ? 1 : 0) - runBlend) * Math.min(1, dt * 6);
  if (Math.abs(runBlend - (mauLari ? 1 : 0)) < 0.001) runBlend = mauLari ? 1 : 0;
  sneakBlend += ((sneakHeld && started ? 1 : 0) - sneakBlend) * Math.min(1, dt * 12);
  const speed = THREE.MathUtils.lerp(WALK_SPEED, RUN_SPEED, runBlend)
    * THREE.MathUtils.lerp(1, 0.42, sneakBlend); // jongkok jalan lebih pelan

  if (moving) {
    const nx = ix / Math.max(mag, 1), nz = iz / Math.max(mag, 1);
    // forward kamera di bidang tanah
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = -fz, rz = fx;
    const vx = fx * nz + rx * nx;
    const vz = fz * nz + rz * nx;
    gerakHorizontal(player.position, vx * speed * dt, vz * speed * dt);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -BOUND, BOUND);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -BOUND, BOUND);
    const target = Math.atan2(vx, vz);
    let diff = target - facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    facing += diff * Math.min(1, dt * 12);
    // Langkah lari lebih cepat daripada langkah jalan.
    walkPhase += dt * THREE.MathUtils.lerp(9, 15, runBlend);
    // SFX langkah tiap kaki menyentuh tanah (fase melewati kelipatan pi).
    if (grounded && Math.floor(walkPhase / Math.PI) !== Math.floor(langkahTerakhir / Math.PI)) {
      mainkanSfx('langkah', {
        volume: THREE.MathUtils.lerp(0.28, 0.45, runBlend),
        pitch: (runBlend > 0.5 ? 1.25 : 0.95) + Math.random() * 0.18,
        jedaMin: 0.12
      });
    }
    langkahTerakhir = walkPhase;
  } else {
    walkPhase += (Math.round(walkPhase / Math.PI) * Math.PI - walkPhase) * Math.min(1, dt * 10);
  }
  // Di POV badan karakter mengikuti arah pandang kamera, gerak maju = arah pandang.
  if (povActive) {
    const target = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
    let diff = target - facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    facing += diff * Math.min(1, dt * 14);
  }
  player.rotation.y = facing;

  // Gravitasi + pijakan blok: bisa berdiri di atas blok, lompat ke
  // atas blok, jatuh dari blok, dan blok yang dihancurkan di bawah
  // kaki membuat karakter jatuh natural ke pijakan berikutnya.
  const pijakan = tinggiPijakan(player.position.x, player.position.y, player.position.z);
  if (grounded && player.position.y > pijakan + 0.02) grounded = false; // pijakan hilang/pergi
  if (!grounded) {
    const kecepatanJatuh = velY;
    velY += GRAVITY * dt;
    player.position.y += velY * dt;
    if (velY > 0) { // naik: kepala mentok bawah blok
      const mentok = blokBertabrakan(player.position.x, player.position.y, player.position.z);
      if (mentok) {
        player.position.y = mentok.userData.posisiAwal.y - 0.5 - BADAN_TINGGI;
        velY = 0;
      }
    } else if (player.position.y <= pijakan) {
      player.position.y = pijakan;
      if (kecepatanJatuh < -2.2) {
        mainkanSfx('mendarat', { volume: 0.5, pitch: 0.85 + Math.random() * 0.2 });
      }
      velY = 0;
      grounded = true; // mendarat di tanah/blok
    }
  } else {
    player.position.y = pijakan;
  }
  // Tombol Lompat/Space ditahan: begitu mendarat langsung lompat lagi
  // terus-menerus, tanpa perlu tekan ulang. Lepas tombol = berhenti
  // setelah lompatan terakhir mendarat. Tetap tidak bisa double jump.
  if (jumpHeld && grounded) jump();

  // Animasi jalan/berlari: ayun lengan/kaki berlawanan; saat lari ayunannya
  // lebih besar (runBlend 0 = jalan, 1 = lari penuh).
  const t = clock.elapsedTime;
  // Animasi punch Minecraft: ayunan lengan kanan singkat berulang.
  // Envelope 0..1; ditahan = langsung ayunan berikutnya tanpa jeda.
  let punchEnv = 0;
  if (punchPhase >= 0) {
    punchPhase += dt / PUNCH_DURASI;
    if (punchPhase >= 1) {
      punchPhase = (punchHeld || punchQueued) ? 0 : -1;
      punchQueued = false;
      if (punchPhase === 0) {
        mainkanSfx('punchAyun', { volume: 0.32, pitch: 0.95 + Math.random() * 0.15 });
      }
    }
    if (punchPhase >= 0) {
      punchEnv = Math.pow(Math.sin(Math.min(punchPhase * 1.12, 1) * Math.PI), 0.65);
    }
  }
  if (limbs) {
    const ampAyun = THREE.MathUtils.lerp(0.65, 1.05, runBlend);
    const s = Math.sin(walkPhase) * (moving ? ampAyun : 0);
    // Bernapas: bahu/lengan naik-turun sangat halus saat diam
    const breathArm = moving ? 0 : Math.sin(t * 1.9) * 0.035;
    if (limbs.armL) { limbs.armL.rotation.x = s; limbs.armL.rotation.z = breathArm; }
    if (limbs.armR) { limbs.armR.rotation.x = -s; limbs.armR.rotation.z = -breathArm; }
    if (limbs.legL) limbs.legL.rotation.x = -s * 0.85 + sneakBlend * 0.38;
    if (limbs.legR) limbs.legR.rotation.x = s * 0.85 - sneakBlend * 0.18;
    // Hanya lengan kanan: berayun dari bahu ke depan-bawah (rotasi X
    // negatif = ke depan), sedikit masuk ke tengah. Lengan kiri tidak
    // diubah sama sekali, tetap ayun jalan/napas biasa di atas.
    if (punchEnv > 0 && limbs.armR) {
      limbs.armR.rotation.x = THREE.MathUtils.lerp(limbs.armR.rotation.x, -1.3, punchEnv);
      limbs.armR.rotation.z = -0.1 * punchEnv;
    }
  }
  // Bernapas: dada mengembang kecil + badan naik-turun halus; saat jalan menyatu bobbing
  const breath = Math.sin(t * 1.9);
  if (torso) {
    const amp = moving ? 0.006 : 0.018;
    torso.scale.set(1 + breath * amp, 1, 1 + breath * amp * 1.4);
  }
  if (model) {
    // Bobbing ringan saat jalan, lebih terasa saat berlari.
    model.position.y = (moving
      ? Math.abs(Math.sin(walkPhase)) * THREE.MathUtils.lerp(0.05, 0.095, runBlend)
      : (breath * 0.5 + 0.5) * 0.012) - sneakBlend * 0.3;
    // Condong saat lari; jongkok gaya Minecraft badan turun + menunduk halus.
    model.rotation.x = runBlend * 0.17 + sneakBlend * 0.3;
    // Badan diam saat punch, seperti Minecraft: hanya lengan kanan bergerak.
    model.rotation.y = 0;
    model.position.z = 0;
  }

  // NPC spawn bergerak bebas di peta 12x12: idle sebentar (napas/kedip),
  // jalan ke titik acak, kadang lari, berhenti, lalu ganti arah lagi.
  // Tiap bot pola waktunya beda agar tidak bergerak kompak. Tanpa tabrakan,
  // jadi tidak mengganggu gerak player, dan selalu di dalam batas peta.
  for (const bot of bots) {
    let botMoving = false;
    bot.breakCooldown = Math.max(0, bot.breakCooldown - dt);
    bot.buildCooldown = Math.max(0, bot.buildCooldown - dt);
    if (bot.isMuse) {
      // Sapaan template sesekali bila dekat player (otak AI menyusul).
      bot.sapaTimer -= dt;
      const jarakSapa = Math.hypot(player.position.x - bot.group.position.x,
        player.position.z - bot.group.position.z);
      if (bot.sapaTimer <= 0) {
        bot.sapaTimer = 20 + Math.random() * 20;
        if (jarakSapa < 7 && bot.bubbleTimer <= 0) {
          museSapa(bot, SAPAAN_MUSE[Math.floor(Math.random() * SAPAAN_MUSE.length)]);
        }
      }
    }
    if (bot.bubbleTimer > 0) {
      bot.bubbleTimer -= dt;
      if (bot.bubbleTimer <= 0) {
        bot.bubbleEl?.classList.add('hidden');
        if (bot.mouthPivot) bot.mouthPivot.scale.y = 1;
      } else if (bot.mouthPivot) {
        const talk = Math.abs(Math.sin(t * 11)) * (0.65 + 0.35 * Math.sin(t * 3.7));
        bot.mouthPivot.scale.y = 0.55 + talk * 1.9;
      }
    }
    if (bot.state === 'jongkok') {
      bot.sneakTimer -= dt;
      if (bot.sneakTimer <= 0) { bot.state = 'idle'; bot.stateTimer = 0.6 + Math.random() * 1.6; }
    } else if (bot.state === 'build') {
      // Bangun struktur prosedural satu blok demi satu blok: NPC berjalan
      // ke sisi sel berikutnya, menghadap sel, ayun tangan, pasang blok.
      bot.aksiTimer -= dt;
      bot.buildTimer -= dt;
      bot.buildCellTimer -= dt;
      const sel = bot.buildPlan?.[bot.buildIndex];
      if (!sel || bot.buildIndex >= bot.buildPlan.length || bot.aksiTimer <= 0) {
        const selesaiPerintah = bot.isMuse && bot.buildPerintah && bot.buildIndex > 0;
        const namaSelesai = bot.buildName;
        bot.buildPlan = null;
        bot.buildPerintah = false;
        bot.buildCooldown = 20 + Math.random() * 22;
        bot.state = 'idle'; bot.stateTimer = 1 + Math.random() * 2.4;
        if (selesaiPerintah) {
          sapaBot(bot, namaSelesai === 'blok'
            ? 'Bloknya sudah kupasang 🤍'
            : `${namaSelesai[0].toUpperCase() + namaSelesai.slice(1)}nya sudah jadi, ${playerName}! Gimana, bagus nggak? 🤍`, true);
        }
      } else if (blocks.has(kunciBlok(sel.x, sel.y, sel.z)) || bot.buildCellTimer <= 0) {
        bot.buildIndex++;
        bot.buildCellTimer = 8;
        bot.buildTimer = Math.min(bot.buildTimer, 0.12);
      } else {
        // Titik berdiri terdekat mengelilingi sel target, tidak di dalam blok.
        let berdiri = null, jarakBerdiri = Infinity;
        for (let i = 0; i < 8; i++) {
          const sudut = i * Math.PI / 4;
          const tx = THREE.MathUtils.clamp(sel.x + Math.sin(sudut) * 1.65, -BOUND, BOUND);
          const tz = THREE.MathUtils.clamp(sel.z + Math.cos(sudut) * 1.65, -BOUND, BOUND);
          if (blokBertabrakan(tx, bot.group.position.y + 0.05, tz)) continue;
          const d = Math.hypot(tx - bot.group.position.x, tz - bot.group.position.z);
          if (d < jarakBerdiri) { jarakBerdiri = d; berdiri = { x: tx, z: tz }; }
        }
        const dx = sel.x - bot.group.position.x, dz = sel.z - bot.group.position.z;
        const targetFacing = Math.atan2(dx, dz);
        let diff = targetFacing - bot.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bot.facing += diff * Math.min(1, dt * 7);
        if (berdiri && jarakBerdiri > 0.28) {
          botMoving = true;
          bot.mauLari = jarakBerdiri > 5;
          const arahJalan = Math.atan2(berdiri.x - bot.group.position.x,
            berdiri.z - bot.group.position.z);
          let diffJalan = arahJalan - bot.facing;
          while (diffJalan > Math.PI) diffJalan -= Math.PI * 2;
          while (diffJalan < -Math.PI) diffJalan += Math.PI * 2;
          // Hadap mengikuti arah jalan saat jauh, lalu menoleh ke sel saat dekat.
          if (jarakBerdiri > 1.2) bot.facing += diffJalan * Math.min(1, dt * 5);
          const kecepatan = bot.mauLari ? bot.runSpeed : bot.walkSpeed;
          const terhalang = gerakHorizontal(bot.group.position,
            Math.sin(arahJalan) * kecepatan * dt,
            Math.cos(arahJalan) * kecepatan * dt);
          bot.group.position.x = THREE.MathUtils.clamp(bot.group.position.x, -BOUND, BOUND);
          bot.group.position.z = THREE.MathUtils.clamp(bot.group.position.z, -BOUND, BOUND);
          bot.walkPhase += dt * (bot.mauLari ? 14.5 : 8.5);
          const depan = blokDiDepanNPC(bot);
          if (terhalang && depan && bot.grounded
              && depan.userData.posisiAwal.y - 0.5 <= bot.group.position.y + 1.05) {
            lompatBot(bot);
          }
        } else if (bot.buildTimer <= 0) {
          const menabrakBadan = Math.abs(sel.x - player.position.x) < 0.9
            && Math.abs(sel.z - player.position.z) < 0.9
            && sel.y - 0.5 < player.position.y + BADAN_TINGGI
            && sel.y + 0.5 > player.position.y;
          if (!menabrakBadan && tambahBlok(sel.jenis, sel.x, sel.y, sel.z, true)) {
            bot.punchPhase = 0; // animasi tangan memasang
            const jarakPlayer = Math.hypot(player.position.x - bot.group.position.x,
              player.position.z - bot.group.position.z);
            mainkanSfx('pasang', {
              volume: THREE.MathUtils.clamp(0.42 - jarakPlayer * 0.018, 0.08, 0.42),
              pitch: 0.9 + Math.random() * 0.2, jedaMin: 0.1
            });
          }
          bot.buildIndex++;
          bot.buildCellTimer = 8;
          bot.buildTimer = 0.34 + Math.random() * 0.28;
          bot.mauLari = false;
        }
      }
    } else if (bot.state === 'break') {
      const target = bot.breakTarget;
      bot.aksiTimer -= dt;
      if (!target || !blocks.has(target.userData.kunci) || bot.aksiTimer <= 0) {
        if (bot.crack) bot.crack.visible = false;
        bot.breakTarget = null; bot.breakProgress = 0;
        bot.state = 'idle'; bot.stateTimer = 0.8 + Math.random() * 2;
      } else {
        const b = target.userData.posisiAwal;
        const dx = b.x - bot.group.position.x, dz = b.z - bot.group.position.z;
        const jarak = Math.hypot(dx, dz);
        const targetFacing = Math.atan2(dx, dz);
        let diff = targetFacing - bot.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bot.facing += diff * Math.min(1, dt * 7);
        if (jarak > 1.45) {
          botMoving = true;
          gerakHorizontal(bot.group.position,
            Math.sin(bot.facing) * bot.walkSpeed * dt,
            Math.cos(bot.facing) * bot.walkSpeed * dt);
          bot.walkPhase += dt * 8.5;
          if (blokDiDepanNPC(bot) && bot.grounded
              && blokDiDepanNPC(bot).userData.posisiAwal.y - 0.5 <= bot.group.position.y + 1.05) lompatBot(bot);
        } else {
          // Punch berulang ke blok: retak bertahap + partikel + suara
          if (bot.punchPhase < 0) bot.punchPhase = 0;
          bot.breakProgress += dt / BLOCK_TYPES[target.userData.jenis].keras;
          if (Math.random() < dt * 9) {
            spawnPartikel(target.position, target.userData.jenis, 3);
            mainkanSfx('punchKena', { volume: 0.22, pitch: 0.88 + Math.random() * 0.24, jedaMin: 0.14 });
          }
          target.position.set(
            b.x + (Math.random() - 0.5) * 0.012,
            b.y + (Math.random() - 0.5) * 0.012,
            b.z + (Math.random() - 0.5) * 0.012);
          if (bot.crack) {
            bot.crack.material.map = crackTextures[Math.min(4, Math.floor(bot.breakProgress * 5))];
            bot.crack.material.needsUpdate = true;
            bot.crack.position.copy(b);
            bot.crack.visible = true;
          }
          if (bot.breakProgress >= 1) {
            if (bot.crack) bot.crack.visible = false;
            hancurkanBlok(target);
            if (bot.isMuse && bot.breakPerintah) {
              sapaBot(bot, 'Bloknya sudah kuhancurkan 🤍', true);
            }
            bot.breakPerintah = false;
            bot.breakTarget = null; bot.breakProgress = 0;
            bot.breakCooldown = 14 + Math.random() * 16;
            bot.state = 'idle'; bot.stateTimer = 1 + Math.random() * 2.4;
          }
        }
      }
    } else if (bot.state === 'idle') {
      // Sesekali punch saat idle/berhenti, acak natural, tidak terus-menerus.
      if (bot.punchPhase < 0) {
        bot.punchTimer -= dt;
        if (bot.punchTimer <= 0) {
          bot.punchPhase = 0;
          bot.punchTimer = 3 + Math.random() * 6;
        }
      }
      // Selama punch, NPC tetap berhenti dulu, baru lanjut jalan lagi.
      if (bot.punchPhase < 0) {
        bot.stateTimer -= dt;
        if (bot.stateTimer <= 0) putuskanAksiBot(bot);
      }
    } else {
      // Sesekali belok di tengah jalan tanpa berhenti: bias arah diganti,
      // dan kadang titik tujuan digeser menyamping (serong) dari jalur awal.
      bot.belokTimer -= dt;
      if (bot.belokTimer <= 0) {
        bot.belokTimer = 1.1 + Math.random() * 2.4;
        bot.belokBias = (Math.random() * 2 - 1) * 0.48;
        if (Math.random() < 0.4) {
          const arahX = bot.target.x - bot.group.position.x;
          const arahZ = bot.target.z - bot.group.position.z;
          const panjang = Math.hypot(arahX, arahZ) || 1;
          const geser = (Math.random() * 2 - 1) * 1.5;
          bot.target.x = THREE.MathUtils.clamp(
            bot.target.x + (-arahZ / panjang) * geser, -BOUND, BOUND);
          bot.target.z = THREE.MathUtils.clamp(
            bot.target.z + (arahX / panjang) * geser, -BOUND, BOUND);
        }
      }
      const dx = bot.target.x - bot.group.position.x;
      const dz = bot.target.z - bot.group.position.z;
      const jarak = Math.hypot(dx, dz);
      if (jarak < 0.16) {
        bot.state = 'idle';
        bot.stateTimer = 1 + Math.random() * 3.6;
        bot.mauLari = false;
      } else {
        botMoving = true;
        // Arah tujuan dibelokkan melengkung: gelombang serong + bias belok.
        // Makin dekat tujuan lengkungannya memudar agar NPC tetap sampai.
        const faktorLengkung = THREE.MathUtils.clamp((jarak - 0.35) / 1.8, 0, 1);
        const belokSerong = (
          Math.sin(t * bot.wanderSpeed + bot.wanderPhase) * bot.wanderAmp
          + bot.belokBias
        ) * faktorLengkung;
        const targetFacing = Math.atan2(dx, dz) + belokSerong;
        let diff = targetFacing - bot.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // Putaran bertahap, bukan patah: jalur terlihat melengkung natural.
        bot.facing += diff * Math.min(1, dt * 4.6);
        // Jalan/lari mengikuti arah hadap; melambat saat masih berputar jauh.
        const searah = Math.max(0.25, Math.cos(diff));
        const kecepatan = THREE.MathUtils.lerp(bot.walkSpeed, bot.runSpeed, bot.runBlend) * searah;
        const terhalang = gerakHorizontal(bot.group.position,
          Math.sin(bot.facing) * kecepatan * dt,
          Math.cos(bot.facing) * kecepatan * dt);
        bot.group.position.x = THREE.MathUtils.clamp(bot.group.position.x, -BOUND, BOUND);
        bot.group.position.z = THREE.MathUtils.clamp(bot.group.position.z, -BOUND, BOUND);
        if (terhalang) {
          const depan = blokDiDepanNPC(bot);
          const tinggiDepan = depan ? depan.userData.posisiAwal.y + 0.5 : 0;
          if (depan && bot.grounded && tinggiDepan - bot.group.position.y <= 1.05) {
            lompatBot(bot); // merasakan blok 1 tingkat: lompat naik ke atasnya
          } else if (depan && bot.breakCooldown <= 0 && Math.random() < 0.3 && blocks.size > 3) {
            bot.breakTarget = depan; bot.breakProgress = 0;
            bot.state = 'break'; bot.aksiTimer = 14;
          } else { // dinding tinggi: belok cari jalan lain, tidak menembus
            bot.belokBias = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.6);
            bot.belokTimer = 0.5 + Math.random();
            if (Math.random() < 0.35) pilihTargetBot(bot);
          }
        }
        bot.walkPhase += dt * THREE.MathUtils.lerp(8.5, 14.5, bot.runBlend);
      }
    }
    bot.group.rotation.y = bot.facing;
    // NPC ikut pijakan blok: berdiri di atas blok, jatuh bila pijakannya hilang.
    const pijakanBot = tinggiPijakan(bot.group.position.x, bot.group.position.y, bot.group.position.z);
    if (bot.grounded && bot.group.position.y > pijakanBot + 0.02) bot.grounded = false;
    if (!bot.grounded) {
      bot.velY += GRAVITY * dt;
      bot.group.position.y += bot.velY * dt;
      if (bot.velY > 0) {
        const mentok = blokBertabrakan(bot.group.position.x, bot.group.position.y, bot.group.position.z);
        if (mentok) { bot.group.position.y = mentok.userData.posisiAwal.y - 0.5 - BADAN_TINGGI; bot.velY = 0; }
      } else if (bot.group.position.y <= pijakanBot) {
        bot.group.position.y = pijakanBot; bot.velY = 0; bot.grounded = true;
      }
    } else {
      bot.group.position.y = pijakanBot; bot.velY = 0;
    }
    bot.sneakBlend += ((bot.state === 'jongkok' ? 1 : 0) - bot.sneakBlend) * Math.min(1, dt * 10);
    // Transisi halus idle<->bergerak dan jalan<->lari, sama seperti player.
    bot.moveBlend += ((botMoving ? 1 : 0) - bot.moveBlend) * Math.min(1, dt * 7);
    bot.runBlend += ((botMoving && bot.mauLari ? 1 : 0) - bot.runBlend) * Math.min(1, dt * 5);

    const botBreath = Math.sin(t * 1.9 + bot.phase);
    if (bot.torso) {
      const amp = THREE.MathUtils.lerp(0.018, 0.006, bot.moveBlend);
      bot.torso.scale.set(1 + botBreath * amp, 1, 1 + botBreath * amp * 1.4);
    }
    // Animasi jalan/berlari: ayun lengan/kaki berlawanan, bobbing, condong saat lari.
    const ampAyun = THREE.MathUtils.lerp(0.62, 1.02, bot.runBlend) * bot.moveBlend;
    const ayun = Math.sin(bot.walkPhase) * ampAyun;
    const botArm = botBreath * 0.035 * (1 - bot.moveBlend);
    if (bot.armL) { bot.armL.rotation.x = ayun; bot.armL.rotation.z = botArm; }
    if (bot.armR) { bot.armR.rotation.x = -ayun; bot.armR.rotation.z = -botArm; }
    if (bot.legL) bot.legL.rotation.x = -ayun * 0.85 + bot.sneakBlend * 0.38;
    if (bot.legR) bot.legR.rotation.x = ayun * 0.85 - bot.sneakBlend * 0.18;
    // Animasi punch NPC sama seperti player gaya Minecraft: hanya lengan
    // kanan berayun ke depan-bawah, badan diam, tanpa damage.
    let botPunchEnv = 0;
    if (bot.punchPhase >= 0) {
      bot.punchPhase += dt / PUNCH_DURASI;
      if (bot.punchPhase >= 1) {
        if (bot.state === 'break') bot.punchPhase = 0;
        else if (bot.punchSisa > 0) { bot.punchSisa--; bot.punchPhase = 0; }
        else bot.punchPhase = -1;
      }
      else botPunchEnv = Math.pow(Math.sin(Math.min(bot.punchPhase * 1.12, 1) * Math.PI), 0.65);
    }
    if (botPunchEnv > 0 && bot.armR) {
      bot.armR.rotation.x = THREE.MathUtils.lerp(bot.armR.rotation.x, -1.3, botPunchEnv);
      bot.armR.rotation.z = -0.1 * botPunchEnv;
    }
    bot.model.rotation.y = 0;
    bot.model.position.z = 0;
    bot.model.position.y = (bot.moveBlend > 0.02
      ? Math.abs(Math.sin(bot.walkPhase)) * THREE.MathUtils.lerp(0.05, 0.095, bot.runBlend) * bot.moveBlend
      : (botBreath * 0.5 + 0.5) * 0.012) - bot.sneakBlend * 0.3;
    bot.model.rotation.x = bot.runBlend * bot.moveBlend * 0.17 + bot.sneakBlend * 0.3;
    if (bot.eyePivots.length) {
      if (bot.blinkPhase < 0) {
        bot.blinkTimer -= dt;
        if (bot.blinkTimer <= 0) bot.blinkPhase = 0;
      } else {
        bot.blinkPhase += dt / 0.22;
        const k = bot.blinkPhase >= 1
          ? 1
          : 1 - Math.sin(Math.min(bot.blinkPhase, 1) * Math.PI) * 0.92;
        bot.eyePivots.forEach(p => { p.scale.y = Math.max(k, 0.08); });
        if (bot.blinkPhase >= 1) {
          bot.eyePivots.forEach(p => { p.scale.y = 1; });
          bot.blinkPhase = -1;
          bot.blinkTimer = 2 + Math.random() * 3;
        }
      }
    }
  }

  // Berkedip: tiap 2-5 detik acak, mata menutup sebentar lalu terbuka
  if (eyePivots.length) {
    if (blinkPhase < 0) {
      blinkTimer -= dt;
      if (blinkTimer <= 0) blinkPhase = 0;
    } else {
      blinkPhase += dt / 0.22; // satu kedipan 0,22 detik
      const k = blinkPhase >= 1 ? 1 : 1 - Math.sin(Math.min(blinkPhase, 1) * Math.PI) * 0.92;
      eyePivots.forEach(p => { p.scale.y = Math.max(k, 0.08); });
      if (blinkPhase >= 1) {
        eyePivots.forEach(p => { p.scale.y = 1; });
        blinkPhase = -1;
        blinkTimer = 2 + Math.random() * 3;
      }
    }
  }

  // Kamera: orang ketiga mengelilingi karakter, zoom sangat dekat berubah
  // halus jadi POV orang pertama dari mata karakter.
  const target = player.position.clone().add(new THREE.Vector3(0, 1.45 - sneakBlend * 0.28, 0));
  const rawBlend = THREE.MathUtils.clamp(
    (POV_BLEND_DIST - camDist) / (POV_BLEND_DIST - POV_FULL_DIST), 0, 1);
  const targetBlend = started ? rawBlend * rawBlend * (3 - 2 * rawBlend) : 0; // smoothstep
  povBlend += (targetBlend - povBlend) * Math.min(1, dt * 10);
  if (Math.abs(targetBlend - povBlend) < 0.001) povBlend = targetBlend;
  povActive = povBlend > 0.8;
  povIndikator.classList.toggle('hidden', !povActive);
  // Saat POV badan karakter disembunyikan agar tidak menghalangi pandangan,
  // tapi lengan tetap terlihat supaya animasi punch kelihatan dari mata.
  if (model) {
    const badanTerlihat = povBlend <= 0.8;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.visible = true; // selalu ikut render bayangan
      if (!o.userData.matAsli) o.userData.matAsli = o.material;
      // POV: badan tidak digambar ke kamera (colorWrite/depthWrite mati)
      // tapi castShadow tetap, jadi bayangan SELURUH karakter tampil di
      // tanah, bukan cuma tangan. Lengan tetap terlihat untuk punch.
      o.material = (badanTerlihat || o.userData.lenganPov)
        ? o.userData.matAsli : matBayanganSaja;
      o.castShadow = true;
    });
  }

  const orbitPitch = Math.max(camPitch, 0.08); // kamera orang ketiga tidak masuk tanah
  const orbitPos = new THREE.Vector3(
    target.x + Math.sin(camYaw) * Math.cos(orbitPitch) * camDist,
    target.y + Math.sin(orbitPitch) * camDist,
    target.z + Math.cos(camYaw) * Math.cos(orbitPitch) * camDist
  );
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const bobPov = moving ? Math.abs(Math.sin(walkPhase)) * 0.035 : Math.sin(t * 1.9) * 0.006;
  const eyePos = player.position.clone().add(new THREE.Vector3(fx * 0.12, 1.58 - sneakBlend * 0.32 + bobPov, fz * 0.12)); // POV ikut turun saat jongkok
  const lookDir = new THREE.Vector3(
    fx * Math.cos(camPitch), -Math.sin(camPitch), fz * Math.cos(camPitch));
  const povLook = eyePos.clone().add(lookDir.multiplyScalar(10));
  camera.position.lerpVectors(orbitPos, eyePos, povBlend);
  camera.lookAt(target.clone().lerp(povLook, povBlend));
  // Nama/bubble harus fixed menempel di kepala pada frame yang sama.
  // Matriks kamera diperbarui SEKARANG setelah posisi kamera final;
  // tanpa ini project() memakai kamera frame sebelumnya sehingga nama
  // tertinggal/bergeser relatif terhadap karakter saat layar digeser.
  camera.updateMatrixWorld();
  const namaFixedDiLayar = (tinggi, elemen, geserY) => {
    const pos = player.position.clone().add(new THREE.Vector3(0, tinggi, 0)).project(camera);
    if (pos.z >= 1) return false;
    const x = (pos.x * 0.5 + 0.5) * innerWidth;
    const y = (-pos.y * 0.5 + 0.5) * innerHeight;
    // translate3d tanpa smoothing/lerp: posisi persis hasil proyeksi frame ini.
    elemen.style.transform =
      `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - ${geserY}px))`;
    return true;
  };

  // Nama fixed di atas kepala player; di POV nama sendiri disembunyikan.
  // Bubble chat diproyeksikan lebih tinggi agar selalu di atas nama.
  if (started && !povActive) {
    namaKepala.style.visibility = namaFixedDiLayar(1.94 - sneakBlend * 0.3, namaKepala, 0) ? 'visible' : 'hidden';
  } else {
    namaKepala.style.visibility = 'hidden';
  }

  // Nama Muse + bubble semua NPC fixed menempel di kepala, proyeksi
  // sinkron frame ini agar tidak tertinggal saat kamera digeser.
  if (started) {
    const proyeksiBot = (bot, tinggi, elemen, geserY) => {
      if (!elemen) return;
      const pos = bot.group.position.clone()
        .add(new THREE.Vector3(0, tinggi, 0)).project(camera);
      if (pos.z >= 1) { elemen.style.visibility = 'hidden'; return; }
      const x = (pos.x * 0.5 + 0.5) * innerWidth;
      const y = (-pos.y * 0.5 + 0.5) * innerHeight;
      elemen.style.transform =
        `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - ${geserY}px))`;
      elemen.style.visibility = 'visible';
    };
    if (museBot) proyeksiBot(museBot, 1.94 - museBot.sneakBlend * 0.3, museBot.namaEl, 0);
    for (const bot of bots) {
      if (bot.bubbleTimer > 0) {
        proyeksiBot(bot, 2.3 - bot.sneakBlend * 0.3, bot.bubbleEl, 14);
      }
    }
  }

  // Bubble chat mengikuti kepala karakter; mulut buka-tutup selama bubble tampil
  if (bubbleTimer > 0) {
    bubbleTimer -= dt;
    if (bubbleTimer <= 0) {
      chatBubble.classList.add('hidden');
      chatBubble.style.visibility = 'visible';
      if (mouthPivot) mouthPivot.scale.y = 1;
    } else {
      // Di POV bubble sendiri disembunyikan (di atas kepala sendiri), timer tetap jalan.
      // Bubble sama fixed-nya dengan nama: proyeksi sinkron frame ini,
      // 14px di atas titik proyeksi agar ekor bubble mengarah ke nama/kepala.
      chatBubble.style.visibility =
        (!povActive && namaFixedDiLayar(2.3 - sneakBlend * 0.3, chatBubble, 14)) ? 'visible' : 'hidden';
      if (mouthPivot) {
        // Ngomong: mulut membuka-menutup cepat dengan jeda kecil alami
        const talk = Math.abs(Math.sin(t * 11)) * (0.65 + 0.35 * Math.sin(t * 3.7));
        mouthPivot.scale.y = 0.55 + talk * 1.9;
      }
    }
  } else if (mouthPivot && mouthPivot.scale.y !== 1) {
    mouthPivot.scale.y = 1;
  }

  // ---------- Target blok, highlight, hancur, pasang, partikel ----------
  // Crosshair hanya saat POV; orang ketiga memakai highlight blok target.
  crosshairEl.classList.toggle('hidden', !(started && povActive));
  placeCooldown = Math.max(0, placeCooldown - dt);
  if (started) {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 14;
    const hits = raycaster.intersectObjects([...blocks.values()], false);
    const hit = hits.find(h => h.distance <= (povActive ? 5.5 : camDist + 5));
    targetBlock = hit ? hit.object : null;
    targetHit = hit || null;
  } else {
    targetBlock = null;
    targetHit = null;
  }
  if (targetBlock) {
    highlight.visible = true;
    highlight.position.copy(targetBlock.position);
  } else {
    highlight.visible = false;
  }
  // Tahan punch dengan slot tangan ke blok: retak bertahap + partikel +
  // getaran halus, lalu hancur dengan ledakan partikel warna blok.
  if (punchHeld && slotTerpilih === 0 && targetBlock) {
    if (breakTarget !== targetBlock) { breakTarget = targetBlock; breakProgress = 0; }
    breakProgress += dt / BLOCK_TYPES[targetBlock.userData.jenis].keras;
    particleTimer -= dt;
    if (particleTimer <= 0) {
      particleTimer = 0.09;
      spawnPartikel(targetBlock.position, targetBlock.userData.jenis, 4);
      mainkanSfx('punchKena', { volume: 0.3, pitch: 0.88 + Math.random() * 0.24, jedaMin: 0.12 });
    }
    const goyang = 0.012;
    targetBlock.position.set(
      targetBlock.userData.posisiAwal.x + (Math.random() - 0.5) * goyang,
      targetBlock.userData.posisiAwal.y + (Math.random() - 0.5) * goyang,
      targetBlock.userData.posisiAwal.z + (Math.random() - 0.5) * goyang);
    if (breakProgress >= 1) hancurkanBlok(targetBlock);
  } else if (breakTarget) {
    breakTarget.position.copy(breakTarget.userData.posisiAwal);
    if (!punchHeld) { breakProgress = 0; breakTarget = null; }
  }
  if (breakTarget && breakProgress > 0 && blocks.has(breakTarget.userData.kunci)) {
    const tahap = Math.min(4, Math.floor(breakProgress * 5));
    crackOverlay.material.map = crackTextures[tahap];
    crackOverlay.material.needsUpdate = true;
    crackOverlay.position.copy(breakTarget.userData.posisiAwal);
    crackOverlay.visible = true;
  } else {
    crackOverlay.visible = false;
  }
  // Tap Pasang sesaat setelah lompat: pasang di bawah kaki begitu cukup tinggi.
  if (pasangBawahTimer > 0) {
    pasangBawahTimer -= dt;
    if (slotTerpilih > 0 && !grounded) pasangBlok();
  }
  // Tahan Pasang di slot blok: pasang berulang dengan jeda kecil.
  if (punchHeld && slotTerpilih > 0) pasangBlok();
  // Animasi blok baru dipasang: pop membesar halus.
  for (let i = placingAnims.length - 1; i >= 0; i--) {
    const a = placingAnims[i];
    a.t += dt / 0.22;
    const k = Math.min(a.t, 1);
    a.mesh.scale.setScalar(0.55 + 0.45 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.06);
    if (k >= 1) { a.mesh.scale.setScalar(1); placingAnims.splice(i, 1); }
  }
  // Partikel beterbangan lalu jatuh dan hilang.
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life += dt;
    pt.vel.y -= 9 * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.rotation.x += pt.spin.x * dt;
    pt.mesh.rotation.y += pt.spin.y * dt;
    const sisa = 1 - pt.life / pt.maxLife;
    pt.mesh.scale.setScalar(Math.max(sisa, 0.01));
    if (pt.life >= pt.maxLife) {
      scene.remove(pt.mesh);
      pt.mesh.material.dispose();
      particles.splice(i, 1);
    }
  }

  // Bayangan mengikuti player agar tetap tajam di map 48x48.
  sun.position.set(player.position.x + 8, 14, player.position.z + 6);
  sun.target.position.set(player.position.x, 0, player.position.z);
  sun.target.updateMatrixWorld();
  renderer.render(scene, camera);
}
animate();
