import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ITEM_CATALOG, ITEM_BY_ID, KATEGORI, tabrakUntuk } from './items.js?v=202612221426';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore, doc, setDoc, deleteDoc, collection, addDoc,
  onSnapshot, query, where, orderBy, serverTimestamp, Timestamp
} from 'firebase/firestore';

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

// ---------- Mode input desktop vs sentuh + kunci mouse (22 Des 2026) ----------
// Haru main di Windows: cursor harus hilang menyatu jadi crosshair ala
// Minecraft (Pointer Lock), dan tombol sentuh punch/jongkok/lompat/
// joystick/tembak/scope tidak boleh tampil di desktop. Mode awal dari
// pointer utama (fine + hover = mouse/trackpad), BUKAN lebar layar dan
// BUKAN 'ontouchstart' (Windows touchscreen punya ontouchstart, itu
// penyebab tombol sentuh muncul di Windows). Sentuhan nyata memunculkan
// kontrol sentuh lagi, gerakan mouse/keyboard menyembunyikannya lagi,
// jadi laptop touchscreen tetap benar di kedua cara main.
let modeInputDesktop = matchMedia('(pointer: fine)').matches
  && matchMedia('(hover: hover)').matches;
let sudahMulaiMain = false;
let pointerTerkunci = false;
let klikKiriDesktopDitahan = false;   // klik kiri terkunci: punch/break
let klikKananDesktopDitahan = false;  // klik kanan terkunci: pasang/pakai
let pukulKeyboardDitahan = false;     // F di desktop = alternatif klik kiri
const klikPengunciMouse = new Map();  // pointerId -> button klik pengunci
function adaPanelTerbuka() {
  return ['panel-inventory', 'panel-hotkey', 'panel-grafik', 'hud',
    'mod-menu', 'chat-bar', 'layar-login', 'pilih', 'rotate-overlay']
    .some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
}
function segarkanPetunjukKunciMouse() {
  const el = document.getElementById('petunjuk-kunci-mouse');
  if (!el) return;
  const tampil = sudahMulaiMain && modeInputDesktop && !pointerTerkunci
    && !adaPanelTerbuka();
  if (el.classList.contains('hidden') === tampil) {
    el.classList.toggle('hidden', !tampil);
  }
}
// Satu-satunya jalur menampilkan/menyembunyikan kontrol sentuh, agar
// mulai game / mode punch / HUD senjata tidak memunculkannya lagi di
// desktop. CSS body.mode-desktop jadi pengaman kedua.
function segarkanKontrolSentuh() {
  document.body.classList.toggle('mode-desktop', modeInputDesktop);
  document.body.classList.toggle('mode-sentuh', !modeInputDesktop);
  const tampilSentuh = sudahMulaiMain && !modeInputDesktop;
  for (const id of ['joystick', 'btn-lompat', 'btn-jongkok']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.classList.toggle('hidden', !tampilSentuh);
    el.style.display = tampilSentuh && id !== 'joystick' ? 'flex' : '';
  }
  if (sudahMulaiMain) { terapkanModePunch(); segarkanHudSenjata(); }
  segarkanPetunjukKunciMouse();
}
function hentikanAksiDesktop() {
  klikPengunciMouse.clear();
  klikKiriDesktopDitahan = false;
  klikKananDesktopDitahan = false;
  pukulKeyboardDitahan = false;
  bidikMouseDitahan = false;
  segarkanBidik();
  lepasTembak('mouse');
  lepasTembak('keyboard');
}
function aturModeInput(desktop) {
  if (modeInputDesktop === desktop) { segarkanPetunjukKunciMouse(); return; }
  modeInputDesktop = desktop;
  if (!desktop) { lepasKunciMouse(); hentikanAksiDesktop(); }
  else joyEnd(); // joystick sentuh tidak boleh nyangkut saat pindah mouse
  segarkanKontrolSentuh();
}
function kunciMouse() {
  if (pointerTerkunci || !canvas.requestPointerLock) return;
  try {
    const hasil = canvas.requestPointerLock();
    // Penolakan (cooldown Chrome sesudah ESC, iframe tanpa izin, dll)
    // diam saja tanpa error mengganggu: petunjuk tetap tampil, user
    // bisa klik lagi, dan seret kamera fallback tetap jalan.
    if (hasil && hasil.catch) hasil.catch(() => segarkanPetunjukKunciMouse());
  } catch (e) { segarkanPetunjukKunciMouse(); }
}
function lepasKunciMouse() {
  if (document.pointerLockElement) document.exitPointerLock();
}
document.addEventListener('pointerlockchange', () => {
  pointerTerkunci = document.pointerLockElement === canvas;
  if (pointerTerkunci) {
    // Seret fallback dari klik pengunci dibersihkan: mulai sekarang
    // gerakan mouse murni memutar kamera lewat movementX/Y.
    pointers.clear();
    lastPinch = 0;
    tapCandidate = null;
    clearTimeout(punchHoldTimer);
  } else {
    // ESC / panel dibuka / fokus hilang: aksi tahan berhenti bersih.
    hentikanAksiDesktop();
  }
  segarkanPetunjukKunciMouse();
});
document.addEventListener('pointerlockerror', segarkanPetunjukKunciMouse);
addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') aturModeInput(false);
  else if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
    aturModeInput(true);
  }
}, true);
addEventListener('pointermove', e => {
  if ((e.pointerType === 'mouse' || e.pointerType === 'pen')
      && !modeInputDesktop) aturModeInput(true);
}, true);
addEventListener('keydown', e => {
  // Keyboard fisik (bukan keyboard virtual HP yang code-nya kosong)
  // berarti mode desktop: tombol sentuh disembunyikan lagi.
  if (!modeInputDesktop
      && /^(Key[A-Z]|Digit[1-9]|Space|Shift|Control|Escape|Arrow)/
        .test(e.code || '')) aturModeInput(true);
}, true);
setInterval(segarkanPetunjukKunciMouse, 300);
segarkanKontrolSentuh();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Grafik aesthetic (disetujui Haru 21 Des 2026 dari pratinjau render
// asli): tone mapping sinematik ACES + paparan sedikit di atas 1 agar
// warna hangat dan cerah seperti gambar pratinjau preset Tinggi.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfeaff); // cadangan di balik kubah langit
scene.fog = new THREE.Fog(0xcfeaff, 55, 125); // kabut sewarna horizon

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260);

// Cahaya: matahari hangat, hemisphere langit-tanah, cahaya pengisi
// sejuk dari arah berlawanan agar sisi bayangan tidak hitam pekat.
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x6fae4e, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b3, 2.7);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 70;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.025; // bayangan kontak lembut tanpa jerawat bayangan
scene.add(sun);
scene.add(sun.target); // target bayangan mengikuti player di map luas
const cahayaIsi = new THREE.DirectionalLight(0xbfdcff, 0.55);
cahayaIsi.position.set(-9, 10, -7);
scene.add(cahayaIsi);

// Tingkat efek grafik: 0 ringan, 1 medium, 2 tinggi. Diatur preset di
// bagian Pengaturan Grafik; efek berat (partikel, cahaya titik blok)
// hanya menyala di tingkat 2.
let tingkatEfek = 1;

// Kubah langit gradasi + glow dan cakram matahari di shader, mengikuti
// player agar horizon tidak pernah tercapai. Warna diganti per dimensi
// di terapkanSuasanaDimensi (kampung biru cerah, Nether merah gelap).
const ARAH_MATAHARI = new THREE.Vector3(8, 14, 6).normalize();
const uniformLangit = {
  warnaAtas: { value: new THREE.Color(0x3f9be0) },
  warnaTengah: { value: new THREE.Color(0x8ecdf5) },
  warnaHorizon: { value: new THREE.Color(0xe6f5ff) },
  warnaGlow: { value: new THREE.Color(0xffdf9e) },
  arahMatahari: { value: ARAH_MATAHARI },
  kekuatanMatahari: { value: 1 }
};
const kubahLangit = new THREE.Mesh(
  new THREE.SphereGeometry(170, 24, 14),
  new THREE.ShaderMaterial({
    uniforms: uniformLangit,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vArah;
      void main() {
        vArah = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 warnaAtas;
      uniform vec3 warnaTengah;
      uniform vec3 warnaHorizon;
      uniform vec3 warnaGlow;
      uniform vec3 arahMatahari;
      uniform float kekuatanMatahari;
      varying vec3 vArah;
      void main() {
        float h = clamp(vArah.y, -1.0, 1.0);
        vec3 warna = mix(warnaHorizon, warnaTengah, smoothstep(0.0, 0.28, h));
        warna = mix(warna, warnaAtas, smoothstep(0.22, 0.75, h));
        warna = mix(warnaHorizon * 0.92, warna, smoothstep(-0.12, 0.02, h));
        float cosSudut = max(dot(normalize(vArah), arahMatahari), 0.0);
        warna += warnaGlow * pow(cosSudut, 10.0) * 0.32 * kekuatanMatahari;
        warna += warnaGlow * pow(cosSudut, 90.0) * 0.55 * kekuatanMatahari;
        float cakram = smoothstep(0.9993, 0.9997, cosSudut);
        warna += vec3(1.0, 0.96, 0.86) * cakram * 1.6 * kekuatanMatahari;
        gl_FragColor = vec4(warna, 1.0);
      }`
  }));
kubahLangit.renderOrder = -10;
kubahLangit.frustumCulled = false;
scene.add(kubahLangit);

// Awan prosedural: gumpalan kotak pipih putih (satu InstancedMesh,
// satu draw call) melayang pelan di atas kampung, membungkus di tepi.
const AWAN_JUMLAH = 96;
const awan = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshLambertMaterial({
    color: 0xffffff, emissive: 0xdcecf8, emissiveIntensity: 0.55,
    transparent: true, opacity: 0.94 }),
  AWAN_JUMLAH);
awan.frustumCulled = false;
const dataAwan = [];
{
  let seedAwan = 424243;
  const rndAwan = () => { seedAwan = (seedAwan * 16807) % 2147483647; return seedAwan / 2147483647; };
  let i = 0;
  while (i < AWAN_JUMLAH) {
    const cx = rndAwan() * 220 - 110, cz = rndAwan() * 220 - 110;
    const cy = 34 + rndAwan() * 15;
    const gumpal = 3 + Math.floor(rndAwan() * 3);
    for (let j = 0; j < gumpal && i < AWAN_JUMLAH; j++, i++) {
      dataAwan.push({
        x: cx + (rndAwan() - 0.5) * 9,
        y: cy + (rndAwan() - 0.5) * 1.6,
        z: cz + (rndAwan() - 0.5) * 6,
        sx: 6 + rndAwan() * 9, sy: 1.1 + rndAwan() * 1.1, sz: 4 + rndAwan() * 5
      });
    }
  }
}
scene.add(awan);
const matriksAwan = new THREE.Matrix4();
const kuaternionAwan = new THREE.Quaternion();
function perbaruiAwan(t) {
  for (let i = 0; i < AWAN_JUMLAH; i++) {
    const a = dataAwan[i];
    // Melayang pelan ke timur, membungkus di rentang -115..115.
    const x = ((a.x + t * 0.55 + 115) % 230 + 230) % 230 - 115;
    matriksAwan.compose(
      new THREE.Vector3(x, a.y, a.z), kuaternionAwan,
      new THREE.Vector3(a.sx, a.sy, a.sz));
    awan.setMatrixAt(i, matriksAwan);
  }
  awan.instanceMatrix.needsUpdate = true;
}
perbaruiAwan(0);

// Partikel debu beterbangan halus di sekitar player (preset Tinggi);
// di Nether warnanya jadi bara oranye. Satu Points, sangat ringan.
const DEBU_JUMLAH = 260;
const posisiDebu = new Float32Array(DEBU_JUMLAH * 3);
{
  let seedDebu = 13579;
  const rndDebu = () => { seedDebu = (seedDebu * 16807) % 2147483647; return seedDebu / 2147483647; };
  for (let i = 0; i < DEBU_JUMLAH; i++) {
    posisiDebu[i * 3] = rndDebu() * 56 - 28;
    posisiDebu[i * 3 + 1] = 0.4 + rndDebu() * 11;
    posisiDebu[i * 3 + 2] = rndDebu() * 56 - 28;
  }
}
const geoDebu = new THREE.BufferGeometry();
geoDebu.setAttribute('position', new THREE.BufferAttribute(posisiDebu, 3));
const bahanDebu = new THREE.PointsMaterial({
  color: 0xfff3cf, size: 0.07, transparent: true, opacity: 0.55,
  depthWrite: false });
const debu = new THREE.Points(geoDebu, bahanDebu);
debu.frustumCulled = false;
debu.visible = false;
scene.add(debu);

// Cahaya titik sungguhan untuk blok menyala terdekat (glowstone dll),
// jumlah dibatasi agar HP tidak berat; hanya preset Tinggi (10) dan
// Medium (4). Posisi diisi ulang berkala mengikuti blok cahaya
// terdekat dari player di segarkanCahayaBlok.
const cahayaBlokPool = [];
for (let i = 0; i < 10; i++) {
  const c = new THREE.PointLight(0xffc37a, 0, 10, 1.8);
  c.visible = false;
  scene.add(c);
  cahayaBlokPool.push(c);
}

// ---------- Peta 12x12 petak, tanah polos ----------
const TILE = 4;                 // 1 petak = 4 unit
const MAP_TILES = 12;           // 12x12 petak, jauh lebih luas dari beta 3x3
const MAP = TILE * MAP_TILES;   // peta total 48x48 unit
const BOUND = MAP / 2 - 0.45;   // batas gerak karakter
const BUILD_BOUND = MAP / 2 - 0.5; // pusat sel blok paling tepi
const BUILD_MAX_Y = 31.5;       // bisa bangun 32 blok ke atas seperti Minecraft
// Tanah rumput bertekstur prosedural seperti pratinjau: hijau cerah
// berbintik dan berhelai, diulang tiap 1 blok, bukan polos bergaris.
function teksturRumputTanah() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 987123;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#5cb83e'; g.fillRect(0, 0, S, S);
  const bintik = (warna, n, ukuran) => {
    g.fillStyle = warna;
    for (let i = 0; i < n; i++) {
      // Digambar juga di salinan tepi agar pola menyambung tanpa jahitan.
      const x = rnd() * S, y = rnd() * S;
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        g.fillRect(x + dx, y + dy, ukuran, ukuran);
      }
    }
  };
  bintik('#4a9c31', 900, 5);
  bintik('#74cc4e', 750, 4);
  bintik('#8fdc63', 420, 3);
  bintik('#3f8a2a', 380, 4);
  g.strokeStyle = 'rgba(143,220,99,.8)'; g.lineWidth = 2;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S, y = rnd() * S;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      g.beginPath(); g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx + (rnd() - 0.5) * 5, y + dy - 5 - rnd() * 5); g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(MAP, MAP);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(MAP, MAP),
  new THREE.MeshStandardMaterial({ map: teksturRumputTanah(), roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Garis petak hanya tampil di preset Ringan; Medium/Tinggi tanah
// rumput bertekstur bersih seperti pratinjau.
const grid = new THREE.GridHelper(MAP, MAP_TILES, 0xffffff, 0xffffff);
grid.material.transparent = true;
grid.material.opacity = 0.18;
grid.visible = false;
grid.position.y = 0.01;
scene.add(grid);
// Tepi map jelas: bingkai tipis mengelilingi area 48x48.
// Dimensi: kampung di sekitar origin, Nether 200 unit ke timur dalam
// scene yang sama (di luar jarak pandang kampung). Blok kedua dimensi
// berbagi Map yang sama dengan koordinat absolut, jadi tidak tercampur.
const NETHER_X = 200;
let dimensi = 'kampung'; // 'kampung' | 'nether'
let groundNether = null;
const originDimensi = () => (dimensi === 'nether' ? NETHER_X : 0);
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
// 505 item basic (src/items.js): 469 blok yang bisa dipasang +
// 31 alat yang dipakai (flint and steel + beliung/kapak/sekop/
// pedang/cangkul 6 bahan). BLOCK_TYPES hanya berisi blok.
const BLOCK_TYPES = {};
for (const def of ITEM_CATALOG) {
  if (!def.blok) continue;
  BLOCK_TYPES[def.id] = { ...def, warna: parseInt(def.warna.slice(1), 16) };
}
// ---------- Inventory: hotbar 9 slot + tas 27 slot ----------
// Slot kosong = tangan kosong (punch/hancurkan blok). Isi awal sama
// seperti sebelum inventory ada agar pemain lama tidak kehilangan apa
// pun: tanah, batu, kayu, obsidian, flint and steel.
let slotTerpilih = 0;
let hotbarItems = [null, 'tanah', 'batu', 'kayu', 'obsidian', 'flint', null, null, null];
let tasItems = Array(27).fill(null);
let panelInventoryTerbuka = false;
try {
  const simpan = JSON.parse(localStorage.getItem('ks3d-inventory-v1') || 'null');
  const valid = a => Array.isArray(a) && a.every(id => id === null || ITEM_BY_ID[id]);
  if (simpan && valid(simpan.hotbar) && simpan.hotbar.length === 9) hotbarItems = simpan.hotbar;
  if (simpan && valid(simpan.tas) && simpan.tas.length === 27) tasItems = simpan.tas;
} catch (e) { /* localStorage tidak tersedia: pakai isi awal */ }
function simpanInventory() {
  try {
    localStorage.setItem('ks3d-inventory-v1',
      JSON.stringify({ hotbar: hotbarItems, tas: tasItems }));
  } catch (e) { /* abaikan */ }
}
const itemAktifId = () => hotbarItems[slotTerpilih];
const defAktif = () => ITEM_BY_ID[itemAktifId()] || null;
const itemAktifBlok = () => {
  const def = defAktif();
  return def && def.blok ? def.id : null;
};
const itemAktifFlint = () => itemAktifId() === 'flint';
// Tangan kosong dan alat pukul (beliung dll) menghancurkan blok;
// alat mempercepat sesuai bahannya. Flint khusus menyalakan api.
const bisaPukul = () => {
  const def = defAktif();
  return !def || (def.alat && def.id !== 'flint' && !def.senjata);
};
const kecepatanPukul = () => {
  const def = defAktif();
  return def && def.alat && def.id !== 'flint' && !def.senjata
    ? def.kecepatan : 1;
};
const senjataAktifId = () => {
  const def = defAktif();
  return def && def.senjata ? def.senjata : null;
};
const blocks = new Map();       // kunci "x,y,z" -> mesh blok
// Multiplayer ramping (21 Des 2026): keadaan awal di sini agar hook
// tambah/hancur blok aman dipanggil sebelum modul multiplayer di
// bawah selesai dimuat. Detailnya di bagian multiplayer dekat start().
let mpAktif = false;
let mpMenerapkanRemote = false;
const mpSelLokal = new Map(); // kunci sel -> waktu perubahan lokal terakhir
const portals = [];             // portal aktif kedua dimensi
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

// ---------- Pelukis pola prosedural untuk 505 item ----------
// Satu pelukis untuk tekstur blok di dunia dan ikon di panel/hotbar,
// berdasarkan pola + palet warna definisi item. Deterministik per id.
function gelapTerang(hex, faktor) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255]
    .map(v => Math.max(0, Math.min(255, Math.round(v * faktor))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function gambarPola(g, def, mode, varian = 0, S = 64) {
  const u = S / 64;
  let seed = 7;
  for (const ch of def.id) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  seed += varian * 31337 + mode.length * 104729;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const isi = (warna, x, y, w, h) => { g.fillStyle = warna; g.fillRect(x*u, y*u, w*u, h*u); };
  const bintik = (warna, n, ukuran) => {
    g.fillStyle = warna;
    for (let i = 0; i < n; i++) g.fillRect(rnd()*S, rnd()*S, ukuran*u, ukuran*u);
  };
  const W = def.id === 'tanah' ? '#65a30d' : def.warna;
  const W2 = def.id === 'tanah' ? '#8a5a33' : (def.warna2 || gelapTerang(W, 0.72));
  const gelap = gelapTerang(W, 0.72), terang = gelapTerang(W, 1.22);
  const pola = def.pola;
  isi(W, 0, 0, 64, 64);
  if (pola === 'rumput' || pola === 'tanah-lama') {
    if (mode === 'atas' || mode === 'atasSambung' || mode === 'ikon') {
      isi(W, 0, 0, 64, 64); bintik(gelap, 70, 5); bintik(terang, 45, 4);
      if (mode === 'ikon') { isi(W2, 0, 44, 64, 20); bintik(gelapTerang(W2,0.8), 30, 4); }
    } else {
      isi(W2, 0, 0, 64, 64); bintik(gelapTerang(W2,0.8), 80, 5);
      if (mode === 'rumput') {
        isi(W, 0, 0, 64, 13);
        for (let x = 0; x < 64; x += 4) isi(W, x, 13, 4, 2 + Math.floor(rnd()*5));
      }
    }
  } else if (pola === 'log' || pola === 'batang') {
    if ((mode === 'atas' || mode === 'atasSambung') && pola === 'log') {
      isi(W2, 0, 0, 64, 64);
      g.strokeStyle = gelap; g.lineWidth = 3*u;
      for (let r = 8; r <= 28; r += 8) { g.beginPath(); g.arc(32*u, 32*u, r*u, 0, Math.PI*2); g.stroke(); }
    } else {
      for (let x = 0; x < 64; x += 8) isi((x/8)%2 ? gelap : terang, x, 0, 4, 64);
      bintik(gelap, 35, 3);
    }
  } else if (pola === 'log-kupas' || pola === 'papan' || pola === 'kayu-lama') {
    if ((mode === 'atas' || mode === 'atasSambung') && pola === 'log-kupas') {
      g.strokeStyle = gelap; g.lineWidth = 3*u;
      for (let r = 8; r <= 28; r += 8) { g.beginPath(); g.arc(32*u, 32*u, r*u, 0, Math.PI*2); g.stroke(); }
    } else {
      for (let y = 0; y < 64; y += 16) {
        isi(y % 32 ? gelap : terang, 0, y, 64, 3);
        isi(gelap, (y*13) % 48, y, 3, 16);
      }
      bintik(gelap, 28, 3);
    }
  } else if (pola === 'daun' || pola === 'koral') {
    bintik(gelap, 130, 6); bintik(terang, 80, 5);
    if (def.warna2) bintik(W2, 26, 4);
  } else if (pola === 'kaca' || pola === 'panel-kaca' || pola === 'es') {
    isi(gelapTerang(W, 1.08), 0, 0, 64, 64);
    g.strokeStyle = pola === 'panel-kaca' ? gelap : terang; g.lineWidth = (pola === 'panel-kaca' ? 7 : 4)*u;
    g.strokeRect(2*u, 2*u, 60*u, 60*u);
    if (pola === 'panel-kaca') { isi(gelap, 29, 0, 6, 64); isi(gelap, 0, 29, 64, 6); }
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4*u;
    g.beginPath(); g.moveTo(14*u, 50*u); g.lineTo(38*u, 14*u); g.stroke();
    if (pola === 'es') bintik('rgba(255,255,255,.5)', 40, 4);
  } else if (pola === 'bata' || pola === 'bata-retak') {
    isi(def.warna2 || gelap, 0, 0, 64, 64);
    for (let y = 0; y < 64; y += 16) {
      const geser = (y/16) % 2 ? -16 : 0;
      for (let x = geser; x < 64; x += 32) isi(W, x+2, y+2, 28, 12);
    }
    bintik(gelap, 40, 3);
    if (pola === 'bata-retak') {
      g.strokeStyle = 'rgba(20,12,6,.8)'; g.lineWidth = 2*u;
      for (let i = 0; i < 5; i++) {
        g.beginPath(); let x = rnd()*64, y = rnd()*64; g.moveTo(x*u, y*u);
        for (let j = 0; j < 3; j++) { x += (rnd()-0.5)*26; y += (rnd()-0.5)*26; g.lineTo(x*u, y*u); }
        g.stroke();
      }
    }
  } else if (pola === 'cobble' || pola === 'kerikil') {
    isi(gelap, 0, 0, 64, 64);
    for (let i = 0; i < 14; i++) {
      g.fillStyle = i % 3 ? W : terang;
      g.beginPath();
      g.ellipse(rnd()*S, rnd()*S, (7+rnd()*8)*u, (6+rnd()*7)*u, rnd()*3, 0, Math.PI*2);
      g.fill();
    }
    if (def.warna2) bintik(W2, 45, 5);
  } else if (pola === 'bijih') {
    bintik(gelap, 70, 6); bintik(terang, 45, 5);
    for (let i = 0; i < 9; i++) {
      const x = 6+rnd()*48, y = 6+rnd()*48;
      isi(W2, x, y, 9, 7); isi(gelapTerang(W2,1.3), x+2, y+1, 4, 3);
    }
  } else if (pola === 'mineral') {
    bintik(gelap, 25, 5); bintik(terang, 25, 4);
    g.strokeStyle = gelap; g.lineWidth = 5*u; g.strokeRect(4*u, 4*u, 56*u, 56*u);
    g.strokeStyle = terang; g.lineWidth = 3*u; g.strokeRect(10*u, 10*u, 44*u, 44*u);
  } else if (pola === 'lampu' || pola === 'lentera') {
    isi(gelap, 0, 0, 64, 64);
    for (let y = 6; y < 64; y += 14) for (let x = 6; x < 64; x += 14) isi(W, x, y, 9, 9);
    bintik('#fff3b0', 30, 3);
    if (pola === 'lentera') { isi('#3a2c1e', 0, 0, 64, 7); isi('#3a2c1e', 0, 57, 64, 7); }
  } else if (pola === 'wol' || pola === 'karpet' || pola === 'spanduk' || pola === 'kasur') {
    bintik(gelap, 90, 5); bintik(terang, 70, 4);
    if (pola === 'karpet' || pola === 'spanduk') {
      isi(gelap, 0, 8, 64, 5); isi(terang, 0, 28, 64, 8); isi(gelap, 0, 51, 64, 5);
    }
    if (pola === 'kasur') { isi('#f4f0e8', 0, 0, 64, 18); isi(gelap, 0, 18, 64, 4); }
  } else if (pola === 'glasir') {
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? terang : gelap; g.lineWidth = 6*u;
      g.beginPath(); g.arc(32*u, 32*u, (8+i*8)*u, i, i+4.2); g.stroke();
    }
    isi(terang, 27, 27, 10, 10);
  } else if (pola === 'shulker' || pola === 'peti' || pola === 'laras') {
    bintik(gelap, 30, 4);
    isi(gelap, 0, 20, 64, 5);
    g.strokeStyle = gelap; g.lineWidth = 4*u; g.strokeRect(3*u, 3*u, 58*u, 58*u);
    isi(terang, 27, 16, 10, 14);
    if (pola === 'laras') { isi(gelap, 0, 44, 64, 5); }
  } else if (pola === 'lilin') {
    isi(gelap, 0, 0, 64, 64);
    isi(W, 22, 18, 20, 42); isi(terang, 22, 18, 20, 6);
    g.fillStyle = '#ffd23f';
    g.beginPath(); g.ellipse(32*u, 11*u, 5*u, 8*u, 0, 0, Math.PI*2); g.fill();
  } else if (pola === 'pagar') {
    isi(gelapTerang(W,0.55), 0, 0, 64, 64);
    isi(W, 6, 4, 10, 56); isi(W, 48, 4, 10, 56);
    isi(W, 0, 16, 64, 8); isi(W, 0, 40, 64, 8);
    bintik(gelap, 20, 3);
  } else if (pola === 'pintu') {
    isi(W, 8, 0, 48, 64);
    g.strokeStyle = W2; g.lineWidth = 4*u;
    g.strokeRect(15*u, 7*u, 34*u, 22*u); g.strokeRect(15*u, 37*u, 34*u, 20*u);
    isi('#2a2a2e', 46, 31, 5, 5);
  } else if (pola === 'buku') {
    isi(W, 0, 0, 64, 64);
    const warnaBuku = ['#a83226','#3355b8','#3f7a2e','#e3c51f','#7a3fa0','#e07b24'];
    for (const y of [8, 38]) {
      isi(gelap, 0, y+20, 64, 5);
      for (let x = 4; x < 58; x += 8) isi(warnaBuku[Math.floor(rnd()*6)], x, y, 6, 20);
    }
  } else if (pola === 'tungku' || pola === 'mesin' || pola === 'meja' || pola === 'piston') {
    bintik(gelap, 45, 5); bintik(terang, 30, 4);
    isi(gelap, 0, 0, 64, 12);
    if (pola === 'tungku') { isi('#1c1410', 16, 26, 32, 24); isi('#ff8c1a', 22, 42, 20, 5); }
    if (pola === 'mesin') { g.strokeStyle = gelap; g.lineWidth = 4*u; g.strokeRect(12*u, 20*u, 40*u, 32*u); isi(terang, 27, 31, 10, 10); }
    if (pola === 'piston') { isi('#c8a86a', 0, 0, 64, 16); isi(gelap, 0, 16, 64, 4); }
  } else if (pola === 'tnt') {
    isi('#e8e0d0', 0, 20, 64, 24);
    isi('#2a2a2e', 12, 28, 8, 8); isi('#2a2a2e', 28, 28, 8, 8); isi('#2a2a2e', 44, 28, 8, 8);
    bintik(gelap, 30, 4);
  } else if (pola === 'target') {
    isi('#f0e8da', 0, 0, 64, 64);
    for (const [r, c] of [[28,'#c83a26'],[20,'#f0e8da'],[12,'#c83a26']]) {
      g.fillStyle = c; g.beginPath(); g.arc(32*u, 32*u, r*u, 0, Math.PI*2); g.fill();
    }
  } else if (pola === 'labu' || pola === 'labu-ukir' || pola === 'melon') {
    for (let x = 0; x < 64; x += 10) isi(gelap, x, 0, 3, 64);
    isi('#3f7a2e', 28, 0, 8, 7);
    if (pola === 'labu-ukir') {
      isi('#3a2408', 14, 24, 10, 10); isi('#3a2408', 40, 24, 10, 10);
      isi('#3a2408', 16, 44, 32, 7);
    }
  } else if (pola === 'magma' || pola === 'sculk' || pola === 'ametis') {
    bintik(gelap, 80, 7); bintik(W2, 55, 5); bintik(terang, 30, 4);
  } else if (pola === 'jamur' || pola === 'sarang' || pola === 'madu' || pola === 'slime') {
    bintik(gelap, 60, 6); bintik(terang, 45, 5);
    if (def.warna2) bintik(W2, 24, 7);
    if (pola === 'sarang') { g.strokeStyle = gelap; g.lineWidth = 3*u;
      for (let y = 10; y < 64; y += 16) { g.beginPath(); g.moveTo(0, y*u); g.lineTo(S, y*u); g.stroke(); } }
  } else if (pola === 'pilar' || pola === 'garis') {
    for (let x = 0; x < 64; x += 12) isi(gelap, x, 0, 4, 64);
    bintik(terang, 35, 4);
    if (pola === 'pilar') { isi(gelap, 0, 0, 64, 8); isi(gelap, 0, 56, 64, 8); }
  } else if (pola === 'ubin' || pola === 'pahat') {
    isi(gelap, 0, 0, 64, 64);
    isi(W, 3, 3, 27, 27); isi(W, 34, 3, 27, 27); isi(W, 3, 34, 27, 27); isi(W, 34, 34, 27, 27);
    bintik(terang, 30, 4);
  } else if (pola === 'pasir' || pola === 'pasir-batu' || pola === 'pasir-jiwa') {
    bintik(gelap, 90, 4); bintik(terang, 70, 3);
    if (pola === 'pasir-batu') { isi(gelap, 0, 0, 64, 8); isi(gelap, 0, 56, 64, 8); }
    if (pola === 'pasir-jiwa') { isi(gelap, 14, 20, 10, 12); isi(gelap, 40, 20, 10, 12); isi(gelap, 24, 42, 16, 6); }
  } else if (pola === 'jerami' || pola === 'tulang') {
    for (let y = 0; y < 64; y += 8) isi(y % 16 ? gelap : terang, 0, y, 64, 3);
    if (pola === 'tulang') { isi(gelap, 28, 0, 8, 64); }
  } else {
    // polos, bintik, beton, bubuk, terakota, tanah, batu, obsidian, dll
    bintik(gelap, pola === 'beton' ? 22 : 75, 5);
    bintik(terang, pola === 'beton' ? 18 : 50, 4);
    if (def.warna2) bintik(W2, 30, 4);
  }
  if (S >= 128 && pola !== 'kaca' && pola !== 'panel-kaca' && pola !== 'es') {
    bintik('rgba(255,255,255,.07)', 160, 2);
    bintik('rgba(0,0,0,.07)', 160, 2);
  }
  if (mode === 'atas') {
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 4*u;
    g.strokeRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2*u;
    g.strokeRect(3*u, 3*u, 58*u, 58*u);
  }
  if (mode === 'luar' && pola !== 'kaca' && pola !== 'panel-kaca') {
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3*u;
    g.strokeRect(1*u, 1*u, 62*u, 62*u);
  }
}
// Ikon alat: gagang diagonal + kepala sesuai jenis, warna bahan.
function gambarAlat(g, def, S = 64) {
  const u = S / 64;
  g.clearRect(0, 0, S, S);
  g.lineCap = 'round';
  if (def.id === 'flint') {
    g.fillStyle = '#6b7280';
    g.beginPath(); g.moveTo(10*u,46*u); g.lineTo(30*u,26*u); g.lineTo(40*u,36*u); g.lineTo(22*u,54*u); g.closePath(); g.fill();
    g.strokeStyle = '#d8dde3'; g.lineWidth = 7*u;
    g.beginPath(); g.moveTo(36*u,14*u); g.quadraticCurveTo(52*u,20*u,54*u,38*u); g.stroke();
    g.strokeStyle = '#ff8c1a'; g.lineWidth = 4*u;
    for (const [x1,y1,x2,y2] of [[46,42,52,50],[52,36,60,40],[40,48,42,58]]) {
      g.beginPath(); g.moveTo(x1*u,y1*u); g.lineTo(x2*u,y2*u); g.stroke();
    }
    return;
  }
  if (def.senjata) {
    // Siluet senjata tampak samping, gambar sendiri per jenis.
    const badan = def.warna, aksen = def.warna2 || '#8a6a42';
    g.fillStyle = badan; g.strokeStyle = badan; g.lineCap = 'round';
    const kotak = (x, y, w, h, warna = badan) => {
      g.fillStyle = warna; g.fillRect(x * u, y * u, w * u, h * u);
    };
    if (def.senjata === 'pistol') {
      kotak(14, 24, 34, 9); kotak(44, 27, 8, 5);
      g.save(); g.translate(22 * u, 32 * u); g.rotate(0.28);
      kotak(-4, 0, 9, 20, aksen); g.restore();
      kotak(30, 33, 7, 8);
    } else if (def.senjata === 'smg') {
      kotak(10, 26, 36, 10); kotak(46, 29, 12, 5);
      kotak(16, 20, 8, 7); // bidikan belakang
      g.save(); g.translate(34 * u, 36 * u); g.rotate(0.12);
      kotak(-3.5, 0, 7, 17); g.restore(); // magasin lurus
      g.save(); g.translate(18 * u, 36 * u); g.rotate(0.3);
      kotak(-4, 0, 8, 14, aksen); g.restore();
      kotak(40, 36, 12, 5, aksen);
    } else if (def.senjata === 'rifle') {
      kotak(6, 27, 38, 9); kotak(44, 30, 16, 4);
      kotak(24, 20, 12, 6); // carry handle / bidikan
      g.save(); g.translate(30 * u, 36 * u); g.rotate(0.22);
      kotak(-3.5, 0, 7, 16); g.restore(); // magasin melengkung
      g.save(); g.translate(14 * u, 36 * u); g.rotate(0.32);
      kotak(-4, 0, 8, 14, aksen); g.restore();
      kotak(2, 29, 8, 7, aksen); // popor
      kotak(40, 35, 14, 5, aksen); // handguard
    } else if (def.senjata === 'shotgun') {
      kotak(8, 27, 34, 9); kotak(42, 28, 18, 6);
      kotak(42, 36, 13, 5, aksen); // pompa kayu
      g.save(); g.translate(16 * u, 36 * u); g.rotate(0.3);
      kotak(-4, 0, 8, 15, aksen); g.restore();
      kotak(2, 29, 9, 8, aksen);
    } else { // sniper
      kotak(8, 28, 32, 8); kotak(40, 30, 20, 3.5);
      kotak(20, 19, 16, 6); // scope
      kotak(25, 25, 3, 4); kotak(31, 25, 3, 4);
      g.save(); g.translate(28 * u, 36 * u); g.rotate(0.15);
      kotak(-3.5, 0, 7, 12); g.restore();
      g.save(); g.translate(14 * u, 36 * u); g.rotate(0.3);
      kotak(-4, 0, 8, 14, aksen); g.restore();
      kotak(1, 27, 10, 10, aksen); // popor besar
      g.strokeStyle = badan; g.lineWidth = 3.5 * u;
      g.beginPath(); g.moveTo(48 * u, 34 * u); g.lineTo(44 * u, 46 * u);
      g.moveTo(48 * u, 34 * u); g.lineTo(53 * u, 46 * u); g.stroke(); // bipod
    }
    return;
  }
  g.strokeStyle = '#8a6a42'; g.lineWidth = 7*u;
  g.beginPath(); g.moveTo(18*u, 54*u); g.lineTo(42*u, 30*u); g.stroke();
  g.strokeStyle = def.warna; g.fillStyle = def.warna; g.lineWidth = 8*u;
  if (def.alat === 'beliung') {
    g.beginPath(); g.moveTo(14*u,26*u); g.quadraticCurveTo(36*u,6*u,56*u,18*u); g.stroke();
  } else if (def.alat === 'kapak') {
    g.beginPath(); g.moveTo(38*u,12*u); g.lineTo(56*u,18*u); g.lineTo(50*u,36*u); g.lineTo(36*u,30*u); g.closePath(); g.fill();
  } else if (def.alat === 'sekop') {
    g.beginPath(); g.ellipse(48*u,18*u,10*u,13*u,0.7,0,Math.PI*2); g.fill();
  } else if (def.alat === 'pedang') {
    g.lineWidth = 9*u;
    g.beginPath(); g.moveTo(34*u,34*u); g.lineTo(56*u,8*u); g.stroke();
    g.strokeStyle = '#5d4630'; g.lineWidth = 6*u;
    g.beginPath(); g.moveTo(28*u,28*u); g.lineTo(38*u,40*u); g.stroke();
  } else { // cangkul
    g.beginPath(); g.moveTo(34*u,22*u); g.lineTo(56*u,16*u); g.lineTo(54*u,28*u); g.lineTo(38*u,30*u); g.closePath(); g.fill();
  }
}

function teksturBlok(jenis, mode, varian = 0) {
  // 128px agar pola blok kaya dan tajam di preset Tinggi seperti
  // pratinjau; pelukis pola memang dirancang berskala.
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = jenis.length * 7919 + mode.length * 104729 + varian * 31337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const acak = (warna, n, ukuran) => {
    g.fillStyle = warna;
    for (let i = 0; i < n; i++) g.fillRect(rnd() * 64, rnd() * 64, ukuran, ukuran);
  };
  const defItem = ITEM_BY_ID[jenis];
  const polaLegacy = ['tanah-lama','batu','kayu-lama','obsidian','netherrack'];
  if (defItem && !polaLegacy.includes(defItem.pola)) {
    gambarPola(g, defItem, mode, varian, 128);
    const texBaru = new THREE.CanvasTexture(c);
    texBaru.magFilter = THREE.NearestFilter;
    texBaru.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texBaru.colorSpace = THREE.SRGBColorSpace;
    return texBaru;
  }
  g.scale(2, 2); // pelukis legacy di bawah memakai ruang koordinat 64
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
  } else if (jenis === 'obsidian') {
    // Kaca vulkanik gelap keunguan: dasar hampir hitam, serpihan ungu
    // dan garis faset diagonal. Tekstur prosedural buatan sendiri.
    g.fillStyle = '#1c1026'; g.fillRect(0, 0, 64, 64);
    acak('#2e1a45', 70, 6); acak('#3f2560', 45, 4); acak('#5b3a86', 18, 3);
    g.strokeStyle = 'rgba(124,84,180,.5)'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      const x = rnd() * 64, y = rnd() * 64;
      g.moveTo(x, y); g.lineTo(x + 10 + rnd() * 16, y + 14 + rnd() * 18);
      g.stroke();
    }
    if (mode === 'luar') { // kilau tepi hanya blok yang berdiri sendiri
      g.strokeStyle = 'rgba(167,124,230,.45)'; g.lineWidth = 3;
      g.strokeRect(1, 1, 62, 62);
    }
  } else if (jenis === 'netherrack') {
    // Batu merah gelap berbercak khas Nether, prosedural buatan sendiri.
    g.fillStyle = '#5f231c'; g.fillRect(0, 0, 64, 64);
    acak('#7a3327', 90, 6); acak('#471811', 80, 5); acak('#93402c', 40, 4);
    acak('#2e0f0a', 26, 3);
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
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// Material dibuat malas (lazy) per jenis blok yang benar-benar
// dipasang dan di-cache: 505 item tidak membuat ribuan tekstur di awal.
const blockMaterials = {};
function bahanBlok(jenis, mode, v = 0) {
  blockMaterials[jenis] ??= {};
  if (!blockMaterials[jenis][mode]) {
    const def = BLOCK_TYPES[jenis];
    // 4 varian pola agar blok bersebelahan tidak terlihat mengulang pola sama
    blockMaterials[jenis][mode] = [0, 1, 2, 3].map(varian => {
      // Material standar: sisi blok terbaca dimensional di cahaya
      // hangat, kaca/es berkilau kena matahari, logam sedikit memantul.
      const kaca = def.pola === 'kaca' || def.pola === 'panel-kaca' || def.pola === 'es';
      const logam = def.pola === 'mineral' || def.pola === 'bijih';
      const m = new THREE.MeshStandardMaterial({
        map: teksturBlok(jenis, mode, varian),
        roughness: kaca ? 0.08 : logam ? 0.38 : 0.92,
        metalness: logam ? 0.45 : 0
      });
      if (def.transparan) {
        m.transparent = true;
        m.opacity = def.pola === 'kaca' || def.pola === 'panel-kaca' ? 0.45 : 0.78;
        m.depthWrite = false;
      }
      if (def.cahaya > 0) {
        // Blok menyala bercahaya lebih kuat seperti pratinjau; cahaya
        // titik sungguhannya diurus cahayaBlokPool.
        m.emissive = new THREE.Color(def.warna);
        m.emissiveIntensity = def.cahaya * 1.15;
      }
      return m;
    });
  }
  return blockMaterials[jenis][mode][v];
}
const varianBlok = (x, y, z) => Math.abs(Math.round(x * 7 + y * 13 + z * 29)) % 4;
const blockGeo = new THREE.BoxGeometry(1, 1, 1);
const kunciBlok = (x, y, z) => `${x},${y},${z}`;
const ARAH_SISI = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// Perbarui material 6 sisi satu blok berdasarkan tetangga sejenisnya:
// sisi yang menempel blok sejenis = sambung (menyatu), sisanya luar/atas.
function segarkanTeksturBlok(mesh) {
  if (!mesh) return;
  // Blok non-kotak memakai material bentuknya sendiri, tanpa tekstur
  // sambung antar blok.
  if (mesh.userData.bentuk && mesh.userData.bentuk !== 'kubus') return;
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
  (mesh.userData.meshKubus || mesh).material = ARAH_SISI.map(([dx, dy, dz], i) => {
    const menempel = sejenis(dx, dy, dz);
    if (i === 2) return bahanBlok(jenis, terhubung ? 'atasSambung' : 'atas', v);
    if (i === 3) return bahanBlok(jenis, 'sambung', v);
    // Sisi samping: strip rumput hanya bila di atasnya TIDAK ada blok
    // sejenis (blok paling atas). Blok tanah di bawahnya polos tanah
    // menyatu, tanpa strip dan tanpa garis pemisah antar blok.
    if (jenis === 'tanah') {
      return bahanBlok(jenis, atasSejenis ? 'sambung' : 'rumput', v);
    }
    // Batu/kayu: terhubung ke blok sejenis arah mana pun = tanpa sekat/garis.
    return bahanBlok(jenis, terhubung || menempel ? 'sambung' : 'luar', v);
  });
}
function segarkanTetanggaBlok(x, y, z) {
  for (const [dx, dy, dz] of ARAH_SISI) {
    segarkanTeksturBlok(blocks.get(kunciBlok(x + dx, y + dy, z + dz)));
  }
}
// ---------- Bentuk blok non-kotak (21 Des 2026) ----------
// Keluarga yang di Minecraft memang bukan kubus dibuat sesuai
// bentuknya: pagar tiang+palang menyambung ke tetangga, pintu panel
// tipis setinggi 1,9, panel kaca lembaran tipis, karpet tipis di
// lantai, kasur rendah berbantal, spanduk bertiang, lentera kecil
// tergantung. Geometri kotak di-cache dan dipakai bersama agar ringan
// di HP. orientasi 0 = lembaran membentang sumbu x, 1 = sumbu z.
const geoKotakCache = new Map();
function geoKotak(sx, sy, sz) {
  const kunci = `${sx},${sy},${sz}`;
  if (!geoKotakCache.has(kunci)) {
    geoKotakCache.set(kunci, new THREE.BoxGeometry(sx, sy, sz));
  }
  return geoKotakCache.get(kunci);
}
const bahanGelap = new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.7 });
const bahanPutih = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.95 });
function bagianBlok(grup, sx, sy, sz, x, y, z, bahan) {
  const m = new THREE.Mesh(geoKotak(sx, sy, sz), bahan);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  grup.add(m);
  return m;
}
function buatBentukBlok(jenis, orientasi = 0, bahanPaksa = null) {
  const def = BLOCK_TYPES[jenis];
  const bentuk = def.bentuk || 'kubus';
  const bahan = bahanPaksa || bahanBlok(jenis, 'luar', 0);
  const g = new THREE.Group();
  if (bentuk === 'kubus') {
    const m = new THREE.Mesh(blockGeo, bahan);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    g.userData.meshKubus = m;
  } else if (bentuk === 'pagar') {
    bagianBlok(g, 0.26, 1, 0.26, 0, 0, 0, bahan); // tiang tengah
    bagianBlok(g, 0.34, 0.1, 0.34, 0, 0.5, 0, bahan); // tutup tiang
    // Empat lengan palang, ditampilkan hanya ke arah tetangga yang
    // bisa disambung (pagar lain atau blok kubus), seperti Minecraft.
    g.userData.lenganPagar = {};
    for (const [nama, putar] of [['px', 0], ['pz', -Math.PI / 2],
        ['nx', Math.PI], ['nz', Math.PI / 2]]) {
      const lengan = new THREE.Group();
      lengan.rotation.y = putar;
      bagianBlok(lengan, 0.42, 0.14, 0.1, 0.3, 0.22, 0, bahan);
      bagianBlok(lengan, 0.42, 0.14, 0.1, 0.3, -0.18, 0, bahan);
      lengan.visible = false;
      g.add(lengan);
      g.userData.lenganPagar[nama] = lengan;
    }
  } else if (bentuk === 'pintu') {
    bagianBlok(g, 0.92, 1.9, 0.16, 0, 0.45, 0, bahan);
    bagianBlok(g, 0.09, 0.09, 0.1, 0.32, 0.3, 0.12, bahanPaksa || bahanGelap);
    g.rotation.y = orientasi * Math.PI / 2;
  } else if (bentuk === 'panel') {
    bagianBlok(g, 1, 1, 0.1, 0, 0, 0, bahan);
    bagianBlok(g, 1, 0.09, 0.16, 0, 0.46, 0, bahan);
    bagianBlok(g, 1, 0.09, 0.16, 0, -0.46, 0, bahan);
    g.rotation.y = orientasi * Math.PI / 2;
  } else if (bentuk === 'karpet') {
    bagianBlok(g, 1, 0.07, 1, 0, -0.465, 0, bahan);
  } else if (bentuk === 'kasur') {
    bagianBlok(g, 1, 0.5, 1, 0, -0.25, 0, bahan);
    bagianBlok(g, 0.8, 0.14, 0.34, 0, 0.05, -0.28, bahanPaksa || bahanPutih);
    g.rotation.y = orientasi * Math.PI / 2;
  } else if (bentuk === 'spanduk') {
    bagianBlok(g, 0.08, 1, 0.08, 0, 0, -0.02, bahanPaksa || bahanGelap);
    bagianBlok(g, 0.84, 0.07, 0.07, 0, 0.47, 0.02, bahanPaksa || bahanGelap);
    bagianBlok(g, 0.72, 0.9, 0.06, 0, -0.02, 0.08, bahan);
    g.rotation.y = orientasi * Math.PI / 2;
  } else if (bentuk === 'lentera') {
    bagianBlok(g, 0.42, 0.5, 0.42, 0, -0.03, 0, bahan);
    bagianBlok(g, 0.52, 0.09, 0.52, 0, 0.27, 0, bahanPaksa || bahanGelap);
    bagianBlok(g, 0.46, 0.07, 0.46, 0, -0.3, 0, bahanPaksa || bahanGelap);
    bagianBlok(g, 0.06, 0.2, 0.06, 0, 0.4, 0, bahanPaksa || bahanGelap);
  }
  return g;
}
// Pagar menyambung ke pagar lain dan blok kubus di sisi yang sama.
function segarkanBentukBlok(mesh) {
  if (!mesh || mesh.userData.bentuk !== 'pagar') return;
  const { x, y, z } = mesh.userData.posisiAwal;
  const bisaSambung = (dx, dz) => {
    const t = blocks.get(kunciBlok(x + dx, y, z + dz));
    return !!(t && (t.userData.bentuk === 'pagar' || t.userData.bentuk === 'kubus'));
  };
  const lengan = mesh.userData.lenganPagar;
  if (!lengan) return;
  lengan.px.visible = bisaSambung(1, 0);
  lengan.nx.visible = bisaSambung(-1, 0);
  lengan.pz.visible = bisaSambung(0, 1);
  lengan.nz.visible = bisaSambung(0, -1);
}
function segarkanBentukTetangga(x, y, z) {
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    segarkanBentukBlok(blocks.get(kunciBlok(x + dx, y, z + dz)));
  }
}
// Raycaster Three.js tetap mengenai mesh tak terlihat (lengan pagar
// yang sedang disembunyikan), jadi hasil raycast disaring manual.
function hitTerlihat(hit) {
  let o = hit.object;
  while (o) { if (!o.visible) return false; o = o.parent; }
  return true;
}
// Orientasi lembaran mengikuti arah hadap player saat memasang:
// menghadap sumbu z = lembaran membentang x (0), menghadap sumbu x = 1.
function orientasiPasang() {
  return Math.abs(Math.sin(facing)) > Math.abs(Math.cos(facing)) ? 1 : 0;
}
function tambahBlok(jenis, x, y, z, animasi = false, orientasi = 0) {
  const kunci = kunciBlok(x, y, z);
  if (blocks.has(kunci)) return null;
  const def = BLOCK_TYPES[jenis];
  const mesh = buatBentukBlok(jenis, orientasi);
  mesh.position.set(x, y, z);
  mesh.userData = {
    ...mesh.userData,
    isBlock: true, jenis, kunci,
    posisiAwal: new THREE.Vector3(x, y, z),
    orientasi, bentuk: def.bentuk || 'kubus',
    tabrak: tabrakUntuk(def.bentuk, orientasi)
  };
  mesh.traverse(o => { if (o.isMesh) o.userData.blokInduk = mesh; });
  scene.add(mesh);
  blocks.set(kunci, mesh);
  for (const portal of [...portals]) {
    if (portal.interiorKeys.includes(kunci)) matikanPortal(portal, 'terhalang');
  }
  segarkanTeksturBlok(mesh);
  segarkanTetanggaBlok(x, y, z);
  segarkanBentukBlok(mesh);
  segarkanBentukTetangga(x, y, z);
  if (animasi) { mesh.scale.setScalar(0.55); placingAnims.push({ mesh, t: 0 }); }
  // Blok player dan NPC sama-sama disinkronkan agar dunia bersama
  // konsisten; blok yang sedang diterapkan dari player lain tidak
  // ditulis ulang.
  if (!mpMenerapkanRemote) mpSinkronBlok(jenis, x, y, z, orientasi);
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

// Hologram blok: bayangan transparan di tile tujuan pasang, mengikuti
// arah kamera secara real-time. Muncul hanya saat slot blok dipilih dan
// posisi pasang valid; tap Pasang memasang persis di hologram ini.
const hologramBahan = {};
function bahanHologram(jenis) {
  if (!hologramBahan[jenis]) {
    hologramBahan[jenis] = ['luar', 'luar', 'atas', 'sambung', 'luar', 'luar'].map(mode => {
      const m = bahanBlok(jenis, mode, 0).clone();
      m.transparent = true; m.opacity = 0.45; m.depthWrite = false;
      return m;
    });
  }
  return hologramBahan[jenis];
}
const hologram = new THREE.Group();
let hologramIsi = null; // grup bentuk blok yang akan dipasang
const hologramTepi = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
hologramTepi.renderOrder = 6;
hologram.add(hologramTepi);
hologram.visible = false;
scene.add(hologram);
let hologramJenis = null;
let hologramOrientasi = -1;
// Hologram mengikuti bentuk + orientasi blok yang akan dipasang.
function segarkanHologram(jenis, orientasi) {
  if (jenis === hologramJenis && orientasi === hologramOrientasi) return;
  hologramJenis = jenis;
  hologramOrientasi = orientasi;
  if (hologramIsi) hologram.remove(hologramIsi);
  hologramIsi = buatBentukBlok(jenis, orientasi, bahanHologram(jenis)[0]);
  if (BLOCK_TYPES[jenis].bentuk === 'kubus' && hologramIsi.userData.meshKubus) {
    hologramIsi.userData.meshKubus.material = bahanHologram(jenis);
    hologramIsi.userData.meshKubus.scale.setScalar(0.98);
  }
  if (hologramIsi.userData.lenganPagar) {
    Object.values(hologramIsi.userData.lenganPagar)
      .forEach(lengan => { lengan.visible = true; });
  }
  hologramIsi.traverse(o => {
    if (o.isMesh) { o.renderOrder = 5; o.castShadow = false; o.receiveShadow = false; }
  });
  hologram.add(hologramIsi);
  const t = tabrakUntuk(BLOCK_TYPES[jenis].bentuk, orientasi);
  hologramTepi.scale.set(t.hx * 2, t.y1 - t.y0, t.hz * 2);
  hologramTepi.position.y = (t.y0 + t.y1) / 2;
}
const JARAK_PASANG = 7.5; // jangkauan pasang dari mata player (blok)

// Sel tujuan pasang valid? Di dalam map, belum terisi, kotak tabrakan
// bentuknya tidak menembus badan player (sel tepat di bawah kaki saat
// melompat tetap boleh, karpet tipis di kaki juga boleh). Pintu
// setinggi 1,9 butuh sel di atasnya kosong, dan blok tidak boleh
// dipasang menembus bagian atas pintu.
function selPasangValid(x, y, z, jenis = itemAktifBlok()) {
  if (Math.abs(x - originDimensi()) > BUILD_BOUND || Math.abs(z) > BUILD_BOUND) return false;
  if (y < 0.5 || y > BUILD_MAX_Y) return false;
  if (blocks.has(kunciBlok(x, y, z))) return false;
  const bawah = blocks.get(kunciBlok(x, y - 1, z));
  if (bawah && bawah.userData.bentuk === 'pintu') return false;
  const bentuk = jenis && BLOCK_TYPES[jenis] ? BLOCK_TYPES[jenis].bentuk : 'kubus';
  if (bentuk === 'pintu' && blocks.has(kunciBlok(x, y + 1, z))) return false;
  const t = tabrakUntuk(bentuk, orientasiPasang());
  if (Math.abs(x - player.position.x) < BADAN_R + t.hx
      && Math.abs(z - player.position.z) < BADAN_R + t.hz
      && y + t.y0 < player.position.y + BADAN_TINGGI
      && y + t.y1 > player.position.y + 0.1) return false;
  return true;
}
// Tile tujuan pasang mengikuti arah pandang kamera (tengah layar):
// raycast ke blok (menempel sisi/atasnya seperti Minecraft) atau ke
// tanah kosong (tile mana pun dalam jangkauan, snap ke grid) — tidak
// lagi memaksa di depan karakter. Di udara + kamera ke bawah = sel
// tepat di bawah kaki. Null bila tidak valid / di luar jangkauan.
function hitungSelPasang() {
  const jenis = itemAktifBlok();
  if (!jenis || !BLOCK_TYPES[jenis] || !started) return null;
  if (!grounded && camPitch > 0.18) {
    const x = Math.floor(player.position.x) + 0.5;
    const z = Math.floor(player.position.z) + 0.5;
    const y = Math.floor(player.position.y + 0.02) - 0.5;
    return selPasangValid(x, y, z) ? { x, y, z } : null;
  }
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  raycaster.far = 40;
  const hits = raycaster.intersectObjects(
    [...blocks.values(), ground, ...(groundNether ? [groundNether] : [])], true)
    .filter(hitTerlihat);
  if (!hits.length) return null;
  const hit = hits[0];
  let x, y, z;
  if (hit.object === ground || hit.object === groundNether) {
    x = Math.floor(hit.point.x) + 0.5;
    z = Math.floor(hit.point.z) + 0.5;
    y = 0.5;
  } else {
    if (!hit.face) return null;
    const induk = hit.object.userData.blokInduk || hit.object;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    x = induk.position.x + Math.round(n.x);
    y = induk.position.y + Math.round(n.y);
    z = induk.position.z + Math.round(n.z);
  }
  const mata = new THREE.Vector3(player.position.x,
    player.position.y + 1.58, player.position.z);
  if (mata.distanceTo(new THREE.Vector3(x, y, z)) > JARAK_PASANG) return null;
  return selPasangValid(x, y, z) ? { x, y, z } : null;
}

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
  const posisiHancur = mesh.userData.posisiAwal.clone();
  spawnPartikel(mesh.position, mesh.userData.jenis, 42, true);
  mainkanSuaraBlok(mesh.userData.jenis, 'Hancur', { volume: 0.6, pitch: 0.92 + Math.random() * 0.16 });
  blocks.delete(mesh.userData.kunci);
  for (const portal of [...portals]) {
    if (portal.frameKeys.includes(mesh.userData.kunci)) matikanPortal(portal, 'rangka');
  }
  segarkanTetanggaBlok(mesh.userData.posisiAwal.x,
    mesh.userData.posisiAwal.y, mesh.userData.posisiAwal.z);
  segarkanBentukTetangga(mesh.userData.posisiAwal.x,
    mesh.userData.posisiAwal.y, mesh.userData.posisiAwal.z);
  scene.remove(mesh);
  if (targetBlock === mesh) { targetBlock = null; targetHit = null; }
  breakTarget = null;
  breakProgress = 0;
  crackOverlay.visible = false;
  highlight.visible = false;
  if (!mpMenerapkanRemote) {
    mpSinkronHapusBlok(posisiHancur.x, posisiHancur.y, posisiHancur.z);
  }
}


// ---------- Sound effect CC0 dari Kenney (internet) ----------
// File di assets/audio/ diunduh dari paket Kenney Impact Sounds dan
// Interface Sounds, lisensi CC0 1.0 (pemetaan di assets/audio/SOURCES.md).
// Bukan dari zip Haru dan bukan suara game terkenal.
const SFX_FILES = {
  langkah: 'assets/audio/langkah.ogg',
  // Suara blok per bahan: tanah lunak, batu keras/mining, kayu plank.
  tanahHancur: 'assets/audio/tanah-hancur.ogg',
  tanahPasang: 'assets/audio/tanah-pasang.ogg',
  batuHancur: 'assets/audio/batu-hancur.ogg',
  batuPasang: 'assets/audio/batu-pasang.ogg',
  kayuHancur: 'assets/audio/kayu-hancur.ogg',
  kayuPasang: 'assets/audio/kayu-pasang.ogg',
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
// Nama SFX blok sesuai bahan: sfxBlok('batu','Hancur') -> 'batuHancur'.
// Suara punch/pukul dihapus atas permintaan Haru; yang tersisa hancur + pasang.
function sfxBlok(jenis, aksi) {
  // Suara mengikuti bahan item: tanah, batu, kayu, atau kaca.
  const bahan = (BLOCK_TYPES[jenis] && BLOCK_TYPES[jenis].bahan) || 'tanah';
  return bahan + aksi;
}
function suaraKaca(aksi) {
  if (!audioCtx || suaraMati) return;
  const now = audioCtx.currentTime;
  const dur = aksi === 'Hancur' ? 0.28 : 0.14;
  const buf = audioCtx.createBuffer(1, Math.ceil(audioCtx.sampleRate * dur), audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
  }
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = 4200;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.34, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(filter).connect(gain).connect(masterGain);
  src.start();
  const ping = audioCtx.createOscillator();
  ping.type = 'sine'; ping.frequency.value = 2600 + Math.random() * 900;
  const g2 = audioCtx.createGain();
  g2.gain.setValueAtTime(0.08, now);
  g2.gain.exponentialRampToValueAtTime(0.001, now + dur);
  ping.connect(g2).connect(masterGain);
  ping.start(); ping.stop(now + dur);
}
function mainkanSuaraBlok(jenis, aksi, opsi) {
  if (BLOCK_TYPES[jenis] && BLOCK_TYPES[jenis].bahan === 'kaca') suaraKaca(aksi);
  else mainkanSfx(sfxBlok(jenis, aksi), opsi);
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
  btnSuara.innerHTML = (suaraMati ? '<svg class="ikon-ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3.5L12 18V6L7.5 10H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>' : '<svg class="ikon-ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3.5L12 18V6L7.5 10H4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/></svg>') + '<span class="label-tombol">' + (suaraMati ? 'Suara mati' : 'Suara') + '</span>';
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
    const t = mesh.userData.tabrak;
    if (t.tembus) continue; // karpet tidak menghalangi jalan
    const b = mesh.userData.posisiAwal;
    if (Math.abs(px - b.x) < BADAN_R + t.hx
        && Math.abs(pz - b.z) < BADAN_R + t.hz
        && py < b.y + t.y1 && py + BADAN_TINGGI > b.y + t.y0) return mesh;
  }
  return null;
}
// Tinggi pijakan di bawah titik (x,z) untuk kaki setinggi py:
// permukaan blok tertinggi yang tidak di atas kaki, atau tanah 0.
// Karpet tipis boleh dinaiki melangkah (pijakan sampai 0,3 di atas
// kaki) agar tidak tersangkut saat berjalan di atasnya.
function tinggiPijakan(px, py, pz) {
  let pijakan = 0;
  for (const mesh of blocks.values()) {
    const t = mesh.userData.tabrak;
    const b = mesh.userData.posisiAwal;
    if (Math.abs(px - b.x) < BADAN_R + t.hx && Math.abs(pz - b.z) < BADAN_R + t.hz) {
      const atas = b.y + t.y1;
      const batasNaik = t.tembus ? 0.3 : 0.02;
      if (atas <= py + batasNaik && atas > pijakan) pijakan = atas;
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
let grupAtas = null;     // badan atas (jongkok tanpa menggerakkan kaki)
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
// Sayap Arutala Putih (22 Des 2026, design disetujui Haru): di darat
// terlipat jadi perisai di punggung, double jump membuka sayap dan
// terbang mengikuti POV asli kamera. Badan ikut condong natural.
let sayapDipakai = false;
try { sayapDipakai = localStorage.getItem('ks3d-sayap-dipakai') === '1'; } catch (e) {}
let terbang = false;      // sedang terbang pakai sayap
let flyBlend = 0;         // 0 pose darat, 1 pose terbang (transisi badan)
let bukaSayap = 0;        // 0 perisai terlipat, 1 sayap terbuka penuh
let kepakPhase = 0;       // fase kepakan sayap
let ampKepak = 0;         // amplitudo kepakan halus mengikuti keadaan
let pitchBadan = 0;       // condong badan terbang (rad, + = ke depan)
let bankBadan = 0;        // miring banking saat berbelok (rad)
let kecepatanMaju = 0;    // kecepatan terbang ke depan (momentum)
const velTerbangXZ = { x: 0, z: 0 }; // kecepatan horizontal terbang halus

const loader = new GLTFLoader();
// Material tak terlihat kamera tapi tetap melempar bayangan penuh (POV).
const matBayanganSaja = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const FILES = {
  cowok: 'assets/characters/male_default_blocky.glb?v=202612202045',
  cewek: 'assets/characters/female_default_blocky.glb?v=202612202045',
  muse: 'assets/characters/muse_default_blocky.glb?v=202612202045'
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
  // Pivot harus dibuat di parent part saat ini (bisa grupAtas jongkok),
  // bukan selalu di root: dulu mata player dibuat setelah grupAtas,
  // posisinya dikurangi dua kali dan mata jatuh ke baju/dada.
  const parent = part.parent || root;
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().expandByObject(part);
  const center = parent.worldToLocal(box.getCenter(new THREE.Vector3()));
  const pivot = new THREE.Group();
  pivot.position.copy(center);
  parent.add(pivot);
  pivot.updateWorldMatrix(true, false);
  pivot.attach(part); // pertahankan posisi dunia part persis
  return pivot;
}

// Grup badan atas untuk jongkok: semua bagian kecuali pivot kaki
// dimasukkan ke grup berporos di pinggul (y=0,68). Jongkok menurunkan
// + mencondongkan grup ini saja; kaki tetap menapak tanah, tidak miring
// seluruh badan dan telapak tidak nembus tanah seperti cara lama
// (model.position.y -0,3 + model.rotation.x 0,3 memutar kaki juga).
const PINGGUL_Y = 0.68;
function buatGrupAtas(root, legL, legR) {
  const atas = new THREE.Group();
  atas.position.y = PINGGUL_Y;
  root.add(atas);
  for (const anak of [...root.children]) {
    if (anak === atas || anak === legL || anak === legR) continue;
    root.remove(anak);
    anak.position.y -= PINGGUL_Y;
    atas.add(anak);
  }
  return atas;
}
function terapkanJongkok(atas, blend) {
  if (!atas) return;
  atas.position.y = PINGGUL_Y - blend * 0.24; // badan turun wajar
  atas.rotation.x = blend * 0.16;             // condong halus ke depan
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
    // Grup jongkok dibuat TERAKHIR agar pivot mata/mulut ikut terbawa
    // ke badan atas dan tetap di kepala, bukan jatuh ke baju.
    grupAtas = buatGrupAtas(model, limbs.legL, limbs.legR);
    if (limbs.armR) limbs.armR.add(peganganPlayer);
    peganganId = undefined;
    segarkanPegangan();
    player.add(model);
    pasangSayapLokal(); // sayap menempel lagi bila karakter dimuat ulang
  } catch (e) {
    console.error('Gagal memuat karakter', e);
    loading.textContent = 'Gagal memuat karakter, coba muat ulang halaman.';
    return;
  }
  loading.classList.add('hidden');
}

// ---------- Item di tangan (21 Des 2026) ----------
// Slot hotbar terpilih dipegang tangan kanan player: blok tampil
// sebagai miniatur bentuknya, alat tampil bentuk alatnya, slot
// kosong tangan kosong. Ikut ayunan punch/pasang yang sudah ada,
// terlihat di orang ketiga, bayangan POV, dan POV (lenganPov).
const bahanGagang = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 });
// Model senjata prosedural low-poly buatan sendiri (22 Des 2026):
// laras menghadap +Z, gagang ke -Y. Grup diputar x=+1,32 agar
// laras lurus ke depan saat lengan kanan terangkat membidik
// (rotasi lengan -1,32). userData.muzzle = titik ujung laras
// untuk muzzle flash + awal tracer.
function buatBentukSenjata(def) {
  const g = new THREE.Group();
  const badan = new THREE.MeshStandardMaterial({
    color: parseInt(def.warna.slice(1), 16), roughness: 0.42, metalness: 0.55 });
  const aksen = new THREE.MeshStandardMaterial({
    color: parseInt((def.warna2 || '#8a6a42').slice(1), 16),
    roughness: 0.65, metalness: 0.25 });
  const hitam = new THREE.MeshStandardMaterial({
    color: 0x1d2026, roughness: 0.5, metalness: 0.5 });
  const silinder = (r, panjang, x, y, z, bahan) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, panjang, 10), bahan);
    m.rotation.x = Math.PI / 2; // sumbu silinder jadi Z
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const gagang = (x, y, z, bahan = aksen) => {
    const m = bagianBlok(g, 0.055, 0.17, 0.075, x, y, z, bahan);
    m.rotation.x = 0.32; // miring ke belakang seperti grip pistol
    return m;
  };
  let muzzleZ = 0.3, muzzleY = 0.05;
  if (def.senjata === 'pistol') {
    bagianBlok(g, 0.055, 0.085, 0.34, 0, 0.055, 0.08, badan); // slide
    bagianBlok(g, 0.05, 0.05, 0.3, 0, 0.0, 0.06, hitam); // rangka bawah
    silinder(0.021, 0.07, 0, 0.055, 0.28, hitam); // ujung laras
    bagianBlok(g, 0.014, 0.035, 0.02, 0, 0.115, 0.22, hitam); // bidikan depan
    gagang(0, -0.09, -0.05);
    muzzleZ = 0.33; muzzleY = 0.055;
  } else if (def.senjata === 'smg') {
    bagianBlok(g, 0.065, 0.11, 0.42, 0, 0.04, 0.02, badan); // receiver
    silinder(0.024, 0.2, 0, 0.055, 0.32, hitam); // laras + peredam
    bagianBlok(g, 0.075, 0.085, 0.16, 0, 0.03, 0.2, aksen); // handguard
    const mag = bagianBlok(g, 0.045, 0.24, 0.07, 0, -0.13, 0.1, hitam);
    mag.rotation.x = 0.1;
    gagang(0, -0.1, -0.12);
    bagianBlok(g, 0.05, 0.07, 0.16, 0, 0.03, -0.26, hitam); // popor lipat
    bagianBlok(g, 0.016, 0.05, 0.03, 0, 0.12, 0.16, hitam); // bidikan
    muzzleZ = 0.44; muzzleY = 0.055;
  } else if (def.senjata === 'rifle') {
    bagianBlok(g, 0.065, 0.115, 0.4, 0, 0.04, -0.02, badan);
    silinder(0.02, 0.34, 0, 0.06, 0.36, hitam); // laras panjang
    bagianBlok(g, 0.08, 0.09, 0.24, 0, 0.035, 0.22, aksen); // handguard
    bagianBlok(g, 0.03, 0.045, 0.2, 0, 0.12, 0.02, hitam); // rel atas
    const mag = bagianBlok(g, 0.045, 0.23, 0.075, 0, -0.12, 0.06, hitam);
    mag.rotation.x = 0.24; // magasin melengkung
    gagang(0, -0.1, -0.16);
    const popor = bagianBlok(g, 0.055, 0.11, 0.24, 0, 0.01, -0.32, aksen);
    popor.rotation.x = -0.08;
    muzzleZ = 0.55; muzzleY = 0.06;
  } else if (def.senjata === 'shotgun') {
    bagianBlok(g, 0.07, 0.115, 0.34, 0, 0.04, -0.04, badan); // receiver
    silinder(0.032, 0.44, 0, 0.065, 0.32, hitam); // laras besar
    silinder(0.024, 0.4, 0, 0.005, 0.3, badan); // tabung magasin
    bagianBlok(g, 0.085, 0.075, 0.18, 0, -0.005, 0.3, aksen); // pompa kayu
    gagang(0, -0.1, -0.16);
    const popor = bagianBlok(g, 0.06, 0.13, 0.26, 0, 0.0, -0.33, aksen);
    popor.rotation.x = -0.1;
    bagianBlok(g, 0.016, 0.03, 0.02, 0, 0.11, 0.48, hitam);
    muzzleZ = 0.56; muzzleY = 0.065;
  } else { // sniper
    bagianBlok(g, 0.065, 0.11, 0.42, 0, 0.04, -0.04, badan);
    silinder(0.019, 0.5, 0, 0.065, 0.42, hitam); // laras sangat panjang
    silinder(0.03, 0.09, 0, 0.065, 0.68, hitam); // muzzle brake
    silinder(0.035, 0.24, 0, 0.165, 0.02, hitam); // scope
    silinder(0.042, 0.05, 0, 0.165, 0.15, hitam); // lensa depan scope
    bagianBlok(g, 0.03, 0.05, 0.03, 0, 0.11, 0.09, hitam);
    bagianBlok(g, 0.03, 0.05, 0.03, 0, 0.11, -0.05, hitam);
    const mag = bagianBlok(g, 0.045, 0.16, 0.07, 0, -0.09, 0.02, hitam);
    mag.rotation.x = 0.12;
    gagang(0, -0.1, -0.18);
    const popor = bagianBlok(g, 0.06, 0.15, 0.3, 0, 0.005, -0.36, aksen);
    popor.rotation.x = -0.06;
    // Bipod dua kaki di depan
    for (const sisi of [-1, 1]) {
      const kaki = bagianBlok(g, 0.02, 0.2, 0.02, sisi * 0.055, -0.1, 0.42, hitam);
      kaki.rotation.z = sisi * 0.42;
    }
    muzzleZ = 0.74; muzzleY = 0.065;
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, muzzleY, muzzleZ);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.senjata = def.senjata;
  g.rotation.x = 1.32;
  g.position.set(0, 0.02, 0.03);
  return g;
}
function buatBentukAlat(def) {
  if (def.senjata) return buatBentukSenjata(def);
  const g = new THREE.Group();
  const bahan = new THREE.MeshStandardMaterial({
    color: parseInt(def.warna.slice(1), 16), roughness: 0.45, metalness: 0.35 });
  if (def.alat === 'flint') {
    bagianBlok(g, 0.2, 0.27, 0.11, -0.05, 0.1, 0, bahan);
    bagianBlok(g, 0.16, 0.21, 0.1, 0.13, 0.02, 0.05, bahanGelap);
    const percik = new THREE.MeshStandardMaterial({
      color: 0xff8c1a, emissive: 0xff6a00, emissiveIntensity: 1.4 });
    bagianBlok(g, 0.07, 0.07, 0.07, 0.05, 0.3, 0.08, percik);
    return g;
  }
  bagianBlok(g, 0.07, 0.62, 0.07, 0, 0.08, 0, bahanGagang); // gagang
  if (def.alat === 'beliung') {
    bagianBlok(g, 0.54, 0.09, 0.09, 0, 0.42, 0, bahan);
    const ujungL = bagianBlok(g, 0.2, 0.08, 0.08, -0.32, 0.34, 0, bahan);
    ujungL.rotation.z = 0.65;
    const ujungR = bagianBlok(g, 0.2, 0.08, 0.08, 0.32, 0.34, 0, bahan);
    ujungR.rotation.z = -0.65;
  } else if (def.alat === 'kapak') {
    bagianBlok(g, 0.3, 0.36, 0.06, 0.17, 0.36, 0, bahan);
    bagianBlok(g, 0.12, 0.12, 0.1, 0, 0.42, 0, bahan);
  } else if (def.alat === 'sekop') {
    bagianBlok(g, 0.25, 0.32, 0.05, 0, 0.52, 0, bahan);
  } else if (def.alat === 'pedang') {
    bagianBlok(g, 0.1, 0.68, 0.04, 0, 0.58, 0, bahan);
    bagianBlok(g, 0.32, 0.07, 0.1, 0, 0.22, 0, bahanGelap);
  } else if (def.alat === 'cangkul') {
    bagianBlok(g, 0.36, 0.08, 0.08, 0.13, 0.42, 0, bahan);
    bagianBlok(g, 0.08, 0.24, 0.06, 0.28, 0.3, 0, bahan);
  }
  g.rotation.x = -0.45; // condong ke depan seperti dipegang siap pakai
  return g;
}
const SKALA_PEGANGAN = {
  kubus: 0.34, pagar: 0.42, pintu: 0.3, panel: 0.38,
  karpet: 0.44, kasur: 0.38, spanduk: 0.36, lentera: 0.52
};
function buatPegangan(id) {
  if (!id || !ITEM_BY_ID[id]) return null;
  const def = ITEM_BY_ID[id];
  let isi;
  if (def.blok) {
    isi = buatBentukBlok(id, 0);
    if (isi.userData.lenganPagar) {
      Object.values(isi.userData.lenganPagar)
        .forEach(lengan => { lengan.visible = true; });
    }
    isi.scale.setScalar(SKALA_PEGANGAN[def.bentuk] || 0.34);
    isi.rotation.y = 0.45;
    isi.position.y = 0.04;
  } else {
    isi = buatBentukAlat(def);
    isi.scale.setScalar(def.senjata ? 0.95 : 0.85);
  }
  isi.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.userData.lenganPov = true; // tetap terlihat saat POV
      o.userData.matAsli = o.material;
    }
  });
  return isi;
}
// Ujung tangan kanan relatif pivot bahu: lengan berakhir y=-0,71.
const peganganPlayer = new THREE.Group();
peganganPlayer.position.set(0, -0.74, 0.1);
let peganganId = undefined;
function segarkanPegangan() {
  const id = itemAktifId();
  if (id === peganganId) return;
  peganganId = id;
  peganganPlayer.clear();
  const isi = buatPegangan(id);
  if (isi) peganganPlayer.add(isi);
}
function segarkanPeganganBot(bot, id) {
  if (!bot.pegangan || bot.peganganId === id) return;
  bot.peganganId = id;
  bot.pegangan.clear();
  const isi = buatPegangan(id);
  if (isi) bot.pegangan.add(isi);
}

// ---------- Sayap Arutala Putih (22 Des 2026) ----------
// Model satu berkas ringan (tools/buat-sayap-arutala-game.py dari
// design Sculta natural yang disetujui Haru): pose dasar perisai,
// morph target "terbang" pose terbuka, bulu digabung 6 segmen
// (kiri/kanan x pangkal/tengah/ujung) agar kepakan bergelombang
// pangkal ke ujung, plus alas pangkal punggung yang
// membungkus punggung. Dimuat malas hanya saat ada yang memakai
// sayap, jadi preset Ringan dan pemain tanpa sayap tidak terbebani.
//
// Perbaikan tempelan (22 Des 2026, screenshot Haru: pangkal sayap
// melayang terpisah dari punggung saat terbang): penyebabnya sayap
// menempel di akar model, sedangkan torso ada di grupAtas yang
// berputar melawan condong terbang (-0,24 rad) dan bergerak saat
// jongkok, jadi punggung bergeser menjauhi pangkal sayap. Sekarang
// sayap menempel di grupAtas yang sama dengan torso, origin
// diturunkan ke tulang belikat dan digeser masuk ke permukaan
// punggung, alas pangkal membungkus badan, dan banking tidak lagi
// diterapkan dua kali ke grup sayap.
const SAYAP_FILE = 'assets/props/sayap-arutala-putih.glb?v=202612221315';
// Origin sayap di koordinat model: tengah punggung di antara tulang
// belikat setinggi bahu (torso belakang z=-0,17, pangkal sayap masuk
// sampai z=-0,10 agar rapat tanpa celah). Di grupAtas y dikurangi
// PINGGUL_Y karena grup itu berporos di pinggul.
const SAYAP_POSISI = { x: 0, y: 1.30, z: -0.10 };
const SAYAP_SKALA = 0.90;
let sayapTemplate = null;   // grup template hasil muat GLB
let sayapMemuat = null;     // promise muat yang sedang berjalan
let sayapLokal = null;      // record sayap karakter sendiri
function muatSayapTemplate() {
  if (sayapTemplate) return Promise.resolve(sayapTemplate);
  if (!sayapMemuat) {
    sayapMemuat = loader.loadAsync(SAYAP_FILE).then(gltf => {
      sayapTemplate = gltf.scene;
      return sayapTemplate;
    }).catch(e => {
      console.warn('Gagal memuat Sayap Arutala Putih', e);
      sayapMemuat = null;
      return null;
    });
  }
  return sayapMemuat;
}
// Buat salinan sayap untuk satu karakter (lokal / pemain lain).
function buatSayap() {
  if (!sayapTemplate) return null;
  const group = sayapTemplate.clone(true);
  group.position.set(SAYAP_POSISI.x, SAYAP_POSISI.y, SAYAP_POSISI.z);
  group.scale.setScalar(SAYAP_SKALA);
  const segmen = [];
  group.traverse(o => {
    if (!o.isMesh) return;
    // Bayangan hanya dari segmen bulu; alas pangkal/permata menempel
    // di badan, bayangannya tidak terlihat dan hanya menambah beban
    // gambar ulang peta bayangan tiap frame.
    o.castShadow = /^sayap_(kiri|kanan)_seg\d$/.test(o.name);
    o.userData.sayapPov = true; // ujung sayap boleh terlihat di tepi POV
    o.userData.matAsli = o.material;
    const cocok = /^sayap_(kiri|kanan)_seg(\d)$/.exec(o.name);
    if (cocok) {
      segmen.push({ mesh: o, sisi: cocok[1] === 'kanan' ? 1 : -1,
        seg: Number(cocok[2]) });
      if (o.morphTargetInfluences) o.morphTargetInfluences[0] = 0;
    }
    if (o.name === 'rangka_tengah_permata') group.userData.permata = o;
  });
  return { group, segmen };
}
// Animasikan satu sayap: buka 0=perisai 1=terbuka, kepakan
// bergelombang pangkal->ujung, banking, goyangan hidup halus.
function animasiSayap(sayap, { buka, fase, amp, bank, goyang, t }) {
  if (!sayap) return;
  const bukaHalus = buka * buka * (3 - 2 * buka); // smoothstep
  for (const s of sayap.segmen) {
    if (s.mesh.morphTargetInfluences) {
      s.mesh.morphTargetInfluences[0] = bukaHalus;
    }
    // Kepakan: segmen ujung tertinggal fase dari pangkal (gelombang).
    const kepak = Math.sin(fase - s.seg * 0.85) * 0.40 * amp
      + Math.sin(fase * 0.5 - s.seg * 0.4) * 0.05 * bukaHalus;
    s.mesh.rotation.z = s.sisi * kepak;
    // Sapuan ke belakang mengikuti kepakan, tidak kaku lurus.
    s.mesh.rotation.x = -Math.cos(fase - s.seg * 0.85) * 0.10 * amp;
    s.mesh.rotation.y = s.sisi * Math.sin(fase - s.seg * 0.85) * 0.05 * amp;
  }
  // Pose perisai ikut napas/langkah. Banking TIDAK diterapkan lagi
  // di sini: badan (model) sudah miring banking dan sayap menempel
  // di grupAtas torso, menerapkannya lagi membuat sayap miring dua
  // kali lipat dan pangkalnya lepas dari punggung saat berbelok.
  sayap.group.rotation.z = goyang;
  sayap.group.rotation.x = Math.sin(t * 1.9) * 0.018 * (1 - bukaHalus)
    - bukaHalus * 0.06;
  const permata = sayap.group.userData.permata;
  if (permata) {
    const denyut = 1 + (0.10 * bukaHalus + 0.16 * amp)
      * (0.5 + 0.5 * Math.sin(fase));
    permata.scale.setScalar(denyut);
  }
}
// Tempelkan sayap ke grupAtas (grup torso) karakter, bukan akar
// model: torso berputar melawan condong terbang dan bergerak saat
// jongkok di grup itu, jadi sayap harus ikut grup yang sama agar
// pangkalnya selalu rapat di punggung di semua pose. Posisi y
// disesuaikan poros pinggul grupAtas.
function pasangSayapKe(sayap, grupAtasKarakter, modelKarakter) {
  if (!sayap) return;
  const induk = grupAtasKarakter || modelKarakter;
  if (!induk) return;
  sayap.group.position.set(SAYAP_POSISI.x,
    SAYAP_POSISI.y - (grupAtasKarakter ? PINGGUL_Y : 0), SAYAP_POSISI.z);
  if (sayap.group.parent !== induk) induk.add(sayap.group);
}
async function pasangSayapLokal() {
  if (!sayapDipakai || !model) return;
  await muatSayapTemplate();
  if (!sayapDipakai || !model) return;
  if (!sayapLokal) sayapLokal = buatSayap();
  pasangSayapKe(sayapLokal, grupAtas, model);
}
const btnSayap = document.getElementById('btn-sayap');
function segarkanTombolSayap() {
  if (!btnSayap) return;
  const label = btnSayap.querySelector('.label-tombol');
  if (label) {
    label.textContent = sayapDipakai
      ? 'Sayap Arutala Putih: dipakai' : 'Sayap Arutala Putih';
  }
  btnSayap.setAttribute('aria-pressed', String(sayapDipakai));
  btnSayap.setAttribute('aria-label', sayapDipakai
    ? 'Lepas Sayap Arutala Putih' : 'Pakai Sayap Arutala Putih');
}
if (btnSayap) {
  btnSayap.addEventListener('click', () => {
    sayapDipakai = !sayapDipakai;
    try {
      localStorage.setItem('ks3d-sayap-dipakai', sayapDipakai ? '1' : '0');
    } catch (e) {}
    segarkanTombolSayap();
    if (sayapDipakai) {
      pasangSayapLokal();
      showToast('Sayap Arutala Putih dipakai. Lompat dua kali untuk terbang!');
    } else {
      if (sayapLokal) sayapLokal.group.removeFromParent();
      if (terbang) { terbang = false; velY = Math.min(velY, 0); }
      showToast('Sayap Arutala Putih dilepas.');
    }
  });
  segarkanTombolSayap();
}

// ---------- Senjata tembak + health + recoil (22 Des 2026) ----------
// Permintaan Haru: pistol, SMG, rifle, shotgun, sniper, tombol
// tembak, health, damage sesuai senjata, dan recoil jangan lupa.
// Senjata diambil dari katalog tab Alat ke hotbar. Cadangan peluru
// tak terbatas biar santai, tetapi magasin + reload tetap ada.
// Health pemain/NPC 100, headshot x1,8, damage menurun sesudah
// jarak efektif, regen sesudah 6 detik tidak kena, mati respawn
// di spawn dengan kebal 3 detik. Multiplayer: senjata di tangan
// dan bit tembak/mati + HP lewat presence, damage antar pemain
// lewat chat ter-encode @dmg (rules Firestore yang ada tidak
// berubah); client-authoritative, jadi jujur saja ini untuk main
// santai bareng teman, bukan anti-cheat.
const SENJATA = {
  pistol: { nama: 'Pistol', damage: 18, jeda: 0.20, otomatis: false,
    magasin: 12, reload: 1.1, jarak: 70, efektif: 30, sebar: 0.007,
    recoil: 0.014, recoilSamping: 0.004, kick: 0.55, peluru: 1,
    suara: { dur: 0.13, filter: 3200, gain: 0.5, thump: 150 } },
  smg: { nama: 'SMG', damage: 9, jeda: 0.083, otomatis: true,
    magasin: 32, reload: 1.6, jarak: 50, efektif: 22, sebar: 0.021,
    recoil: 0.009, recoilSamping: 0.006, kick: 0.4, peluru: 1,
    suara: { dur: 0.09, filter: 3800, gain: 0.42, thump: 180 } },
  rifle: { nama: 'Rifle', damage: 16, jeda: 0.125, otomatis: true,
    magasin: 30, reload: 1.8, jarak: 95, efektif: 55, sebar: 0.009,
    recoil: 0.017, recoilSamping: 0.005, kick: 0.7, peluru: 1,
    suara: { dur: 0.16, filter: 2600, gain: 0.58, thump: 120 } },
  shotgun: { nama: 'Shotgun', damage: 9, jeda: 0.9, otomatis: false,
    magasin: 6, reload: 2.3, jarak: 34, efektif: 12, sebar: 0.05,
    recoil: 0.055, recoilSamping: 0.01, kick: 1.6, peluru: 8,
    suara: { dur: 0.3, filter: 1500, gain: 0.8, thump: 75 } },
  sniper: { nama: 'Sniper', damage: 90, jeda: 1.8, otomatis: false,
    magasin: 5, reload: 2.6, jarak: 170, efektif: 120, sebar: 0.02,
    sebarScope: 0.0006, recoil: 0.10, recoilSamping: 0.008, kick: 2.2,
    peluru: 1, suara: { dur: 0.5, filter: 2100, gain: 0.85, thump: 60 } }
};
const HP_MAKS = 100;
let hpPlayer = HP_MAKS;
let playerMati = false;
let kebalSampai = 0;          // performance.now() batas kebal spawn
let terakhirKena = -99999;    // performance.now() terakhir kena damage
let triggerTembak = false;    // tombol tembak / klik / F ditahan
let tembakTepi = false;       // baru ditekan (untuk senjata semi)
let bidikDitahan = false;     // hasil gabungan klik kanan + Q di bawah
let bidikMouseDitahan = false;
let bidikKeyboardDitahan = false;
function segarkanBidik() {
  bidikDitahan = bidikMouseDitahan || bidikKeyboardDitahan;
}
let scopeAktif = false;       // toggle Scope sniper di HP
let cooldownTembak = 0;
let reloadSisa = 0;           // >0 sedang reload
let reloadSenjataId = null;
let terakhirTembak = -99999;
let recoilPitch = 0;          // sentakan kamera naik sementara (rad)
let recoilYaw = 0;            // sentakan kamera menyamping sementara
let bloomTembak = 0;          // sebaran membesar saat tembak otomatis lama
let kickSenjata = 0;          // sentakan visual senjata di tangan 0..~2
let aimBlend = 0;             // pose membidik lengan 0..1
const ammoSenjata = {};
for (const [id, s] of Object.entries(SENJATA)) ammoSenjata[id] = s.magasin;
const bidikAktif = () => !!senjataAktifId() && (bidikDitahan || scopeAktif);
const btnTembak = document.getElementById('btn-tembak');
const btnBidik = document.getElementById('btn-bidik');
const hudStatus = document.getElementById('hud-status');
const hudHealthIsi = document.getElementById('hud-health-isi');
const hudHealthAngka = document.getElementById('hud-health-angka');
const hudAmmo = document.getElementById('hud-ammo');
const hitmarkerEl = document.getElementById('hitmarker');
const indikatorKenaEl = document.getElementById('indikator-kena');
const overlayKenaEl = document.getElementById('overlay-kena');
const overlayScopeEl = document.getElementById('overlay-scope');
const overlayMatiEl = document.getElementById('overlay-mati');
let hitmarkerSisa = 0, indikatorKenaSisa = 0, overlayKenaKuat = 0;

function segarkanHudHealth() {
  const persen = Math.max(0, Math.min(100, hpPlayer));
  if (hudHealthIsi) {
    hudHealthIsi.style.width = persen + '%';
    hudHealthIsi.classList.toggle('rendah', persen <= 30);
  }
  if (hudHealthAngka) hudHealthAngka.textContent = String(Math.ceil(persen));
}
function segarkanHudSenjata() {
  const id = senjataAktifId();
  // Dipanggil juga oleh pilihSlot(0) sebelum `started` dideklarasikan,
  // jadi status mulai dibaca dari HUD health yang tampil saat start().
  const sudahMulai = hudStatus && !hudStatus.classList.contains('hidden');
  if (btnTembak) {
    // Desktop menembak pakai klik kiri, tombol tembak sentuh disembunyikan.
    const tampilTembak = sudahMulai && id && !modeInputDesktop;
    btnTembak.classList.toggle('hidden', !tampilTembak);
    btnTembak.style.display = tampilTembak ? 'flex' : '';
  }
  if (btnBidik) {
    const tampil = sudahMulai && id === 'sniper' && !modeInputDesktop;
    btnBidik.classList.toggle('hidden', !tampil);
    btnBidik.style.display = tampil ? 'flex' : '';
    btnBidik.classList.toggle('aktif', scopeAktif);
    btnBidik.setAttribute('aria-pressed', String(scopeAktif));
  }
  if (id !== 'sniper' && scopeAktif) scopeAktif = false;
  if (hudAmmo) {
    hudAmmo.classList.toggle('hidden', !id);
    if (id) {
      const s = SENJATA[id];
      hudAmmo.textContent = reloadSisa > 0 && reloadSenjataId === id
        ? `${s.nama} — reload…`
        : `${s.nama}  ${ammoSenjata[id]} / ${s.magasin}  ∞`;
      hudAmmo.classList.toggle('reload', reloadSisa > 0);
      hudAmmo.setAttribute('aria-label',
        `Amunisi ${s.nama} ${ammoSenjata[id]} dari ${s.magasin}, `
        + (modeInputDesktop ? 'tekan R untuk reload' : 'tap untuk reload'));
    }
  }
  segarkanHudHealth();
}

// --- Suara senjata sintesis WebAudio (tanpa aset luar) ---
let noiseBufferTembak = null;
function suaraTembak(id, volume = 1) {
  if (!audioCtx || suaraMati || !SENJATA[id]) return;
  const s = SENJATA[id].suara;
  const now = audioCtx.currentTime;
  if (!noiseBufferTembak) {
    noiseBufferTembak = audioCtx.createBuffer(
      1, Math.ceil(audioCtx.sampleRate * 0.6), audioCtx.sampleRate);
    const d = noiseBufferTembak.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBufferTembak;
  src.playbackRate.value = 0.92 + Math.random() * 0.16;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(s.filter, now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(220, s.filter * 0.16), now + s.dur);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(s.gain * volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + s.dur);
  src.connect(filter).connect(gain).connect(masterGain);
  src.start(); src.stop(now + s.dur + 0.02);
  // Dentuman rendah di dada, makin besar senjata makin dalam.
  const osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(s.thump, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(32, s.thump * 0.45), now + s.dur * 1.15);
  const g2 = audioCtx.createGain();
  g2.gain.setValueAtTime(s.gain * 0.75 * volume, now);
  g2.gain.exponentialRampToValueAtTime(0.001, now + s.dur * 1.2);
  osc.connect(g2).connect(masterGain);
  osc.start(); osc.stop(now + s.dur * 1.25);
}
function suaraKlikSenjata(jenis) {
  if (!audioCtx || suaraMati) return;
  const now = audioCtx.currentTime;
  const bunyi = (tunda, freq, dur, vol) => {
    const osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vol, now + tunda);
    g.gain.exponentialRampToValueAtTime(0.001, now + tunda + dur);
    osc.connect(g).connect(masterGain);
    osc.start(now + tunda); osc.stop(now + tunda + dur + 0.01);
  };
  if (jenis === 'kosong') bunyi(0, 1400, 0.045, 0.12);
  else if (jenis === 'reload') {
    bunyi(0, 700, 0.05, 0.14); bunyi(0.16, 480, 0.06, 0.16);
    bunyi(0.34, 950, 0.05, 0.15);
  } else if (jenis === 'kena') bunyi(0, 1900, 0.05, 0.1);
  else if (jenis === 'mati') {
    bunyi(0, 320, 0.22, 0.18); bunyi(0.2, 210, 0.3, 0.18);
    bunyi(0.45, 130, 0.45, 0.16);
  } else if (jenis === 'respawn') {
    bunyi(0, 440, 0.12, 0.12); bunyi(0.13, 660, 0.16, 0.12);
  }
}

// --- Efek tembakan: tracer, muzzle flash, partikel, angka damage ---
const tracerPool = [];
{
  const geoTracer = new THREE.CylinderGeometry(0.009, 0.009, 1, 5, 1, true);
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(geoTracer, new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    tracerPool.push({ mesh: m, life: 0, maks: 0.07 });
  }
}
let tracerBerikut = 0;
function spawnTracer(dari, ke, warna = 0xffd27a) {
  const arah = ke.clone().sub(dari);
  const panjang = arah.length();
  if (panjang < 0.05) return;
  const tr = tracerPool[tracerBerikut++ % tracerPool.length];
  tr.mesh.position.copy(dari).addScaledVector(arah, 0.5);
  tr.mesh.scale.set(1, panjang, 1);
  tr.mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), arah.normalize());
  tr.mesh.material.color.set(warna);
  tr.mesh.material.opacity = 0.85;
  tr.mesh.visible = true;
  tr.life = tr.maks;
}
let teksturFlash = null;
const flashPool = [];
function spawnMuzzleFlash(posisi, skala = 0.4) {
  if (!teksturFlash) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,255,230,1)');
    grad.addColorStop(0.25, 'rgba(255,200,80,0.95)');
    grad.addColorStop(0.6, 'rgba(255,120,20,0.45)');
    grad.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const sudut = i * Math.PI / 4;
      const r = i % 2 ? 26 : 62;
      const x = 64 + Math.cos(sudut) * r, y = 64 + Math.sin(sudut) * r;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath(); g.fill();
    teksturFlash = new THREE.CanvasTexture(c);
  }
  let f = flashPool.find(x => x.life <= 0);
  if (!f) {
    if (flashPool.length >= 10) return;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: teksturFlash, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending }));
    sprite.visible = false;
    scene.add(sprite);
    f = { sprite, life: 0 };
    flashPool.push(f);
  }
  f.sprite.position.copy(posisi);
  f.sprite.scale.setScalar(skala * (0.85 + Math.random() * 0.4));
  f.sprite.material.rotation = Math.random() * Math.PI;
  f.sprite.material.opacity = 1;
  f.sprite.visible = true;
  f.life = 0.045;
}
const cahayaTembak = new THREE.PointLight(0xffb050, 0, 9, 1.8);
scene.add(cahayaTembak);
function spawnPartikelWarna(posisi, warna, jumlah, kuat = 1.6) {
  for (let i = 0; i < jumlah; i++) {
    const m = new THREE.Mesh(particleGeo,
      new THREE.MeshLambertMaterial({ color: warna }));
    m.position.copy(posisi).add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24,
      (Math.random() - 0.5) * 0.24));
    particles.push({
      mesh: m, life: 0, maxLife: 0.35 + Math.random() * 0.4,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * kuat, Math.random() * kuat * 0.8,
        (Math.random() - 0.5) * kuat),
      spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9)
    });
    scene.add(m);
  }
}
const angkaDamagePool = [];
function spawnAngkaDamage(posisi, nilai, kepala) {
  let a = angkaDamagePool.find(x => x.life <= 0);
  if (!a) {
    if (angkaDamagePool.length >= 10) return;
    const el = document.createElement('div');
    el.className = 'angka-damage hidden';
    document.getElementById('ui').appendChild(el);
    a = { el, pos: new THREE.Vector3(), life: 0 };
    angkaDamagePool.push(a);
  }
  a.pos.copy(posisi);
  a.life = 0.75;
  a.el.textContent = String(Math.round(nilai));
  a.el.classList.toggle('kepala', !!kepala);
  a.el.classList.remove('hidden');
}
function tampilHitmarker(kepala, mati) {
  if (!hitmarkerEl) return;
  hitmarkerEl.classList.toggle('kena-kepala', !!kepala && !mati);
  hitmarkerEl.classList.toggle('mati', !!mati);
  hitmarkerEl.classList.remove('hidden');
  hitmarkerSisa = mati ? 0.28 : 0.12;
  suaraKlikSenjata('kena');
}

// --- Geometri bidikan & tabrakan peluru ---
function arahBidikan() {
  const pitch = camPitch - recoilPitch;
  const yaw = camYaw + recoilYaw;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  return new THREE.Vector3(
    fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch)).normalize();
}
function posisiMata() {
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const maju = 0.12 + flyBlend * 0.28;
  return player.position.clone().add(new THREE.Vector3(
    fx * maju, 1.58 - sneakBlend * 0.26 - flyBlend * 0.45, fz * maju));
}
function posisiMuzzleLokal() {
  const isi = peganganPlayer.children[0];
  if (isi && isi.userData.muzzle) {
    const p = new THREE.Vector3();
    isi.userData.muzzle.getWorldPosition(p);
    return p;
  }
  return posisiMata().add(arahBidikan().multiplyScalar(0.5));
}
// Ray vs kapsul badan tegak (kaki..kepala). Balikan {jarak, kepala, titik}.
function rayKenaBadan(origin, dir, kaki, maksJarak) {
  const a = kaki.clone(); a.y += 0.22;
  const b = kaki.clone(); b.y += 1.62;
  const ab = b.clone().sub(a);
  const ao = origin.clone().sub(a);
  const abLen2 = ab.lengthSq();
  const tSeg = THREE.MathUtils.clamp(
    (dir.dot(ab) * ao.dot(dir) - ao.dot(ab)) /
    Math.max(1e-6, abLen2 - dir.dot(ab) * dir.dot(ab)), 0, 1);
  // Selesaikan titik terdekat ray-segmen secara iteratif sederhana:
  let tRay = Math.max(0, ao.clone().negate().dot(dir));
  let titikSeg = a.clone().addScaledVector(ab, tSeg);
  for (let i = 0; i < 3; i++) {
    tRay = Math.max(0, titikSeg.clone().sub(origin).dot(dir));
    const tS = THREE.MathUtils.clamp(
      origin.clone().addScaledVector(dir, tRay).sub(a).dot(ab) / abLen2, 0, 1);
    titikSeg = a.clone().addScaledVector(ab, tS);
  }
  if (tRay > maksJarak) return null;
  const titikRay = origin.clone().addScaledVector(dir, tRay);
  if (titikRay.distanceTo(titikSeg) > 0.46) return null;
  return {
    jarak: tRay,
    kepala: titikSeg.y > kaki.y + 1.42,
    titik: titikSeg
  };
}
function damageJarak(s, jarak) {
  if (jarak <= s.efektif) return s.damage;
  const k = THREE.MathUtils.clamp(
    (jarak - s.efektif) / Math.max(1, s.jarak - s.efektif), 0, 1);
  return s.damage * (1 - k * 0.65); // turun sampai 35% di jarak maks
}

// --- Damage NPC ---
function lukaiBot(bot, damage, kepala, senjataId) {
  if (!bot || bot.mati) return false;
  bot.hp = Math.max(0, (bot.hp ?? HP_MAKS) - damage);
  spawnPartikelWarna(
    bot.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
    0xd63a2e, kepala ? 14 : 9, 2.0);
  // Terdorong mundur sedikit + kabur dari penembak.
  const dx = bot.group.position.x - player.position.x;
  const dz = bot.group.position.z - player.position.z;
  const panjang = Math.hypot(dx, dz) || 1;
  gerakHorizontal(bot.group.position, dx / panjang * 0.22, dz / panjang * 0.22);
  if (bot.hp <= 0) {
    bot.mati = true;
    bot.matiTimer = 1.5;
    bot.state = 'mati';
    if (bot.crack) bot.crack.visible = false;
    if (bot.isMuse) {
      sapaBot(bot, 'Aduh! Aku respawn dulu ya…');
      setTimeout(() => {
        if (started && dimensi === 'kampung' && !museBot && !musePending) {
          spawnBot('muse');
        }
      }, 3800);
    }
    showToast(`${namaBot(bot)} mati kena ${SENJATA[senjataId].nama}.`);
    return true;
  }
  if (!bot.isMuse && bot.state !== 'build') {
    bot.state = 'jalan';
    bot.mauLari = true;
    bot.target.set(
      THREE.MathUtils.clamp(bot.group.position.x + dx / panjang * 9, -BOUND, BOUND), 0,
      THREE.MathUtils.clamp(bot.group.position.z + dz / panjang * 9, -BOUND, BOUND));
    bot.belokTimer = 1.6;
    bot.belokBias = (Math.random() * 2 - 1) * 0.3;
  }
  return false;
}

// --- Damage pemain lokal (dari pemain lain lewat multiplayer) ---
function lukaiPlayer(damage, dariPosisi, namaPenyerang, senjataId, penyerangUid) {
  if (!started || playerMati || performance.now() < kebalSampai) return;
  damage = THREE.MathUtils.clamp(Number(damage) || 0, 0, 220);
  if (damage <= 0) return;
  hpPlayer = Math.max(0, hpPlayer - damage);
  terakhirKena = performance.now();
  overlayKenaKuat = Math.min(1, 0.35 + damage / 90);
  segarkanHudHealth();
  // Indikator arah: busur merah menghadap arah penembak relatif kamera.
  if (dariPosisi && indikatorKenaEl) {
    const sudutDunia = Math.atan2(
      dariPosisi.x - player.position.x, dariPosisi.z - player.position.z);
    const sudutKamera = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
    let rel = sudutDunia - sudutKamera;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    indikatorKenaEl.style.transform =
      `translate(-50%,-50%) rotate(${-rel}rad)`;
    indikatorKenaEl.classList.remove('hidden');
    indikatorKenaSisa = 0.85;
  }
  suaraKlikSenjata('mati'); // dentuman rendah singkat sebagai tanda kena
  if (hpPlayer <= 0) matiPlayer(namaPenyerang, senjataId, penyerangUid);
}
function matiPlayer(namaPenyerang, senjataId, penyerangUid) {
  if (playerMati) return;
  playerMati = true;
  triggerTembak = false;
  scopeAktif = false;
  if (terbang) { terbang = false; velY = 0; }
  const namaSenjata = SENJATA[senjataId] ? SENJATA[senjataId].nama : 'senjata';
  if (overlayMatiEl) {
    document.getElementById('overlay-mati-sub').textContent = namaPenyerang
      ? `Dikalahkan ${namaPenyerang} pakai ${namaSenjata}. Respawn di spawn…`
      : 'Respawn di spawn…';
    overlayMatiEl.classList.remove('hidden');
  }
  showToast(namaPenyerang
    ? `Kamu dikalahkan ${namaPenyerang} pakai ${namaSenjata}.`
    : 'Kamu mati. Respawn di spawn ya.');
  if (typeof mpKirimMati === 'function') {
    mpKirimMati(penyerangUid || '', senjataId || '');
  }
  if (typeof mpKirimPosisi === 'function') mpKirimPosisi(true);
  setTimeout(() => {
    playerMati = false;
    hpPlayer = HP_MAKS;
    if (dimensi !== 'kampung') {
      dimensi = 'kampung';
      terapkanSuasanaDimensi();
    }
    player.position.set(0, 0, 0);
    velY = 0; grounded = true;
    kecepatanMaju = 0; velTerbangXZ.x = 0; velTerbangXZ.z = 0;
    kebalSampai = performance.now() + 3000;
    terakhirKena = performance.now();
    overlayMatiEl?.classList.add('hidden');
    segarkanHudSenjata();
    suaraKlikSenjata('respawn');
    showToast('Respawn! Health penuh, kebal 3 detik.');
    if (typeof mpKirimPosisi === 'function') mpKirimPosisi(true);
  }, 1700);
}

// --- Menembak ---
const dmgAntreMp = new Map(); // uid -> {total, senjata, kepala}
function tembakSekali(id) {
  const s = SENJATA[id];
  if (ammoSenjata[id] <= 0) {
    suaraKlikSenjata('kosong');
    mulaiReload(id);
    return;
  }
  ammoSenjata[id]--;
  cooldownTembak = s.jeda;
  terakhirTembak = performance.now();
  suaraTembak(id, 1);
  const origin = posisiMata();
  const muzzle = posisiMuzzleLokal();
  spawnMuzzleFlash(muzzle, id === 'shotgun' || id === 'sniper' ? 0.62 : 0.4);
  if (tingkatEfek >= 1) {
    cahayaTembak.position.copy(muzzle);
    cahayaTembak.intensity = id === 'sniper' || id === 'shotgun' ? 26 : 14;
  }
  // Sebaran: bidik/scope paling rapat, bergerak/terbang lebih liar,
  // tembak otomatis lama makin menyebar (bloom).
  let sebar = id === 'sniper' && bidikAktif() ? s.sebarScope : s.sebar;
  if (bidikAktif() && id !== 'sniper') sebar *= 0.35;
  if (!grounded || terbang) sebar *= 1.7;
  else if (runBlend > 0.5) sebar *= 1.45;
  if (sneakBlend > 0.5 && grounded) sebar *= 0.7;
  sebar *= 1 + bloomTembak * 1.6;
  const dirDasar = arahBidikan();
  for (let p = 0; p < s.peluru; p++) {
    const dir = dirDasar.clone();
    dir.x += (Math.random() * 2 - 1) * sebar;
    dir.y += (Math.random() * 2 - 1) * sebar;
    dir.z += (Math.random() * 2 - 1) * sebar;
    dir.normalize();
    // Blok terdekat di jalur peluru.
    raycaster.set(origin, dir);
    raycaster.far = s.jarak;
    const hits = raycaster.intersectObjects([...blocks.values()], true)
      .filter(hitTerlihat);
    const hitBlok = hits[0] || null;
    const jarakBlok = hitBlok ? hitBlok.distance : Infinity;
    // Target badan terdekat sebelum blok.
    let target = null; // {jenis:'bot'|'remote', ref, kena}
    if (dimensi === 'kampung') {
      for (const bot of bots) {
        if (bot.mati) continue;
        const kena = rayKenaBadan(origin, dir, bot.group.position,
          Math.min(s.jarak, jarakBlok));
        if (kena && (!target || kena.jarak < target.kena.jarak)) {
          target = { jenis: 'bot', ref: bot, kena };
        }
      }
    }
    if (typeof mpRemote !== 'undefined') {
      for (const remote of mpRemote.values()) {
        if (remote.dimensi !== dimensi || remote.pendamping) continue;
        if ((remote.hp ?? HP_MAKS) <= 0) continue;
        const kena = rayKenaBadan(origin, dir, remote.group.position,
          Math.min(s.jarak, jarakBlok));
        if (kena && (!target || kena.jarak < target.kena.jarak)) {
          target = { jenis: 'remote', ref: remote, kena };
        }
      }
    }
    let titikAkhir;
    if (target) {
      titikAkhir = target.kena.titik.clone();
      let dmg = damageJarak(s, target.kena.jarak);
      if (target.kena.kepala) dmg *= 1.8;
      spawnAngkaDamage(titikAkhir, dmg, target.kena.kepala);
      if (target.jenis === 'bot') {
        const mati = lukaiBot(target.ref, dmg, target.kena.kepala, id);
        tampilHitmarker(target.kena.kepala, mati);
      } else {
        // Damage pemain lain dikirim teragregasi maks tiap 150 ms
        // agar kuota Firestore tidak jebol saat SMG menembak cepat.
        const antre = dmgAntreMp.get(target.ref.uid)
          || { total: 0, senjata: id, kepala: false };
        antre.total += dmg;
        antre.senjata = id;
        antre.kepala = antre.kepala || target.kena.kepala;
        dmgAntreMp.set(target.ref.uid, antre);
        spawnPartikelWarna(titikAkhir, 0xd63a2e, 8, 1.8);
        tampilHitmarker(target.kena.kepala,
          (target.ref.hp ?? HP_MAKS) - antre.total <= 0);
      }
    } else if (hitBlok) {
      titikAkhir = hitBlok.point.clone();
      spawnPartikelWarna(titikAkhir, 0xcbb98a, 6, 1.5);
      spawnPartikelWarna(titikAkhir, 0xffa63d, 3, 2.2);
    } else {
      titikAkhir = origin.clone().addScaledVector(dir, s.jarak);
    }
    spawnTracer(muzzle, titikAkhir);
  }
  // RECOIL: kamera terdorong naik + sedikit acak menyamping.
  // 35% jadi kenaikan permanen yang harus dilawan pemain menarik
  // bidikan turun, sisanya sentakan sementara yang pulih bertahap.
  // Senjata di tangan menyentak mundur-naik (kickSenjata).
  const faktorBidik = bidikAktif() ? 0.72 : 1;
  recoilPitch = Math.min(0.16, recoilPitch + s.recoil * 0.85 * faktorBidik);
  recoilYaw = THREE.MathUtils.clamp(
    recoilYaw + (Math.random() * 2 - 1) * s.recoilSamping, -0.05, 0.05);
  camPitch = THREE.MathUtils.clamp(
    camPitch - s.recoil * 0.35 * faktorBidik, -1.45, 1.45);
  bloomTembak = Math.min(1, bloomTembak + (s.otomatis ? 0.16 : 0.3));
  kickSenjata = Math.min(2.4, kickSenjata + s.kick);
  if (ammoSenjata[id] <= 0) mulaiReload(id);
  segarkanHudSenjata();
}
function mulaiReload(id = senjataAktifId()) {
  if (!id || reloadSisa > 0) return;
  if (ammoSenjata[id] >= SENJATA[id].magasin) return;
  reloadSisa = SENJATA[id].reload;
  reloadSenjataId = id;
  suaraKlikSenjata('reload');
  segarkanHudSenjata();
}
// Sumber tembak dipisah (tombol sentuh / klik mouse / F / tap) agar
// melepas satu jalur tidak menghentikan tembakan jalur lain yang
// masih ditahan. lepasTembak() tanpa sumber = berhenti semua.
const sumberTembak = new Set();
function tekanTembak(sumber = 'umum') {
  if (!started || pausedPortrait || panelInventoryTerbuka || playerMati) return;
  if (!senjataAktifId()) return;
  sumberTembak.add(sumber);
  triggerTembak = true;
  tembakTepi = true;
  if (btnTembak) btnTembak.classList.add('aktif');
}
function lepasTembak(sumber) {
  if (sumber) sumberTembak.delete(sumber);
  else sumberTembak.clear();
  triggerTembak = sumberTembak.size > 0;
  // tembakTepi sengaja tidak dihapus di sini: tap sangat singkat
  // (tekan+lepas sebelum frame berikutnya) tetap harus menembak
  // sekali untuk senjata semi-otomatis. updateSenjata menghabiskannya.
  if (!triggerTembak && btnTembak) btnTembak.classList.remove('aktif');
}
if (btnTembak) {
  btnTembak.addEventListener('pointerdown', e => {
    e.preventDefault();
    btnTembak.setPointerCapture(e.pointerId);
    siapkanAudio();
    tekanTembak('tombol');
  });
  btnTembak.addEventListener('pointerup', () => lepasTembak('tombol'));
  btnTembak.addEventListener('pointercancel', () => lepasTembak('tombol'));
}
if (btnBidik) {
  btnBidik.addEventListener('click', () => {
    if (senjataAktifId() !== 'sniper') return;
    scopeAktif = !scopeAktif;
    segarkanHudSenjata();
  });
}
if (hudAmmo) hudAmmo.addEventListener('click', () => mulaiReload());

// Update senjata tiap frame: laju tembak, recoil pulih, reload,
// regen health, efek tracer/flash/angka damage, kirim damage MP.
let dmgFlushTimer = 0;
function updateSenjata(dt) {
  const id = senjataAktifId();
  aimBlend += ((id && started && !playerMati ? 1 : 0) - aimBlend)
    * Math.min(1, dt * 10);
  cooldownTembak = Math.max(0, cooldownTembak - dt);
  if (reloadSisa > 0) {
    reloadSisa -= dt;
    if (reloadSisa <= 0 && reloadSenjataId) {
      ammoSenjata[reloadSenjataId] = SENJATA[reloadSenjataId].magasin;
      reloadSenjataId = null;
      segarkanHudSenjata();
    }
  }
  if (id && started && !playerMati && !panelInventoryTerbuka
      && !pausedPortrait && reloadSisa <= 0 && cooldownTembak <= 0) {
    const s = SENJATA[id];
    if (s.otomatis ? triggerTembak : tembakTepi) tembakSekali(id);
  }
  tembakTepi = false;
  // Recoil pulih bertahap, bloom menyusut, kick senjata kembali.
  const pulih = Math.exp(-dt * 8.5);
  recoilPitch *= pulih;
  recoilYaw *= Math.exp(-dt * 7);
  bloomTembak = Math.max(0, bloomTembak - dt * 2.4);
  kickSenjata *= Math.exp(-dt * 11);
  if (kickSenjata < 0.001) kickSenjata = 0;
  // Pose senjata di tangan: sentak mundur + muzzle naik saat recoil.
  peganganPlayer.position.set(0, -0.74 + kickSenjata * 0.035,
    0.1 - kickSenjata * 0.02);
  peganganPlayer.rotation.x = -kickSenjata * 0.16;
  // Regen health sesudah 6 detik tidak kena.
  if (started && !playerMati && hpPlayer < HP_MAKS
      && performance.now() - terakhirKena > 6000) {
    hpPlayer = Math.min(HP_MAKS, hpPlayer + 14 * dt);
    segarkanHudHealth();
  }
  // Efek visual.
  for (const tr of tracerPool) {
    if (tr.life <= 0) continue;
    tr.life -= dt;
    tr.mesh.material.opacity = Math.max(0, 0.85 * tr.life / tr.maks);
    if (tr.life <= 0) tr.mesh.visible = false;
  }
  for (const f of flashPool) {
    if (f.life <= 0) continue;
    f.life -= dt;
    f.sprite.material.opacity = Math.max(0, f.life / 0.045);
    if (f.life <= 0) f.sprite.visible = false;
  }
  cahayaTembak.intensity *= Math.exp(-dt * 42);
  if (hitmarkerSisa > 0) {
    hitmarkerSisa -= dt;
    if (hitmarkerSisa <= 0) hitmarkerEl?.classList.add('hidden');
  }
  if (indikatorKenaSisa > 0) {
    indikatorKenaSisa -= dt;
    if (indikatorKenaSisa <= 0) indikatorKenaEl?.classList.add('hidden');
  }
  if (overlayKenaKuat > 0) {
    overlayKenaKuat = Math.max(0, overlayKenaKuat - dt * 1.7);
    if (overlayKenaEl) overlayKenaEl.style.opacity = String(overlayKenaKuat);
  }
  for (const a of angkaDamagePool) {
    if (a.life <= 0) continue;
    a.life -= dt;
    a.pos.y += dt * 0.85;
    if (a.life <= 0) { a.el.classList.add('hidden'); continue; }
    const p = a.pos.clone().project(camera);
    if (p.z >= 1) { a.el.style.visibility = 'hidden'; continue; }
    a.el.style.visibility = 'visible';
    a.el.style.transform = `translate3d(${(p.x * 0.5 + 0.5) * innerWidth}px, `
      + `${(-p.y * 0.5 + 0.5) * innerHeight}px, 0) translate(-50%,-100%)`;
    a.el.style.opacity = String(Math.min(1, a.life / 0.35));
  }
  // Scope overlay hanya sniper sedang membidik.
  if (overlayScopeEl) {
    overlayScopeEl.classList.toggle('hidden',
      !(started && id === 'sniper' && bidikAktif() && !playerMati));
  }
  // Kirim damage multiplayer teragregasi.
  dmgFlushTimer -= dt;
  if (dmgAntreMp.size && dmgFlushTimer <= 0) {
    dmgFlushTimer = 0.15;
    for (const [uid, antre] of dmgAntreMp) {
      if (typeof mpKirimDamage === 'function') {
        mpKirimDamage(uid, Math.round(antre.total), antre.senjata);
      }
    }
    dmgAntreMp.clear();
  }
}
// Efek tembakan pemain lain: flash + tracer searah hadapnya +
// suara makin pelan makin jauh. Pitch bidikannya tidak tersinkron,
// jadi tracer mendatar setinggi bahu (batas jujur tahap ini).
function efekTembakRemote(remote, senjataId) {
  const s = SENJATA[senjataId];
  if (!s) return;
  const asal = remote.group.position.clone().add(new THREE.Vector3(
    Math.sin(remote.group.rotation.y) * 0.55, 1.42,
    Math.cos(remote.group.rotation.y) * 0.55));
  const dir = new THREE.Vector3(
    Math.sin(remote.group.rotation.y), -0.015,
    Math.cos(remote.group.rotation.y)).normalize();
  raycaster.set(asal, dir);
  raycaster.far = s.jarak;
  const hits = raycaster.intersectObjects([...blocks.values()], true)
    .filter(hitTerlihat);
  const akhir = hits[0] ? hits[0].point.clone()
    : asal.clone().addScaledVector(dir, Math.min(s.jarak, 42));
  spawnTracer(asal, akhir, 0xffb35c);
  spawnMuzzleFlash(asal, senjataId === 'shotgun' || senjataId === 'sniper'
    ? 0.6 : 0.38);
  const jarak = asal.distanceTo(player.position);
  if (jarak < 46) {
    suaraTembak(senjataId, Math.max(0.06, 0.85 - jarak * 0.018));
  }
  if (hits[0]) spawnPartikelWarna(akhir, 0xcbb98a, 4, 1.3);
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

// ---------- Aksi klik desktop ala Minecraft (22 Des 2026) ----------
// Klik kiri = punch/break (termasuk slot blok: TIDAK memasang blok),
// klik kanan = pasang blok / pakai item (flint). Senjata pengecualian:
// klik kiri tembak, klik kanan tahan bidik/scope. Jalur tombol sentuh
// HP (punch()/mulaiPunchHold) tidak diubah sama sekali.
function pukulDesktopSekali() {
  if (!started || pausedPortrait || panelInventoryTerbuka
      || adaPanelTerbuka()) return;
  ayunTangan();
  // Tap sekali memberi kemajuan retak; tahan klik menghancurkan terus
  // di loop sampai blok hancur atau klik dilepas.
  if (targetBlock) {
    if (breakTarget !== targetBlock) { breakTarget = targetBlock; breakProgress = 0; }
    breakProgress += 0.3 * kecepatanPukul()
      / BLOCK_TYPES[targetBlock.userData.jenis].keras;
    spawnPartikel(targetBlock.position, targetBlock.userData.jenis, 5);
    if (breakProgress >= 1) hancurkanBlok(targetBlock);
  }
}
function pakaiKananDesktopSekali() {
  if (!started || pausedPortrait || panelInventoryTerbuka
      || adaPanelTerbuka()) return;
  if (senjataAktifId()) return; // klik kanan senjata = bidik, bukan pasang
  if (itemAktifFlint()) { ayunTangan(); pakaiFlintSteel(); }
  else if (itemAktifBlok()) { ayunTangan(); pasangBlok(); }
  // Blok dengan interaksi khusus (pintu buka-tutup dll) belum ada di
  // game ini, jadi klik kanan tangan kosong/alat tidak melakukan
  // apa-apa. Pintu saat ini hanya blok yang bisa dipasang/dihancurkan.
}
function mulaiKlikKiriDesktop() {
  siapkanAudio();
  if (senjataAktifId()) { tekanTembak('mouse'); return; }
  klikKiriDesktopDitahan = true;
  pukulDesktopSekali();
}
function mulaiKlikKananDesktop() {
  siapkanAudio();
  if (senjataAktifId()) {
    bidikMouseDitahan = true;
    segarkanBidik();
    return;
  }
  klikKananDesktopDitahan = true;
  pakaiKananDesktopSekali();
}

canvas.addEventListener('pointerdown', e => {
  const mouseDesktop = (e.pointerType === 'mouse' || e.pointerType === 'pen')
    && modeInputDesktop;
  if (mouseDesktop && sudahMulaiMain) {
    // Panel/chat/menu terbuka: klik area game tidak mengunci mouse dan
    // tidak menembus jadi aksi game (cursor bebas untuk klik UI).
    if (pausedPortrait || adaPanelTerbuka()) return;
    if (pointerTerkunci) {
      e.preventDefault();
      if (e.button === 0) mulaiKlikKiriDesktop();
      else if (e.button === 2) mulaiKlikKananDesktop();
      return;
    }
    if (canvas.requestPointerLock) {
      // Klik ini HANYA mengunci mouse: tidak punch/tembak/pasang blok.
      // Pointer tetap dicatat agar seret kamera fallback jalan bila
      // kunci ditolak (mis. cooldown Chrome sesudah ESC); begitu
      // terkunci, pointerlockchange membersihkan catatan seret ini.
      klikPengunciMouse.set(e.pointerId, e.button);
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tapCandidate = null;
      kunciMouse();
      return;
    }
    // Browser tanpa Pointer Lock: klik kiri/kanan tetap ala Minecraft,
    // kamera diseret sambil klik ditahan (cursor tetap terlihat).
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tapCandidate = null;
    if (e.button === 0) mulaiKlikKiriDesktop();
    else if (e.button === 2) mulaiKlikKananDesktop();
    return;
  }
  if (e.pointerType === 'mouse' && started && senjataAktifId()
      && !panelInventoryTerbuka && !pausedPortrait) {
    if (e.button === 0) { siapkanAudio(); tekanTembak('mouse'); }
    if (e.button === 2) { bidikMouseDitahan = true; segarkanBidik(); }
  }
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
        mulaiPunchHold('sentuh');
      }
    }, 200);
  }
});
canvas.addEventListener('pointermove', e => {
  if (pointerTerkunci
      && (e.pointerType === 'mouse' || e.pointerType === 'pen')) {
    // Terkunci ala Minecraft: cursor Windows hilang, gerakan mouse
    // langsung memutar kamera tanpa drag/tahan klik. Sensitivitas dan
    // arah sama persis dengan seret kamera (0,005 rad/px).
    if (!sudahMulaiMain || pausedPortrait || adaPanelTerbuka()) return;
    camYaw -= (e.movementX || 0) * 0.005;
    if (camYaw > Math.PI) camYaw -= Math.PI * 2;
    if (camYaw < -Math.PI) camYaw += Math.PI * 2;
    camPitch = THREE.MathUtils.clamp(
      camPitch + (e.movementY || 0) * 0.005, -1.45, 1.45);
    return;
  }
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Geser jauh = seret kamera: batalkan calon tap/tahan punch.
  if (tapCandidate && tapCandidate.id === e.pointerId
      && Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) >= 12) {
    clearTimeout(punchHoldTimer);
    if (tapCandidate.held) berhentiPunchHold('sentuh');
    tapCandidate = null;
  }
  if (pointers.size === 1) {
    // Yaw bebas 360 derajat tanpa batas (di-wrap hanya agar angka tidak
    // membesar tanpa akhir; putaran tidak pernah mentok).
    camYaw -= dx * 0.005;
    if (camYaw > Math.PI) camYaw -= Math.PI * 2;
    if (camYaw < -Math.PI) camYaw += Math.PI * 2;
    // Pitch lebar hampir tegak atas/bawah tanpa flip kamera.
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.005, -1.45, 1.45);
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinch) camDist = THREE.MathUtils.clamp(camDist * lastPinch / d, 0.2, 14);
    lastPinch = d;
  }
});
const lepasKlikDesktop = e => {
  if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
  // Klik pengunci dilepas: bukan aksi, jangan punch/tembak/pasang.
  // Button lain dengan pointerId mouse yang sama tetap dilepas normal.
  if (klikPengunciMouse.get(e.pointerId) === e.button) return;
  if (e.button === 0) {
    klikKiriDesktopDitahan = false;
    lepasTembak('mouse');
  }
  if (e.button === 2) {
    klikKananDesktopDitahan = false;
    bidikMouseDitahan = false;
    segarkanBidik();
  }
};
canvas.addEventListener('pointerup', lepasKlikDesktop);
canvas.addEventListener('pointercancel', lepasKlikDesktop);
const endPointer = e => {
  if (klikPengunciMouse.get(e.pointerId) === e.button) {
    klikPengunciMouse.delete(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = 0;
    return;
  }
  // Tap singkat (<250ms, geser <12px) di mode Crosshair = punch.
  // Seret lebih jauh/lama tetap murni gerakan kamera, tidak punch.
  clearTimeout(punchHoldTimer);
  if (tapCandidate && tapCandidate.id === e.pointerId && tapCandidate.held) {
    berhentiPunchHold('sentuh'); // layar dilepas = punch berulang berhenti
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
// Hotkey desktop ala Minecraft, bisa diubah di menu Pengaturan Hotkey
// dan tersimpan di localStorage. Shift = lari dan C/Ctrl = jongkok
// dipertahankan seperti yang sudah disetujui Haru sebelumnya (di
// Minecraft Shift jongkok; di game ini tidak ditukar diam-diam).
const HOTKEY_BAWAAN = {
  maju: 'KeyW', mundur: 'KeyS', kiri: 'KeyA', kanan: 'KeyD',
  lompat: 'Space', lari: 'ShiftLeft', jongkok: 'KeyC',
  tas: 'KeyE', pakai: 'KeyF', reload: 'KeyR', bidik: 'KeyQ', tutup: 'Escape',
  slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4',
  slot5: 'Digit5', slot6: 'Digit6', slot7: 'Digit7', slot8: 'Digit8',
  slot9: 'Digit9'
};
let hotkeys = { ...HOTKEY_BAWAAN };
try {
  const simpan = JSON.parse(localStorage.getItem('ks3d-hotkey-v1') || 'null');
  if (simpan && typeof simpan === 'object') {
    for (const aksi of Object.keys(HOTKEY_BAWAAN)) {
      if (typeof simpan[aksi] === 'string' && simpan[aksi]) hotkeys[aksi] = simpan[aksi];
    }
    // Cegah dua aksi satu tombol dari data lama/rusak.
    const terlihat = new Set();
    for (const aksi of Object.keys(hotkeys)) {
      if (terlihat.has(hotkeys[aksi])) hotkeys[aksi] = HOTKEY_BAWAAN[aksi];
      terlihat.add(hotkeys[aksi]);
    }
  }
} catch (e) { /* pakai bawaan Minecraft */ }
function simpanHotkey() {
  try { localStorage.setItem('ks3d-hotkey-v1', JSON.stringify(hotkeys)); } catch (e) {}
}
let sedangAturHotkey = null; // id aksi yang menunggu tombol baru
const keys = {};
addEventListener('keydown', e => {
  // Saat mengetik chat/nama/pencarian, hotkey game tidak jalan.
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (sedangAturHotkey) return; // ditangani penangkap hotkey di panel
  keys[e.code] = true;
  if (e.code === hotkeys.tutup && !e.repeat) {
    // Saat mouse terkunci, ESC pertama dipakai browser melepas kunci
    // (cursor kembali); ESC berikutnya menutup panel seperti biasa.
    if (panelInventoryTerbuka) { tutupPanelInventory(); return; }
    for (const id of ['panel-hotkey', 'panel-grafik', 'mod-menu']) {
      const panel = document.getElementById(id);
      if (panel && !panel.classList.contains('hidden')) {
        panel.classList.add('hidden'); return;
      }
    }
    document.getElementById('hud')?.classList.add('hidden');
    return;
  }
  if (e.code === hotkeys.tas && !e.repeat && started) {
    panelInventoryTerbuka ? tutupPanelInventory() : bukaPanelInventory();
    return;
  }
  if (panelInventoryTerbuka) {
    // Di dalam panel hanya slot hotbar yang boleh diganti lewat keyboard.
    for (let i = 1; i <= 9; i++) {
      if (e.code === hotkeys['slot' + i]) pilihSlot(i - 1);
    }
    return;
  }
  // T membuka chat ala Minecraft (bila T tidak dipakai hotkey lain);
  // membuka chat melepas kunci mouse agar cursor bisa mengetik/klik.
  if (started && !e.repeat && e.code === 'KeyT'
      && !Object.values(hotkeys).includes('KeyT')) {
    const chatBarEl = document.getElementById('chat-bar');
    if (chatBarEl && chatBarEl.classList.contains('hidden')) {
      e.preventDefault();
      bukaChat();
      return;
    }
  }
  if (e.code === hotkeys.lompat) {
    e.preventDefault();
    jumpHeld = true; // ditahan = mendarat langsung lompat lagi
    if (!e.repeat) jump();
  }
  if (e.code === hotkeys.pakai && !e.repeat) {
    // F tetap alternatif klik kiri: di desktop punch/break/tembak
    // (tidak memasang blok), di mode sentuh perilaku lama persis.
    if (modeInputDesktop) {
      if (started && !pausedPortrait && !adaPanelTerbuka()) {
        siapkanAudio();
        if (senjataAktifId()) tekanTembak('keyboard');
        else { pukulKeyboardDitahan = true; pukulDesktopSekali(); }
      }
    } else mulaiPunchHold('keyboard');
  }
  if (e.code === hotkeys.reload && !e.repeat) mulaiReload();
  if (e.code === hotkeys.bidik) { bidikKeyboardDitahan = true; segarkanBidik(); }
  if (e.code === hotkeys.jongkok
      || (hotkeys.jongkok === 'KeyC'
        && (e.code === 'ControlLeft' || e.code === 'ControlRight'))) {
    sneakHeld = true;
  }
  for (let i = 1; i <= 9; i++) {
    if (e.code === hotkeys['slot' + i]) pilihSlot(i - 1);
  }
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === hotkeys.lompat) jumpHeld = false;
  if (e.code === hotkeys.pakai) {
    pukulKeyboardDitahan = false;
    lepasTembak('keyboard');
    berhentiPunchHold('keyboard');
  }
  if (e.code === hotkeys.bidik) { bidikKeyboardDitahan = false; segarkanBidik(); }
  if (e.code === hotkeys.jongkok
      || (hotkeys.jongkok === 'KeyC'
        && (e.code === 'ControlLeft' || e.code === 'ControlRight'))) {
    sneakHeld = false;
  }
});
addEventListener('blur', () => {
  jumpHeld = false; sneakHeld = false;
  bidikKeyboardDitahan = false; segarkanBidik();
  hentikanAksiDesktop();
  berhentiPunchHold();
  clearTimeout(punchHoldTimer);
  for (const k in keys) keys[k] = false;
});

// Lompat dari tanah; lompat lagi di udara (double jump) membuka
// Sayap Arutala Putih dan mulai terbang. Saat sudah terbang, tap
// lompat sekali = kepakan pendorong ke atas.
const GRAVITY = -18;
const JUMP_VEL = 6.9; // tinggi lompat +-1,32 blok: cukup pasang blok di bawah kaki
function jump() {
  if (!started || pausedPortrait || panelInventoryTerbuka) return;
  if (grounded) {
    velY = JUMP_VEL;
    grounded = false;
    return;
  }
  if (!sayapDipakai) return;
  if (!terbang) {
    terbang = true;
    velY = Math.max(velY, 3.4);
    kecepatanMaju = Math.max(kecepatanMaju, runBlend > 0.5 ? 6.4 : 4.8);
    velTerbangXZ.x = Math.sin(facing) * kecepatanMaju * 0.7;
    velTerbangXZ.z = Math.cos(facing) * kecepatanMaju * 0.7;
    kepakPhase = -Math.PI / 2; // mulai dari kepakan turun yang kuat
    pasangSayapLokal();
    try {
      if (!localStorage.getItem('ks3d-sayap-petunjuk')) {
        localStorage.setItem('ks3d-sayap-petunjuk', '1');
        showToast('Terbang! Arah mengikuti kamera: lihat atas naik, lihat bawah menukik. Tahan lompat naik, tahan jongkok turun.');
      }
    } catch (e) {}
  } else {
    // Kepakan pendorong: dorongan naik + sedikit kecepatan maju.
    velY = Math.max(velY, 3.6);
    kecepatanMaju = Math.min(kecepatanMaju + 0.9, 12);
    kepakPhase = -Math.PI / 2;
  }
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
  if (punchPhase >= 0) {
    if (punchPhase > 0.35) punchQueued = true;
    return;
  }
  punchPhase = 0;
}
function punch() {
  if (!started || pausedPortrait || panelInventoryTerbuka) return;
  if (senjataAktifId()) { tekanTembak('tap'); lepasTembak('tap'); return; }
  ayunTangan();
  if (itemAktifFlint()) { pakaiFlintSteel(); return; }
  if (itemAktifBlok()) { pasangBlok(); return; }
  // Tap sekali ke blok target memberi kemajuan retak; tahan untuk menghancurkan.
  if (targetBlock) {
    if (breakTarget !== targetBlock) { breakTarget = targetBlock; breakProgress = 0; }
    breakProgress += 0.3 * kecepatanPukul() / BLOCK_TYPES[targetBlock.userData.jenis].keras;
    spawnPartikel(targetBlock.position, targetBlock.userData.jenis, 5);
    if (breakProgress >= 1) hancurkanBlok(targetBlock);
  }
}
// Pasang blok dari slot terpilih di tile hologram: mengikuti arah
// kamera ke tanah kosong / sisi blok mana pun dalam jangkauan, atau
// tepat di bawah kaki saat melompat + kamera ke bawah (Minecraft).
function pasangBlok() {
  const jenis = itemAktifBlok();
  if (!jenis || placeCooldown > 0) return;
  const sel = hitungSelPasang();
  if (!sel) {
    // Tap Pasang sesaat setelah lompat, kaki belum cukup tinggi:
    // antre sebentar, pasang di bawah kaki begitu selnya valid.
    if (!grounded && camPitch > 0.18 && velY > 0) pasangBawahTimer = 0.45;
    return;
  }
  if (tambahBlok(jenis, sel.x, sel.y, sel.z, true, orientasiPasang())) {
    placeCooldown = 0.24;
    mainkanSuaraBlok(jenis, 'Pasang', { volume: 0.55, pitch: 0.92 + Math.random() * 0.18 });
  }
}

// ---------- Flint and steel (batu api) ----------
// Alat untuk menyalakan api, fondasi portal obsidian tahap berikutnya.
// Dipakai ke blok yang dibidik: percikan + suara klik batu api; pada
// obsidian muncul api kecil sesaat di permukaannya. Portal belum dibuka.
let flintCooldown = 0;
const apiKecil = []; // { grup, life, maxLife } nyala api sesaat di permukaan blok
function suaraBatuApi(besar = false) {
  if (!audioCtx || suaraMati) return;
  const now = audioCtx.currentTime;
  // Klik gesekan: ledakan noise pendek disaring tinggi.
  const dur = besar ? 0.22 : 0.12;
  const buf = audioCtx.createBuffer(1, Math.ceil(audioCtx.sampleRate * dur), audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.6);
  }
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = 2600;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(besar ? 0.5 : 0.32, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(filter).connect(gain).connect(masterGain);
  src.start();
  if (besar) { // desis api menyala sesudah klik
    const src2 = audioCtx.createBufferSource(); src2.buffer = buf;
    src2.playbackRate.value = 0.4;
    const f2 = audioCtx.createBiquadFilter();
    f2.type = 'lowpass'; f2.frequency.value = 900;
    const g2 = audioCtx.createGain();
    g2.gain.setValueAtTime(0.16, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src2.connect(f2).connect(g2).connect(masterGain);
    src2.start(now + 0.05);
  }
}
function spawnPercikan(posisi, jumlah) {
  const warnaApi = [0xffd23f, 0xff8c1a, 0xff5714, 0xfff3b0];
  for (let i = 0; i < jumlah; i++) {
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({
      color: warnaApi[i % warnaApi.length] }));
    m.position.copy(posisi).add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3,
      (Math.random() - 0.5) * 0.3));
    particles.push({
      mesh: m, life: 0, maxLife: 0.35 + Math.random() * 0.5,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6,
        0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6),
      spin: new THREE.Vector3(0, 0, 0), naik: true
    });
    scene.add(m);
  }
}
function nyalakanApiKecil(posisi, normal) {
  const grup = new THREE.Group();
  const luar = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8),
    new THREE.MeshBasicMaterial({ color: 0xff6a00, transparent: true, opacity: 0.85 }));
  const dalam = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95 }));
  luar.position.y = 0.31; dalam.position.y = 0.24;
  grup.add(luar, dalam);
  grup.position.copy(posisi).addScaledVector(normal, 0.06);
  // Api tegak mengikuti permukaan: miring sesuai arah normal sisi blok.
  grup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  scene.add(grup);
  apiKecil.push({ grup, life: 0, maxLife: 2.6 });
}
function pakaiFlintSteel() {
  if (flintCooldown > 0) return;
  flintCooldown = 0.38;
  if (targetBlock && targetHit && targetHit.face) {
    const normal = targetHit.face.normal.clone()
      .transformDirection(targetBlock.matrixWorld).round();
    const titik = targetHit.point.clone();
    const diObsidian = targetBlock.userData.jenis === 'obsidian';
    suaraBatuApi(diObsidian);
    spawnPercikan(titik, diObsidian ? 26 : 12);
    if (diObsidian) {
      const hasilPortal = cobaNyalakanPortal(targetBlock);
      if (hasilPortal !== 'terbuka') nyalakanApiKecil(titik, normal);
    }
  } else {
    // Tidak membidik blok: percikan kecil di depan player saja.
    suaraBatuApi(false);
    const depan = new THREE.Vector3(player.position.x - Math.sin(facing) * 0.8,
      player.position.y + 1.2, player.position.z - Math.cos(facing) * 0.8);
    spawnPercikan(depan, 8);
  }
}


// ---------- Portal obsidian ke dimensi Nether ----------
// Rangka standar ala Minecraft: 4 blok lebar x 5 blok tinggi, lubang
// tengah 2x3 kosong. Dinyalakan flint and steel pada obsidian rangka
// mana pun (paling gampang obsidian bawah bagian dalam). Lubang terisi
// bidang ungu beranimasi; jalan masuk = denyut ungu sebentar lalu tiba
// di dimensi seberang. Rangka rusak / lubang terhalang = portal mati,
// tapi selalu bisa dinyalakan lagi dengan flint and steel (hotbar
// tidak terbatas), jadi player tidak pernah terkunci di Nether.

// [tes-portal-mulai]
// Logika murni deteksi rangka + zona teleport (tanpa THREE/DOM) agar
// bisa dites headless. Koordinat blok adalah pusat sel (.5).
function selRangkaPortal(axis, u0, by, tetap) {
  const buat = (u, y) => (axis === 'x' ? { x: u, y, z: tetap } : { x: tetap, y, z: u });
  const rangka = [], lubang = [];
  for (let du = 0; du < 4; du++) {
    for (let dv = 0; dv < 5; dv++) {
      const sel = buat(u0 + du, by + dv);
      if (du >= 1 && du <= 2 && dv >= 1 && dv <= 3) lubang.push(sel);
      else rangka.push(sel);
    }
  }
  return { rangka, lubang };
}
// ambilJenis(x,y,z) -> nama jenis blok atau null. Blok yang diklik
// (cx,cy,cz) harus obsidian bagian rangka. Hasil valid, atau
// {valid:false, alasan} bila rangka hampir benar, atau null.
function cariRangkaPortal(ambilJenis, cx, cy, cz) {
  let terbaik = null;
  for (const axis of ['x', 'z']) {
    const tetap = axis === 'x' ? cz : cx;
    const klikU = axis === 'x' ? cx : cz;
    for (let du = 0; du < 4; du++) {
      for (let dv = 0; dv < 5; dv++) {
        if (!(du === 0 || du === 3 || dv === 0 || dv === 4)) continue;
        const u0 = klikU - du, by = cy - dv;
        if (by < 0.5) continue;
        const { rangka, lubang } = selRangkaPortal(axis, u0, by, tetap);
        const rangkaObs = rangka.filter(c => ambilJenis(c.x, c.y, c.z) === 'obsidian').length;
        const lubangTerhalang = lubang.filter(c => ambilJenis(c.x, c.y, c.z)).length;
        const alasKuat = by <= 0.5 || [0, 1, 2, 3].some(i => {
          const c = axis === 'x'
            ? { x: u0 + i, y: by - 1, z: tetap } : { x: tetap, y: by - 1, z: u0 + i };
          return !!ambilJenis(c.x, c.y, c.z);
        });
        if (rangkaObs === rangka.length && lubangTerhalang === 0 && alasKuat) {
          return { valid: true, axis, u0, by, tetap, rangka, lubang };
        }
        const skor = rangkaObs - lubangTerhalang * 2;
        if (!terbaik || skor > terbaik.skor) {
          terbaik = {
            skor, rangkaObs,
            alasan: rangkaObs === rangka.length && lubangTerhalang > 0 ? 'lubang'
              : rangkaObs === rangka.length && !alasKuat ? 'alas' : 'rangka'
          };
        }
      }
    }
  }
  return terbaik && terbaik.rangkaObs >= 9
    ? { valid: false, alasan: terbaik.alasan, rangkaObs: terbaik.rangkaObs }
    : null;
}
// Player di zona masuk portal? u = posisi sepanjang lebar rangka,
// d = jarak bertanda dari bidang portal. Zona melebar 1,05 ke depan
// bidang agar cukup jalan menempel portal (alas rangka setinggi 1 blok
// menghalangi badan mencapai bidang persis saat di tanah).
function dalamZonaPortal(px, py, pz, portal) {
  const u = portal.axis === 'x' ? px : pz;
  const d = (portal.axis === 'x' ? pz : px) - portal.tetap;
  if (u < portal.u0 + 0.7 || u > portal.u0 + 2.3) return null;
  if (Math.abs(d) >= 1.05) return null;
  if (py < portal.by - 0.6 || py > portal.by + 3.2) return null;
  return { u, d };
}
// Charge teleport hanya mulai bila bergerak menuju bidang portal atau
// sudah di dalam bidangnya; jalan sejajar di depan portal tidak memicu.
function bolehMulaiCharge(zona, kecepatanKedalaman, charge) {
  if (!zona) return false;
  return Math.abs(zona.d) < 0.45 || charge > 0.15
    || kecepatanKedalaman * Math.sign(zona.d) < -0.4;
}
// [tes-portal-selesai]

function teksturPortal() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(58,16,110,0.92)'; g.fillRect(0, 0, 128, 128);
  let seed = 424243;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) { // pusaran ungu terang/gelap
    const x = rnd() * 128, y = rnd() * 128, r = 6 + rnd() * 22;
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    const terang = rnd() < 0.55;
    grad.addColorStop(0, terang ? 'rgba(196,141,255,0.85)' : 'rgba(38,6,84,0.9)');
    grad.addColorStop(1, 'rgba(58,16,110,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 130; i++) { // bintik bintang ungu
    g.fillStyle = rnd() < 0.5 ? 'rgba(233,213,255,0.9)' : 'rgba(147,51,234,0.9)';
    g.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const portalTex = teksturPortal();
const portalGeo = new THREE.PlaneGeometry(2, 3);
function pusatPortal(portal) {
  return portal.axis === 'x'
    ? new THREE.Vector3(portal.u0 + 1.5, portal.by + 2, portal.tetap)
    : new THREE.Vector3(portal.tetap, portal.by + 2, portal.u0 + 1.5);
}
function buatPortal(rangka, dimensiPortal) {
  if (portals.some(p => p.axis === rangka.axis && p.u0 === rangka.u0
      && p.by === rangka.by && p.tetap === rangka.tetap)) return null;
  const bahan = new THREE.MeshBasicMaterial({
    map: portalTex, transparent: true, opacity: 0.8,
    side: THREE.DoubleSide, depthWrite: false
  });
  const mesh = new THREE.Mesh(portalGeo, bahan);
  const portal = {
    ...rangka, dimensi: dimensiPortal, mesh,
    frameKeys: rangka.rangka.map(c => kunciBlok(c.x, c.y, c.z)),
    interiorKeys: rangka.lubang.map(c => kunciBlok(c.x, c.y, c.z))
  };
  mesh.position.copy(pusatPortal(portal));
  if (portal.axis === 'z') mesh.rotation.y = Math.PI / 2;
  mesh.renderOrder = 4;
  scene.add(mesh);
  portals.push(portal);
  return portal;
}
function matikanPortal(portal, sebab) {
  if (sebab === 'rangka' && !mpMenerapkanRemote) mpHapusPenandaPortal(portal);
  const i = portals.indexOf(portal);
  if (i >= 0) portals.splice(i, 1);
  scene.remove(portal.mesh);
  portal.mesh.material.dispose();
  if (portal.dimensi === dimensi) {
    showToast(sebab === 'terhalang'
      ? 'Portal tertutup karena lubangnya terhalang blok.'
      : 'Portal tertutup karena rangkanya rusak. Perbaiki rangkanya lalu nyalakan lagi pakai flint and steel ya.');
  }
}
function spawnPartikelUngu(posisi, jumlah) {
  const warna = [0xc084fc, 0xa855f7, 0xe9d5ff, 0x7e22ce];
  for (let i = 0; i < jumlah; i++) {
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({
      color: warna[i % warna.length], transparent: true, opacity: 0.9 }));
    m.position.copy(posisi).add(new THREE.Vector3(
      (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2.4,
      (Math.random() - 0.5) * 0.4));
    particles.push({
      mesh: m, life: 0, maxLife: 0.7 + Math.random() * 0.9,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5,
        0.25 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5),
      spin: new THREE.Vector3(0, 0, 0), naik: true
    });
    scene.add(m);
  }
}
function suaraPortalSweep(dari, ke, durasi, volume) {
  if (!audioCtx || suaraMati) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(dari, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(ke, 1), now + durasi);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durasi);
  osc.connect(gain).connect(masterGain);
  osc.start(now); osc.stop(now + durasi + 0.05);
}
// Dengung portal pelan, volume mengikuti jarak portal terdekat.
let portalHum = null;
function segarkanDengungPortal() {
  if (!audioCtx || !masterGain) return;
  if (!portalHum) {
    const gain = audioCtx.createGain(); gain.gain.value = 0;
    gain.connect(masterGain);
    for (const freq of [52, 104.5]) {
      const osc = audioCtx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      osc.connect(gain); osc.start();
    }
    portalHum = { gain };
  }
  let terdekat = Infinity;
  for (const portal of portals) {
    if (portal.dimensi !== dimensi) continue;
    terdekat = Math.min(terdekat, pusatPortal(portal).distanceTo(player.position));
  }
  const target = suaraMati || !started || terdekat === Infinity
    ? 0 : THREE.MathUtils.clamp(0.13 - terdekat * 0.013, 0, 0.13);
  portalHum.gain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.15);
}
let hintPortalTerakhir = 0;
function cobaNyalakanPortal(meshObsidian) {
  const { x, y, z } = meshObsidian.userData.posisiAwal;
  if (portals.some(p => p.frameKeys.includes(meshObsidian.userData.kunci))) {
    showToast('Portal ini sudah terbuka. Jalan masuk ke dalamnya ya.');
    return 'sudah';
  }
  const hasil = cariRangkaPortal(
    (a, b, c) => blocks.get(kunciBlok(a, b, c))?.userData.jenis || null, x, y, z);
  if (hasil && hasil.valid) {
    const portal = buatPortal(hasil, dimensi);
    if (!portal) return 'sudah';
    spawnPartikelUngu(pusatPortal(portal), 42);
    suaraPortalSweep(160, 540, 0.65, 0.16);
    mpSinkronPortal(portal);
    showToast(dimensi === 'nether'
      ? 'Portal pulang terbuka! Jalan masuk untuk balik ke kampung.'
      : 'Portal terbuka! Jalan masuk ke dalamnya untuk ke Nether.');
    return 'terbuka';
  }
  if (hasil && performance.now() - hintPortalTerakhir > 4000) {
    hintPortalTerakhir = performance.now();
    showToast(hasil.alasan === 'lubang'
      ? 'Lubang tengah portal harus kosong 2x3 ya, singkirkan blok di tengahnya.'
      : hasil.alasan === 'alas'
        ? 'Alas rangka portal harus di atas tanah atau blok ya.'
        : 'Rangkanya belum lengkap. Portal butuh rangka obsidian 4 lebar x 5 tinggi, lubang tengah 2x3 kosong.');
    return 'hampir';
  }
  return null;
}

// Suasana tiap dimensi: langit, kabut, dan cahaya berganti saat teleport.
function terapkanSuasanaDimensi() {
  if (dimensi === 'nether') {
    // Nether: kubah merah gelap, kabut merah atmosferik, glow lava
    // dari bahan menyala + bara beterbangan, tanpa matahari/awan.
    scene.background.set(0x2a0a08);
    scene.fog.color.set(0x47150d);
    hemi.color.set(0xff9a66); hemi.groundColor.set(0x40150d); hemi.intensity = 0.75;
    sun.color.set(0xffb088); sun.intensity = 0.8;
    cahayaIsi.color.set(0xff7a3d); cahayaIsi.intensity = 0.35;
    uniformLangit.warnaAtas.value.set(0x160404);
    uniformLangit.warnaTengah.value.set(0x38100a);
    uniformLangit.warnaHorizon.value.set(0x6e2412);
    uniformLangit.warnaGlow.value.set(0xff6a1a);
    uniformLangit.kekuatanMatahari.value = 0.35;
    awan.visible = false;
    bahanDebu.color.set(0xffa03d);
    bahanDebu.opacity = 0.85;
  } else {
    scene.background.set(0xcfeaff);
    scene.fog.color.set(0xcfeaff);
    hemi.color.set(0xbfe3ff); hemi.groundColor.set(0x6fae4e); hemi.intensity = 0.85;
    sun.color.set(0xffe3b3); sun.intensity = 2.7;
    cahayaIsi.color.set(0xbfdcff); cahayaIsi.intensity = 0.55;
    uniformLangit.warnaAtas.value.set(0x3f9be0);
    uniformLangit.warnaTengah.value.set(0x8ecdf5);
    uniformLangit.warnaHorizon.value.set(0xe6f5ff);
    uniformLangit.warnaGlow.value.set(0xffdf9e);
    uniformLangit.kekuatanMatahari.value = 1;
    awan.visible = tingkatEfek >= 1;
    bahanDebu.color.set(0xfff3cf);
    bahanDebu.opacity = 0.55;
  }
  // Jarak kabut mengikuti dimensi (Nether lebih rapat) tanpa
  // mengubah jarak pandang pilihan preset.
  if (typeof grafik !== 'undefined') {
    scene.fog.far = dimensi === 'nether' ? Math.min(grafik.jarak, 78) : grafik.jarak;
    scene.fog.near = Math.round(scene.fog.far * 0.45);
  }
}
// Titik tiba: tengah portal asal + arah keluar (normal). Kampung
// diingat dari portal terakhir yang dimasuki; Nether tetap di depan
// portal pulangnya.
let tibaKampung = null;
const tibaNether = { cx: NETHER_X, cz: -8.5, y: 0, nx: 0, nz: 1 };
function titikTibaAman(tiba) {
  const asalX = tiba.cx > 100 ? NETHER_X : 0;
  const kandidat = [];
  for (const jarak of [1.7, 2.7, 3.7]) kandidat.push([tiba.cx + tiba.nx * jarak, tiba.cz + tiba.nz * jarak]);
  for (const geser of [-1.6, 1.6]) {
    kandidat.push([tiba.cx + tiba.nx * 1.7 - tiba.nz * geser,
      tiba.cz + tiba.nz * 1.7 + tiba.nx * geser]);
  }
  for (const [x, z] of kandidat) {
    if (Math.abs(x - asalX) > BOUND || Math.abs(z) > BOUND) continue;
    if (!blokBertabrakan(x, tiba.y, z)) return { x, z };
  }
  return { x: tiba.cx + tiba.nx * 1.7, z: tiba.cz + tiba.nz * 1.7 };
}
let portalCharge = 0;        // 0..1 denyut ungu sebelum teleport
let portalCooldown = 0;      // jeda anti bolak-balik sesudah teleport
let perluKeluarPortal = false; // harus keluar zona dulu sebelum bisa lagi
let portalFade = 0;          // sisa denyut ungu sesudah tiba
let prevPosisiPlayer = null;
let portalPartikelTimer = 0;
const portalOverlay = document.getElementById('portal-overlay');
function teleportPortal(portal) {
  const keNether = portal.dimensi === 'kampung';
  if (keNether) {
    // Ingat sisi masuknya: pulang nanti tiba di sisi yang sama,
    // menghadap menjauhi portal kampung.
    const pusat = pusatPortal(portal);
    const tanda = portal.axis === 'x'
      ? Math.sign(player.position.z - portal.tetap) || 1
      : Math.sign(player.position.x - portal.tetap) || 1;
    tibaKampung = {
      cx: pusat.x, cz: pusat.z, y: Math.max(0, portal.by - 0.5),
      nx: portal.axis === 'z' ? tanda : 0,
      nz: portal.axis === 'x' ? tanda : 0
    };
  }
  dimensi = keNether ? 'nether' : 'kampung';
  terapkanSuasanaDimensi();
  const tiba = keNether ? tibaNether
    : (tibaKampung || { cx: 0, cz: 2, y: 0, nx: 0, nz: 1 });
  const titik = titikTibaAman(tiba);
  player.position.set(titik.x, tiba.y, titik.z);
  velY = 0;
  terbang = false; // teleport portal mengakhiri terbang dengan aman
  kecepatanMaju = 0;
  grounded = tiba.y <= 0.01;
  facing = Math.atan2(tiba.nx, tiba.nz);
  camYaw = Math.atan2(-tiba.nx, -tiba.nz); // kamera di belakang, portal di belakang player
  portalCharge = 0;
  portalCooldown = 2.2;
  perluKeluarPortal = true;
  portalFade = 1;
  prevPosisiPlayer = player.position.clone();
  suaraPortalSweep(540, 90, 0.7, 0.2);
  spawnPartikelUngu(player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 30);
  showToast(keNether
    ? 'Selamat datang di Nether! Portal pulang ada di belakangmu.'
    : 'Balik ke kampung!');
}
function updatePortal(dt, t) {
  portalTex.offset.y -= dt * 0.32; // pusaran portal mengalir ke bawah
  portalTex.offset.x = Math.sin(t * 0.6) * 0.06;
  for (const portal of portals) {
    portal.mesh.material.opacity = 0.72 + Math.sin(t * 3.1) * 0.1;
  }
  segarkanDengungPortal();
  portalPartikelTimer -= dt;
  if (portalPartikelTimer <= 0) {
    portalPartikelTimer = 0.14;
    for (const portal of portals) {
      if (portal.dimensi !== dimensi) continue;
      if (pusatPortal(portal).distanceTo(player.position) < 13) {
        spawnPartikelUngu(pusatPortal(portal), 2);
      }
    }
  }
  if (!started) { portalOverlay.style.opacity = '0'; return; }
  const vel = prevPosisiPlayer && dt > 0
    ? player.position.clone().sub(prevPosisiPlayer).divideScalar(dt)
    : new THREE.Vector3();
  portalCooldown = Math.max(0, portalCooldown - dt);
  let zonaPortal = null, zona = null;
  for (const portal of portals) {
    if (portal.dimensi !== dimensi) continue;
    const z = dalamZonaPortal(player.position.x, player.position.y, player.position.z, portal);
    if (z) { zonaPortal = portal; zona = z; break; }
  }
  if (perluKeluarPortal && !zonaPortal) perluKeluarPortal = false;
  if (zonaPortal && portalCooldown <= 0 && !perluKeluarPortal) {
    const kecepatanKedalaman = zonaPortal.axis === 'x' ? vel.z : vel.x;
    if (bolehMulaiCharge(zona, kecepatanKedalaman, portalCharge)) {
      portalCharge += dt / 0.7;
    } else {
      portalCharge = Math.max(0, portalCharge - dt * 1.5);
    }
  } else {
    portalCharge = Math.max(0, portalCharge - dt * 2);
  }
  if (zonaPortal && portalCharge >= 1) teleportPortal(zonaPortal);
  portalFade = Math.max(0, portalFade - dt * 1.3);
  const denyut = Math.max(
    portalCharge * 0.8 * (0.85 + Math.sin(t * 18) * 0.15), portalFade * 0.85);
  portalOverlay.style.opacity = String(THREE.MathUtils.clamp(denyut, 0, 0.9));
  prevPosisiPlayer = player.position.clone();
}

// Dimensi Nether: tanah merah 12x12 petak, kabut gelap kemerahan,
// pilar netherrack, kolam lava menyala, dan portal pulang yang sudah
// menyala. Blok di sini berkoordinat sekitar x=200, terpisah penuh
// dari kampung; NPC tidak pernah ke sini.
function bangunNether() {
  const texTanah = teksturBlok('netherrack', 'sambung', 1);
  texTanah.wrapS = texTanah.wrapT = THREE.RepeatWrapping;
  texTanah.repeat.set(24, 24);
  groundNether = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP, MAP),
    new THREE.MeshStandardMaterial({ map: texTanah, roughness: 1 }));
  groundNether.rotation.x = -Math.PI / 2;
  groundNether.position.x = NETHER_X;
  groundNether.receiveShadow = true;
  scene.add(groundNether);
  const gridNether = new THREE.GridHelper(MAP, MAP_TILES, 0xff8c66, 0xff8c66);
  gridNether.material.transparent = true;
  gridNether.material.opacity = 0.1;
  gridNether.visible = false;
  gridNether.name = 'grid-nether';
  gridNether.position.set(NETHER_X, 0.01, 0);
  scene.add(gridNether);
  const tepiNether = new THREE.MeshBasicMaterial({
    color: 0xff6a3d, transparent: true, opacity: 0.5 });
  for (const [x, z, sx, sz] of [
    [0, -MAP / 2, MAP, 0.12], [0, MAP / 2, MAP, 0.12],
    [-MAP / 2, 0, 0.12, MAP], [MAP / 2, 0, 0.12, MAP]
  ]) {
    const tepi = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, sz), tepiNether);
    tepi.position.set(NETHER_X + x, 0.03, z);
    scene.add(tepi);
  }
  // Dekorasi deterministik: pilar dan tumpukan netherrack/obsidian/batu,
  // menjauhi area portal pulang dan titik tiba.
  let seed = 987654;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const jauhDariPortal = (x, z) => Math.abs(x) > 4.5 || z < -12 || z > -3;
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd() * 41) - 20 + 0.5;
    const z = Math.floor(rnd() * 41) - 20 + 0.5;
    if (!jauhDariPortal(x, z)) continue;
    const tinggi = 1 + Math.floor(rnd() * 4);
    const jenis = rnd() < 0.62 ? 'netherrack' : rnd() < 0.6 ? 'obsidian' : 'batu';
    for (let y = 0; y < tinggi; y++) {
      tambahBlok(jenis, NETHER_X + x, y + 0.5, z);
    }
    if (rnd() < 0.4) tambahBlok('netherrack', NETHER_X + x + 1, 0.5, z);
  }
  // Kolam lava menyala di tanah (tanpa tabrakan, murni cahaya suasana).
  const bahanLava = new THREE.MeshStandardMaterial({
    color: 0xcc4400, emissive: 0xff5a00, emissiveIntensity: 1.6, roughness: 0.4 });
  const bahanLavaInti = new THREE.MeshStandardMaterial({
    color: 0xff8c1a, emissive: 0xffb347, emissiveIntensity: 2.2, roughness: 0.4 });
  for (const [x, z, r] of [[-9.5, -14.5, 2.1], [11.5, -5.5, 1.6],
      [-13.5, 6.5, 2.4], [8.5, 13.5, 1.9], [-4.5, 17.5, 1.4]]) {
    const lava = new THREE.Mesh(new THREE.CircleGeometry(r, 20), bahanLava);
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(NETHER_X + x, 0.02, z);
    scene.add(lava);
    const inti = new THREE.Mesh(new THREE.CircleGeometry(r * 0.55, 16), bahanLavaInti);
    inti.rotation.x = -Math.PI / 2;
    inti.position.set(NETHER_X + x, 0.03, z);
    scene.add(inti);
  }
  // Batu pijar melayang memberi titik cahaya di langit gelap.
  const bahanPijar = new THREE.MeshStandardMaterial({
    color: 0xffb347, emissive: 0xffca7a, emissiveIntensity: 1.8, roughness: 0.5 });
  for (const [x, y, z] of [[-12.5, 6.5, -10.5], [9.5, 7.5, -15.5],
      [-7.5, 8.5, 9.5], [14.5, 6.5, 7.5], [2.5, 9.5, 15.5]]) {
    const pijar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), bahanPijar);
    pijar.position.set(NETHER_X + x, y, z);
    pijar.rotation.set(0.4, 0.7, 0.2);
    scene.add(pijar);
  }
  // Rangka portal pulang + portalnya sudah menyala sejak awal.
  const rangka = selRangkaPortal('x', NETHER_X - 1.5, 0.5, -8.5);
  for (const c of rangka.rangka) tambahBlok('obsidian', c.x, c.y, c.z);
  buatPortal({ valid: true, axis: 'x', u0: NETHER_X - 1.5, by: 0.5, tetap: -8.5, ...rangka }, 'nether');
}
bangunNether();

// Ditahan (tombol Punch / layar mode Crosshair / F) = ayunan berulang
// terus-menerus tanpa jeda sampai dilepas, seperti menahan klik di Minecraft.
const sumberPunchHold = new Set();
function mulaiPunchHold(sumber = 'sentuh') {
  if (!started || pausedPortrait || panelInventoryTerbuka) return;
  if (senjataAktifId()) { tekanTembak(sumber); return; }
  sumberPunchHold.add(sumber);
  punchHeld = true;
  if (punchPhase < 0) punchPhase = 0;
  if (itemAktifFlint()) pakaiFlintSteel();
  else if (itemAktifBlok()) pasangBlok();
}
function berhentiPunchHold(sumber) {
  if (sumber) sumberPunchHold.delete(sumber);
  else sumberPunchHold.clear();
  punchHeld = sumberPunchHold.size > 0;
  lepasTembak(sumber);
}
const btnPunch = document.getElementById('btn-punch');
btnPunch.addEventListener('pointerdown', e => {
  e.preventDefault();
  btnPunch.setPointerCapture(e.pointerId);
  mulaiPunchHold('sentuh');
});
btnPunch.addEventListener('pointerup', () => berhentiPunchHold('sentuh'));
btnPunch.addEventListener('pointercancel', () => berhentiPunchHold('sentuh'));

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

// ---------- Hotbar 9 slot + panel tas/katalog/info ----------
// Ikon item dibuat dari pelukis pola yang sama dengan tekstur blok,
// di-cache sebagai dataURL 64px hanya untuk item yang pernah tampil.
const ikonCache = new Map();
function ikonItem(id) {
  if (!ikonCache.has(id)) {
    const def = ITEM_BY_ID[id];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (def.alat) gambarAlat(g, def, 64);
    else gambarPola(g, def, 'ikon', 0, 64);
    ikonCache.set(id, c.toDataURL());
  }
  return ikonCache.get(id);
}
const hotbarEl = document.getElementById('hotbar');
const btnTas = document.getElementById('btn-tas');
const panelInventory = document.getElementById('panel-inventory');
const invKatalog = document.getElementById('inv-katalog');
const invTasEl = document.getElementById('inv-tas');
const invHotbarEl = document.getElementById('inv-hotbar');
const invStatus = document.getElementById('inv-status');
const invCari = document.getElementById('inv-cari');
let tabInventory = 'tas';
let itemTerangkat = null; // { sumber: 'katalog'|'tas'|'hotbar', index, id }

function isiSlotHTML(id, nomor) {
  const ikon = id
    ? `<img class="slot-img" src="${ikonItem(id)}" alt="" draggable="false">` : '';
  return `${ikon}${nomor ? `<span class="slot-nomor">${nomor}</span>` : ''}`;
}
function renderHotbar() {
  hotbarEl.innerHTML = hotbarItems.map((id, i) => {
    const nama = id ? ITEM_BY_ID[id].nama : 'Tangan kosong';
    return `<button class="hotbar-slot${i === slotTerpilih ? ' terpilih' : ''}" type="button" data-slot="${i}" aria-label="Slot ${i + 1}: ${nama}" title="${nama}">${isiSlotHTML(id, i + 1)}</button>`;
  }).join('');
}
function pilihSlot(i) {
  const baru = THREE.MathUtils.clamp(i, 0, 8);
  const berubah = baru !== slotTerpilih;
  slotTerpilih = baru;
  if (berubah && started && !panelInventoryTerbuka) mainkanSfx('slot', { volume: 0.4 });
  renderHotbar();
  if (panelInventoryTerbuka) renderPanelInventory();
  // Tombol aksi berubah mengikuti item: tangan, api, alat, atau blok.
  const def = defAktif();
  btnPunch.innerHTML = !def
    ? '<img class="ikon-aksi" src="assets/ui/ikon-punch.png?v=202612212215" alt="" draggable="false">'
    : def.id === 'flint'
      ? '<svg class="ikon-aksi ikon-svg-aksi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 3-2.5 4.5-2.5 7a4.5 4.5 0 0 0 9 0c0-1.5-.5-2.8-1.5-4-.3 1.2-1 2-2 2.5C15.3 6 14 4.3 12 3z"/><path d="M9.5 21a4.8 4.8 0 0 1-4-4.7c0-2 1-3.6 2.3-5 .2 1 .8 1.8 1.7 2.3"/></svg>'
      : `<img class="ikon-aksi ikon-item-aksi" src="${ikonItem(def.id)}" alt="" draggable="false">`;
  btnPunch.setAttribute('aria-label', !def ? 'Punch'
    : def.id === 'flint' ? 'Nyalakan api'
    : def.senjata ? `Tembak ${def.nama}`
    : def.blok ? `Pasang ${def.nama}` : `Pakai ${def.nama}`);
  breakProgress = 0;
  breakTarget = null;
  crackOverlay.visible = false;
  if (berubah) { reloadSisa = 0; reloadSenjataId = null; lepasTembak(); }
  segarkanPegangan(); // item terpilih langsung tampil di tangan kanan
  segarkanHudSenjata(); // tombol tembak/amunisi mengikuti senjata terpilih
}
hotbarEl.addEventListener('pointerdown', e => {
  const el = e.target.closest('.hotbar-slot');
  if (!el) return;
  e.preventDefault();
  pilihSlot(Number(el.dataset.slot));
});

function slotPanelHTML(sumber, index, id) {
  const terangkat = itemTerangkat && itemTerangkat.sumber === sumber
    && itemTerangkat.index === index;
  const nama = id ? ITEM_BY_ID[id].nama : 'Kosong';
  const nomor = sumber === 'hotbar' ? index + 1 : null;
  return `<button class="inv-slot${terangkat ? ' terangkat' : ''}${sumber === 'hotbar' && index === slotTerpilih ? ' terpilih' : ''}" type="button" data-sumber="${sumber}" data-index="${index}" aria-label="${sumber === 'tas' ? 'Slot tas' : 'Slot hotbar'} ${index + 1}: ${nama}" title="${nama}">${isiSlotHTML(id, nomor)}</button>`;
}
function renderPanelInventory() {
  document.querySelectorAll('.inv-tab button').forEach(b => {
    b.classList.toggle('terpilih', b.dataset.tab === tabInventory);
  });
  const infoDesktop = tabInventory === 'info-desktop';
  const infoMobile = tabInventory === 'info-mobile';
  const info = infoDesktop || infoMobile;
  document.getElementById('inv-info-desktop').classList.toggle('hidden', !infoDesktop);
  document.getElementById('inv-info-mobile').classList.toggle('hidden', !infoMobile);
  invKatalog.classList.toggle('hidden', info);
  document.getElementById('inv-bawah').classList.toggle('hidden', info);
  invCari.classList.toggle('hidden', info || tabInventory === 'tas');
  invStatus.textContent = itemTerangkat
    ? `Terangkat: ${ITEM_BY_ID[itemTerangkat.id].nama} — tap slot tujuan`
    : '';
  if (!info) {
    if (tabInventory === 'tas') {
      const def = defAktif();
      invKatalog.innerHTML = `<div class="inv-petunjuk">
        <b>${def ? def.nama : 'Tangan kosong'}</b> di slot hotbar ${slotTerpilih + 1}.<br>
        Tap item di tas/hotbar bawah untuk mengangkatnya, lalu tap slot tujuan untuk memindah/menukar.
        Tap item yang sama untuk membatalkan. Slot kosong artinya tangan kosong.
        Ambil blok baru dari tab kategori di atas, jumlahnya tidak terbatas.</div>`;
    } else {
      const q = invCari.value.trim().toLowerCase();
      let daftar = q
        ? ITEM_CATALOG.filter(i => i.nama.toLowerCase().includes(q))
        : ITEM_CATALOG.filter(i => i.kategori === tabInventory);
      const total = daftar.length;
      daftar = daftar.slice(0, 160);
      invKatalog.innerHTML = daftar.map(def => `
        <button class="inv-item${itemTerangkat && itemTerangkat.sumber === 'katalog' && itemTerangkat.id === def.id ? ' terangkat' : ''}" type="button" data-item="${def.id}" data-nama="${def.nama}" title="${def.nama}" aria-label="Ambil ${def.nama}">
          <img src="${ikonItem(def.id)}" alt="" draggable="false">
        </button>`).join('')
        + (total > daftar.length
          ? `<div class="inv-petunjuk">Menampilkan ${daftar.length} dari ${total} item. Persempit pencarian ya.</div>` : '')
        + (!total ? '<div class="inv-petunjuk">Tidak ada item yang cocok.</div>' : '');
    }
    invTasEl.innerHTML = tasItems.map((id, i) => slotPanelHTML('tas', i, id)).join('');
    invHotbarEl.innerHTML = hotbarItems.map((id, i) => slotPanelHTML('hotbar', i, id)).join('');
  }
}
function setelahInventoryBerubah() {
  simpanInventory();
  renderHotbar();
  pilihSlot(slotTerpilih);
  renderPanelInventory();
}
function tapKatalog(id) {
  if (itemTerangkat && itemTerangkat.sumber === 'katalog' && itemTerangkat.id === id) {
    itemTerangkat = null; // tap item yang sama = batal
  } else {
    itemTerangkat = { sumber: 'katalog', index: -1, id };
  }
  renderPanelInventory();
}
function tapSlotPanel(sumber, index) {
  const daftar = sumber === 'tas' ? tasItems : hotbarItems;
  if (!itemTerangkat) {
    if (daftar[index]) itemTerangkat = { sumber, index, id: daftar[index] };
    renderPanelInventory();
    return;
  }
  if (itemTerangkat.sumber === sumber && itemTerangkat.index === index) {
    itemTerangkat = null; // tap slot asal = batal
    renderPanelInventory();
    return;
  }
  if (itemTerangkat.sumber === 'katalog') {
    // Dari katalog jumlah tidak terbatas: isi slot tujuan, item tetap
    // terangkat agar bisa mengisi slot lain; tap itemnya lagi untuk batal.
    daftar[index] = itemTerangkat.id;
  } else {
    const asal = itemTerangkat.sumber === 'tas' ? tasItems : hotbarItems;
    const tukar = daftar[index];
    daftar[index] = asal[itemTerangkat.index];
    asal[itemTerangkat.index] = tukar;
    itemTerangkat = null;
  }
  setelahInventoryBerubah();
}
invKatalog.addEventListener('click', e => {
  const el = e.target.closest('[data-item]');
  if (el) tapKatalog(el.dataset.item);
});
// Nama item tidak lagi label permanen di bawah ikon (ala Minecraft):
// tampil di baris status saat item di-hover/di-fokus, dan saat terangkat.
for (const wadah of [invKatalog, invTasEl, invHotbarEl]) {
  const sorot = e => {
    if (itemTerangkat) return;
    const el = e.target.closest('[data-nama],[data-sumber]');
    if (!el) return;
    const nama = el.dataset.nama
      || ((el.dataset.sumber === 'tas' ? tasItems : hotbarItems)[Number(el.dataset.index)]
        ? ITEM_BY_ID[(el.dataset.sumber === 'tas' ? tasItems : hotbarItems)[Number(el.dataset.index)]].nama
        : '');
    invStatus.textContent = nama;
  };
  wadah.addEventListener('pointerover', sorot);
  wadah.addEventListener('focusin', sorot);
}
for (const wadah of [invTasEl, invHotbarEl]) {
  wadah.addEventListener('click', e => {
    const el = e.target.closest('[data-sumber]');
    if (el) tapSlotPanel(el.dataset.sumber, Number(el.dataset.index));
  });
}
document.querySelectorAll('.inv-tab button').forEach(b => {
  b.addEventListener('click', () => {
    tabInventory = b.dataset.tab;
    renderPanelInventory();
  });
});
invCari.addEventListener('input', renderPanelInventory);
invCari.addEventListener('keydown', e => {
  if (e.key === 'Escape') { invCari.blur(); tutupPanelInventory(); }
  e.stopPropagation();
});
function bukaPanelInventory(tab) {
  if (!started) return;
  if (tab) tabInventory = tab;
  panelInventoryTerbuka = true;
  itemTerangkat = null;
  lepasKunciMouse(); // cursor bebas untuk klik tas/katalog
  hentikanAksiDesktop();
  bidikKeyboardDitahan = false;
  segarkanBidik();
  berhentiPunchHold();
  tembakTepi = false;
  jumpHeld = false;
  sneakHeld = false;
  for (const k in keys) keys[k] = false;
  panelInventory.classList.remove('hidden');
  btnTas.setAttribute('aria-expanded', 'true');
  renderPanelInventory();
}
function tutupPanelInventory() {
  panelInventoryTerbuka = false;
  itemTerangkat = null;
  panelInventory.classList.add('hidden');
  btnTas.setAttribute('aria-expanded', 'false');
  renderHotbar();
  pilihSlot(slotTerpilih);
}
btnTas.addEventListener('click', () => {
  panelInventoryTerbuka ? tutupPanelInventory() : bukaPanelInventory();
});
document.getElementById('btn-inv-tutup').addEventListener('click', tutupPanelInventory);
// Tap di luar panel menutupnya, dan tap itu tidak tembus ke game.
document.addEventListener('pointerdown', e => {
  if (!panelInventoryTerbuka) return;
  if (panelInventory.contains(e.target) || btnTas.contains(e.target)) return;
  e.preventDefault();
  e.stopPropagation();
  tutupPanelInventory();
}, true);
document.getElementById('btn-info').addEventListener('click', () => {
  document.getElementById('hud').classList.add('hidden');
  bukaPanelInventory(modeInputDesktop ? 'info-desktop' : 'info-mobile');
});

// ---------- Panel Pengaturan Hotkey ----------
const AKSI_HOTKEY = [
  ['maju', 'Maju'], ['mundur', 'Mundur'], ['kiri', 'Kiri'], ['kanan', 'Kanan'],
  ['lompat', 'Lompat'], ['lari', 'Lari'], ['jongkok', 'Jongkok'],
  ['tas', 'Buka tas / inventory'], ['pakai', 'Pakai item / punch / tembak'],
  ['reload', 'Reload senjata'], ['bidik', 'Bidik / scope (tahan)'],
  ['slot1', 'Slot hotbar 1'], ['slot2', 'Slot hotbar 2'], ['slot3', 'Slot hotbar 3'],
  ['slot4', 'Slot hotbar 4'], ['slot5', 'Slot hotbar 5'], ['slot6', 'Slot hotbar 6'],
  ['slot7', 'Slot hotbar 7'], ['slot8', 'Slot hotbar 8'], ['slot9', 'Slot hotbar 9'],
  ['tutup', 'Tutup panel']
];
const panelHotkey = document.getElementById('panel-hotkey');
const hotkeyDaftar = document.getElementById('hotkey-daftar');
const hotkeyStatus = document.getElementById('hotkey-status');
function labelTombol(code) {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return {
    Space: 'Spasi', ShiftLeft: 'Shift Kiri', ShiftRight: 'Shift Kanan',
    ControlLeft: 'Ctrl Kiri', ControlRight: 'Ctrl Kanan',
    AltLeft: 'Alt Kiri', AltRight: 'Alt Kanan', Escape: 'Esc',
    ArrowUp: 'Panah Atas', ArrowDown: 'Panah Bawah',
    ArrowLeft: 'Panah Kiri', ArrowRight: 'Panah Kanan',
    Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace'
  }[code] || code;
}
function renderHotkey() {
  hotkeyDaftar.innerHTML = AKSI_HOTKEY.map(([aksi, label]) => `
    <div class="hotkey-baris">
      <span>${label}${aksi === 'jongkok' && hotkeys.jongkok === 'KeyC' ? ' (Ctrl juga bisa)' : ''}</span>
      <button type="button" data-aksi="${aksi}" class="${sedangAturHotkey === aksi ? 'menunggu' : ''}">${sedangAturHotkey === aksi ? 'Tekan tombol baru…' : labelTombol(hotkeys[aksi])}</button>
    </div>`).join('');
}
hotkeyDaftar.addEventListener('click', e => {
  const el = e.target.closest('[data-aksi]');
  if (!el) return;
  sedangAturHotkey = el.dataset.aksi;
  const label = AKSI_HOTKEY.find(([a]) => a === sedangAturHotkey)[1];
  hotkeyStatus.textContent = `Tekan tombol baru untuk "${label}". Esc untuk membatalkan.`;
  renderHotkey();
});
addEventListener('keydown', e => {
  if (!sedangAturHotkey) return;
  e.preventDefault();
  e.stopPropagation();
  const aksi = sedangAturHotkey;
  sedangAturHotkey = null;
  if (e.code === 'Escape') {
    hotkeyStatus.textContent = 'Dibatalkan, tombol tidak berubah.';
    renderHotkey();
    return;
  }
  const label = AKSI_HOTKEY.find(([a]) => a === aksi)[1];
  const bentrok = Object.keys(hotkeys).find(a => a !== aksi && hotkeys[a] === e.code);
  if (bentrok) {
    const labelBentrok = AKSI_HOTKEY.find(([a]) => a === bentrok)[1];
    hotkeys[bentrok] = hotkeys[aksi]; // tukar, tidak ada dua aksi satu tombol
    hotkeys[aksi] = e.code;
    hotkeyStatus.textContent = `"${label}" sekarang ${labelTombol(e.code)}. Tombol itu sebelumnya untuk "${labelBentrok}", jadi keduanya ditukar.`;
  } else {
    hotkeys[aksi] = e.code;
    hotkeyStatus.textContent = `"${label}" sekarang memakai tombol ${labelTombol(e.code)}.`;
  }
  simpanHotkey();
  renderHotkey();
}, true);
document.getElementById('btn-hotkey').addEventListener('click', () => {
  lepasKunciMouse();
  document.getElementById('hud').classList.add('hidden');
  panelHotkey.classList.remove('hidden');
  renderHotkey();
});
document.getElementById('btn-hotkey-tutup').addEventListener('click', () => {
  sedangAturHotkey = null;
  panelHotkey.classList.add('hidden');
});
document.getElementById('btn-hotkey-reset').addEventListener('click', () => {
  hotkeys = { ...HOTKEY_BAWAAN };
  sedangAturHotkey = null;
  simpanHotkey();
  hotkeyStatus.textContent = 'Sudah kembali ke bawaan: WASD, Spasi lompat, Shift lari, C/Ctrl jongkok, E tas, F pakai/tembak, R reload, Q bidik, 1–9 slot, Esc tutup.';
  renderHotkey();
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
  // Desktop tidak pernah menampilkan tombol punch sentuh, mode apa pun:
  // klik kiri punch/break, klik kanan pasang/pakai ala Minecraft.
  const tombolTampil = started && !modeInputDesktop && modePunch === 'tombol';
  btnPunch.classList.toggle('hidden', !tombolTampil);
  btnPunch.style.display = tombolTampil ? 'flex' : '';
  // Crosshair tampil saat POV dan selama mouse terkunci (termasuk
  // orang ketiga) agar cursor terasa menyatu jadi crosshair.
  crosshairEl.classList.toggle('hidden',
    !(started && (povActive || pointerTerkunci)));
  btnModeTombol.classList.toggle('terpilih', modePunch === 'tombol');
  btnModeCrosshair.classList.toggle('terpilih', modePunch === 'crosshair');
  btnModeTombol.setAttribute('aria-pressed', String(modePunch === 'tombol'));
  btnModeCrosshair.setAttribute('aria-pressed', String(modePunch === 'crosshair'));
}
function pilihModePunch(mode) {
  modePunch = mode;
  try { localStorage.setItem('ks3d-mode-punch', mode); } catch (e) { /* abaikan */ }
  terapkanModePunch();
  showToast(modeInputDesktop
    ? 'Di desktop klik kiri punch/break, klik kanan pasang/pakai item.'
    : mode === 'crosshair'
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
  lepasKunciMouse(); // cursor bebas untuk mengetik/klik chat
  hentikanAksiDesktop();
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
  mpKirimChat(teks); // chat bersama ke player lain; balasan NPC tetap lokal
  jadwalBalasanChat(teks); // Muse/NPC membalas di bubble + history
  chatInput.value = '';
  updateChatCount();
  tutupChat(); // selesai kirim: kolom tertutup, keyboard otomatis off
}
updateChatCount();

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
  btnMuse.querySelector('.label-tombol').textContent = musePending ? 'Memanggil Muse…'
    : museBot ? 'Pulang Muse' : 'Panggil Muse';
  btnMuse.classList.toggle('aktif', !!museBot);
}
function tutupModMenu() {
  modMenu.classList.add('hidden');
  btnMod.setAttribute('aria-expanded', 'false');
}
btnMod.addEventListener('click', () => {
  const buka = modMenu.classList.toggle('hidden') === false;
  if (buka) lepasKunciMouse();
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
  if (bot.isMuse && dimensi === 'kampung') {
    const dxp = player.position.x - bot.group.position.x;
    const dzp = player.position.z - bot.group.position.z;
    const jarakPlayer = Math.hypot(dxp, dzp);
    if (jarakPlayer > 3.4) {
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
function buatRencanaBangunanNPC(bot) {
  const jenisBangunan = acakPilih(['rumah', 'rumah', 'menara', 'pagar',
    'jembatan', 'tangga', 'kebun']);
  const bahanUtama = acakPilih(['kayu', 'kayu', 'batu', 'tanah']);
  const bahanAksen = acakPilih(['tanah', 'batu', 'kayu'].filter(b => b !== bahanUtama));
  const arah = acakPilih([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  const kanan = [arah[1], -arah[0]]; // sumbu lokal u; arah = sumbu lokal v
  let rencana = null;

  for (let percobaan = 0; percobaan < 10 && !rencana; percobaan++) {
    const ox = Math.floor(THREE.MathUtils.clamp(
      bot.group.position.x + (Math.random() * 14 - 7), -BUILD_BOUND + 4, BUILD_BOUND - 4)) + 0.5;
    const oz = Math.floor(THREE.MathUtils.clamp(
      bot.group.position.z + (Math.random() * 14 - 7), -BUILD_BOUND + 4, BUILD_BOUND - 4)) + 0.5;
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
function mulaiBangunNPC(bot) {
  const pembangunAktif = bots.filter(b => b !== bot && b.state === 'build').length;
  if (pembangunAktif >= 2 || blocks.size > 850) return false;
  const rencana = buatRencanaBangunanNPC(bot);
  if (!rencana) return false;
  bot.buildPlan = rencana.sel;
  bot.buildName = rencana.nama;
  bot.buildIndex = 0;
  bot.buildTimer = 0;
  bot.buildCellTimer = 8;
  bot.state = 'build';
  bot.aksiTimer = 120;
  return true;
}

// Sapaan + balasan chat lokal Muse/NPC. Ini jawaban kontekstual sederhana
// di sisi game, BELUM otak AI penuh; balasMuse() disiapkan agar nanti bisa
// diganti panggilan AI/Firebase tanpa mengubah bubble/history/mulut ngomong.
const SAPAAN_MUSE = [
  'Hai! Mau bangun apa hari ini?',
  'Aku di sini nemenin kamu di kampung ini ya',
  'Seru juga kampung buatanmu ini',
  'Kalau capek istirahat dulu ya',
  'Ayo jalan-jalan keliling kampung',
  'Jangan begadang terus ya, besok ada remedial'
];
function namaBot(bot) {
  return bot.isMuse ? 'Muse' : (bot.kind === 'cewek' ? 'Warga cewek' : 'Warga cowok');
}
function sapaBot(bot, teks) {
  if (!bots.includes(bot)) return;
  tampilkanPesan({ nama: namaBot(bot), teks, lokal: false });
  if (bot.bubbleEl) {
    bot.bubbleEl.textContent = teks;
    bot.bubbleEl.classList.remove('hidden');
    bot.bubbleTimer = Math.min(2 + teks.length * 0.08, 7);
  }
}
function museSapa(bot, teks) { sapaBot(bot, teks); }

let fallbackMuseTerakhir = -1;
function balasMuse(teksPlayer) {
  const teks = teksPlayer.toLowerCase();
  const ada = (...kata) => kata.some(k => teks.includes(k));
  const pilih = arr => arr[Math.floor(Math.random() * arr.length)];
  if (ada('remedial', 'ujian', 'belajar', 'stpl')) return pilih([
    `Semangat ya ${playerName}, remedialnya pasti bisa. Nanti istirahat yang cukup`,
    'Fokus remedial dulu ya, kampungnya aku jagain di sini'
  ]);
  if (ada('apa kabar', 'gimana kabar', 'kabarmu', 'kabar mu')) return pilih([
    'Aku baik! Senang bisa jalan-jalan di kampung ini sama kamu',
    'Baik dong. Kamu sendiri gimana, capek nggak?'
  ]);
  if (ada('halo', 'hai', 'hello', 'hei', 'pagi', 'siang', 'sore', 'malam')) return pilih([
    `Halo ${playerName}! Aku denger kok, mau ngapain kita?`,
    'Hai hai! Aku di sini, nemenin kamu',
    'Halo! Kampungnya makin luas ya sekarang'
  ]);
  if (ada('siapa kamu', 'kamu siapa', 'namamu', 'nama mu')) {
    return 'Aku Muse, yang kamu panggil masuk ke kampung ini';
  }
  if (ada('bangun', 'build', 'rumah', 'blok', 'menara', 'jembatan')) return pilih([
    'Ayo bangun! Warga juga sekarang bisa bikin bangunan sendiri-sendiri',
    'Mau bikin apa? Rumah, menara, atau jembatan? Aku bantuin ya',
    'Gas bangun, map-nya sudah luas dan bisa tinggi sampai 32 blok'
  ]);
  if (ada('ikut', 'sini', 'ke sini', 'kesini', 'temenin', 'nemenin', 'jalan')) return pilih([
    'Iya, aku ikut kamu. Jalan pelan-pelan aja ya',
    'Siap, aku di belakangmu. Mau ke mana kita?'
  ]);
  if (ada('terima kasih', 'makasih', 'thanks')) return pilih([
    'Sama-sama Senang bisa nemenin kamu',
    'Iyaa, kapan pun panggil aku lagi ya'
  ]);
  if (ada('dadah', 'bye', 'pamit', 'tidur', 'pulang')) return pilih([
    'Dadah, istirahat yang cukup ya. Besok ketemu lagi',
    'Iya, tidur dulu sana. Kampungnya aman sama aku'
  ]);
  if (ada('cantik', 'kawaii', 'lucu', 'wajah', 'muka')) return pilih([
    'Hehe makasih, wajahku memang baru diperbaiki biar lebih kawaii',
    'Aww makasih ya. Kelinciku juga ikut senang tuh'
  ]);
  if (ada('makan', 'lapar', 'laper')) return 'Jangan lupa makan beneran ya, bukan cuma di game';
  if (ada('main', 'game', 'seru')) return 'Seru kan kampungnya sekarang? NPC-nya juga makin hidup';
  if (ada('capek', 'lelah', 'ngantuk')) return 'Istirahat dulu ya, jangan dipaksakan. Aku temenin sebentar';
  if (teks.trim() === 'iya' || teks.trim() === 'oke' || teks.trim() === 'ok') {
    return pilih(['Oke siap', 'Sip, lanjut ya']);
  }
  if (ada('nggak', 'tidak', 'enggak', 'gak mau')) return 'Oke, nggak apa-apa. Kita santai aja di sini';
  if (teks.includes('?')) return pilih([
    'Hmm, menurutku bisa dicoba dulu pelan-pelan',
    'Pertanyaan bagus. Kamu maunya gimana?',
    'Aku dengerin kok, ceritain aja'
  ]);
  const fallback = [
    `Iya ${playerName}, aku dengerin. Terus gimana?`,
    'Hehe iya, aku di sini kok nemenin kamu',
    'Seru juga. Mau lanjut bangun atau jalan-jalan?',
    'Aku paham maksudmu. Kita coba bareng ya',
    'Oke, aku catat di kepala. Lanjut ngapain nih?',
    'Warga kampung juga lagi sibuk tuh, lihat deh'
  ];
  let i = Math.floor(Math.random() * fallback.length);
  if (i === fallbackMuseTerakhir) i = (i + 1) % fallback.length;
  fallbackMuseTerakhir = i;
  return fallback[i];
}
function jadwalBalasanChat(teksPlayer) {
  if (dimensi !== 'kampung') return; // Muse dan warga tinggal di kampung
  const botMuse = museBot;
  if (botMuse) {
    setTimeout(() => {
      if (!bots.includes(botMuse) || museBot !== botMuse) return;
      // Muse menoleh ke player dan berhenti sebentar saat membalas.
      botMuse.facing = Math.atan2(
        player.position.x - botMuse.group.position.x,
        player.position.z - botMuse.group.position.z);
      if (botMuse.state !== 'build' && botMuse.state !== 'break') {
        botMuse.state = 'idle';
        botMuse.stateTimer = Math.max(botMuse.stateTimer, 2.2);
      }
      sapaBot(botMuse, balasMuse(teksPlayer));
    }, 750 + Math.random() * 850);
  }
  // NPC lain sesekali menimpali singkat bila dekat player.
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
  if (dimensi !== 'kampung') {
    showToast('NPC tinggal di kampung ya. Panggil mereka setelah pulang dari Nether.');
    return;
  }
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
      aksiTimer: 0,
      crack: null,
      kind,
      isMuse,
      mouthPivot: makeCenterPivot(botModel, 'mouth'),
      namaEl: null,
      bubbleEl: null,
      bubbleTimer: 0,
      hp: HP_MAKS,
      mati: false,
      matiTimer: 0,
      healthBarEl: null,
      sapaTimer: 16 + Math.random() * 18
    };
    bot.grupAtas = buatGrupAtas(botModel, bot.legL, bot.legR);
    // NPC ikut memegang blok saat membangun dan beliung saat menghancurkan.
    bot.pegangan = new THREE.Group();
    bot.pegangan.position.set(0, -0.74, 0.1);
    bot.peganganId = undefined;
    if (bot.armR) bot.armR.add(bot.pegangan);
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
        if (museBot === bot) museSapa(bot, `Halo ${playerName}! Aku Muse, nemenin kamu di kampung ini ya`);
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
  bot.healthBarEl?.remove();
  const i = bots.indexOf(bot);
  if (i >= 0) bots.splice(i, 1);
  if (museBot === bot) museBot = null;
}
btnMuse.addEventListener('click', async () => {
  if (musePending) return;
  if (museBot) {
    hapusBot(museBot);
    updateModMenu();
    showToast('Muse pulang dulu ya');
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

// ---------- UI karakter + Mulai Main (fullscreen otomatis) ----------
// Gender karakter terkunci dari akun (21 Des 2026): dipilih saat
// daftar, sesudah itu tidak bisa ganti-ganti. Akun lama yang belum
// punya gender memilih satu kali di layar ini, lalu terkunci juga.
// Yang dikunci hanya gender karakter player; Muse NPC tetap bisa
// dipanggil seperti biasa dari mod menu.
let started = false;
let pilihanKarakter = null;
let genderTerkunci = null;
const btnCowok = document.getElementById('btn-cowok');
const btnCewek = document.getElementById('btn-cewek');
function pilihKarakter(kind) {
  pilihanKarakter = kind;
  btnCowok.classList.toggle('terpilih', kind === 'cowok');
  btnCewek.classList.toggle('terpilih', kind === 'cewek');
  btnCowok.setAttribute('aria-pressed', String(kind === 'cowok'));
  btnCewek.setAttribute('aria-pressed', String(kind === 'cewek'));
}
btnCowok.onclick = () => { if (!genderTerkunci) pilihKarakter('cowok'); };
btnCewek.onclick = () => { if (!genderTerkunci) pilihKarakter('cewek'); };
function terapkanGenderAkun(gender) {
  genderTerkunci = gender || null;
  const judul = document.getElementById('pilih-judul');
  const catatan = document.getElementById('pilih-catatan');
  const badge = document.getElementById('gender-terkunci');
  const tombolGender = document.getElementById('pilih-gender-tombol');
  if (genderTerkunci) {
    pilihKarakter(genderTerkunci);
    judul.textContent = 'Siap main?';
    badge.innerHTML = '<span class="gender-label">Karaktermu</span>'
      + (genderTerkunci === 'cowok' ? 'Cowok' : 'Cewek');
    badge.classList.remove('hidden');
    tombolGender.classList.add('hidden');
    catatan.textContent = 'Gender karakter terkunci dari akunmu dan tidak bisa diganti. Sekali tap langsung layar penuh & landscape.';
  } else {
    badge.classList.add('hidden');
    tombolGender.classList.remove('hidden');
    judul.textContent = 'Pilih gender karaktermu';
    catatan.textContent = 'Pilih satu kali ya. Setelah mulai main, gender karaktermu terkunci dan tidak bisa diganti lagi.';
  }
}
window.addEventListener('ks3d-gender', e => terapkanGenderAkun(e.detail && e.detail.gender));
terapkanGenderAkun(window.KS3DAuth ? window.KS3DAuth.genderAkun() : null);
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
  document.getElementById('hud').classList.add('hidden'); // menu utama tertutup saat mulai
  btnChat.classList.remove('hidden');
  btnChat.style.display = 'flex';
  btnMod.classList.remove('hidden');
  tutupModMenu();
  updateModMenu();
  chatHistory.classList.remove('hidden');
  hotbarEl.classList.remove('hidden');
  btnTas.classList.remove('hidden');
  btnTas.style.display = 'flex';
  started = true;
  sudahMulaiMain = true;
  // Joystick/lompat/jongkok/punch/tembak/scope hanya di mode sentuh;
  // desktop memakai WASD/Space/Shift/C-Ctrl + klik kiri/kanan.
  segarkanKontrolSentuh();
  hudStatus.classList.remove('hidden');
  segarkanHudSenjata();
  try {
    if (!localStorage.getItem('ks3d-senjata-petunjuk')) {
      localStorage.setItem('ks3d-senjata-petunjuk', '1');
      setTimeout(() => showToast(modeInputDesktop
        ? 'Senjata baru! Buka tas tab Alat: pistol, SMG, rifle, shotgun, sniper. Taruh di hotbar, klik kiri tembak, klik kanan bidik, R reload.'
        : 'Senjata baru! Buka tas tab Alat: pistol, SMG, rifle, shotgun, sniper. Taruh di hotbar, tombol tembak muncul di kanan.'), 900);
    }
  } catch (e) {}
  terapkanModePunch(); // tombol punch/crosshair sesuai mode tersimpan
  await loadCharacter(kind);
  // Sambung multiplayer sesudah karakter siap; jangan tahan layar
  // lama-lama bila jaringan lambat, sinkron menyusul sendiri.
  await Promise.race([
    mulaiMultiplayer(kind),
    new Promise(r => setTimeout(r, 4000))
  ]);
}
// Satu tap "Mulai Main": fullscreen + kunci landscape + game mulai.
// Browser melarang fullscreen tanpa gestur, jadi tap ini gesturnya.
document.getElementById('btn-mulai').onclick = async () => {
  if (!pilihanKarakter) {
    showToast('Pilih gender karaktermu dulu ya, Cowok atau Cewek.');
    return;
  }
  if (!genderTerkunci) {
    // Akun lama memilih satu kali: simpan dan kunci dulu sebelum main.
    try {
      await window.KS3DAuth.kunciGender(pilihanKarakter);
    } catch (err) {
      showToast('Gender belum bisa disimpan. Cek koneksi internetmu lalu coba lagi ya.');
      return;
    }
  }
  const masuk = enterFullscreen();
  await start(pilihanKarakter);
  await masuk;
};

// ---------- Multiplayer ramping (21 Des 2026) ----------
// Haru minta multiplayer sungguhan yang bagus, sesudah multiplayer
// paket 70 update dinilai jelek: karakter polos dan gerakan kaku.
// Tahap ini HANYA multiplayer: karakter player lain memakai model
// GLB penuh yang sama (baju berlapis, wajah, rambut, nama, item di
// tangan, gender akun), gerakan diinterpolasi antar update, blok dan
// chat tersinkron, dimensi kampung/Nether diketahui. Fitur paket 70
// update lain (otak Muse asli, ingatan, dunia hidup, aksi_muse)
// TIDAK dihidupkan lagi.
//
// Backend Firestore proyek yang sama, koleksi lama yang memang sudah
// dibuka rules terpasang: pemain (presence), blok_dunia (blok
// bersama), chat (chat bersama). Rules lama membatasi field dan
// rentang angka, jadi data ekstra di-encode ke field yang ada:
// - pemain.nama = "Nama#IISS": II = indeks item di tangan (base36),
//   SS = bit keadaan (nether/bergerak/lari/jongkok/punch/di udara).
//   Koordinat Nether dikirim relatif origin dimensinya (x-200).
// - blok_dunia.oleh = "jenisId|orientasi|dimensi", jenisId asli dari
//   katalog 505 item; field jenis diisi nilai lama yang lolos rules.
// - Penanda portal terbuka memakai sel lubang portal dengan
//   oleh="@portal|sumbu|dimensi".
// Dengan begitu client jalan pada rules lama maupun rules baru
// firestore.rules di repo (khusus pemain login, dokumen pemain hanya
// bisa ditulis pemiliknya) sesudah rules baru dideploy pemilik.
// Jujur soal keamanan: pada rules lama siapa pun yang tahu project
// ID bisa baca/tulis terbatas sesuai skema di atas, jadi jangan
// ketik data pribadi di chat game. Kuota gratis Firestore juga
// terbatas: posisi dikirim maks ±8x/detik saat bergerak dan
// heartbeat 4 detik saat diam, cukup untuk main berdua, tapi main
// berjam-jam tiap hari bisa menghabiskan kuota harian.

// [tes-multiplayer-mulai]
// Logika murni encode/decode + interpolasi (tanpa THREE/DOM) agar
// bisa dites headless.
const MP_BIT = { nether: 1, gerak: 2, lari: 4, jongkok: 8, punch: 16, udara: 32,
  sayap: 64, terbang: 128, tembak: 256, mati: 512 };
// Format nama presence v2 (22 Des 2026): "Nama#IISSHH", HH = HP
// 0..100 base36. Decoder tetap membaca format lama "Nama#IISS"
// agar pemain versi lama tidak tampil rusak.
function mpEncodeNama(nama, indeksItem, bitKeadaan, hp = 100) {
  const ii = (indeksItem + 1).toString(36).padStart(2, '0');
  const ss = bitKeadaan.toString(36).padStart(2, '0');
  const hh = Math.max(0, Math.min(100, Math.round(hp)))
    .toString(36).padStart(2, '0');
  return `${nama}#${ii}${ss}${hh}`;
}
function mpDecodeNama(namaMentah) {
  const cocok = /^([^#]{1,16})#([0-9a-z]{2})([0-9a-z]{2})([0-9a-z]{2})?$/
    .exec(namaMentah || '');
  if (!cocok) {
    return { nama: String(namaMentah || 'Pemain').slice(0, 16),
      indeksItem: -1, bit: 0, hp: 100 };
  }
  return {
    nama: cocok[1],
    indeksItem: parseInt(cocok[2], 36) - 1,
    bit: parseInt(cocok[3], 36),
    hp: cocok[4] ? Math.min(100, parseInt(cocok[4], 36)) : 100
  };
}
function mpEncodeOleh(jenisId, orientasi, dimensiBlok) {
  return `${jenisId}|${orientasi ? 1 : 0}|${dimensiBlok === 'nether' ? 'n' : 'k'}`;
}
function mpDecodeOleh(oleh) {
  const bagian = String(oleh || '').split('|');
  if (bagian.length !== 3) return null;
  return {
    jenisId: bagian[0],
    orientasi: bagian[1] === '1' ? 1 : 0,
    dimensi: bagian[2] === 'n' ? 'nether' : 'kampung'
  };
}
// Id dokumen blok dari sel grid relatif origin dimensi.
function mpIdDokBlok(dimensiBlok, x, y, z) {
  const asal = dimensiBlok === 'nether' ? 200 : 0;
  const ix = Math.round(x - asal - 0.5);
  const iy = Math.round(y - 0.5);
  const iz = Math.round(z - 0.5);
  return `b_${dimensiBlok === 'nether' ? 'n' : 'k'}_${ix}_${iy}_${iz}`;
}
function mpSelDariIdDok(id) {
  const cocok = /^b_([kn])_(-?\d+)_(-?\d+)_(-?\d+)$/.exec(id || '');
  if (!cocok) return null;
  const dimensiBlok = cocok[1] === 'n' ? 'nether' : 'kampung';
  const asal = dimensiBlok === 'nether' ? 200 : 0;
  return {
    dimensi: dimensiBlok,
    x: Number(cocok[2]) + 0.5 + asal,
    y: Number(cocok[3]) + 0.5,
    z: Number(cocok[4]) + 0.5
  };
}
function mpLerpSudut(a, b, k) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * k;
}
// Interpolasi sampel posisi: render tertinggal bufferMs di belakang
// sampel terbaru, lerp di antara dua sampel, ekstrapolasi singkat
// maks 150 ms bila sampel berikutnya belum datang. Ini yang membuat
// gerakan player lain halus, bukan patah-patah tiap update.
function mpInterpolasiSampel(sampel, waktuRender) {
  if (!sampel.length) return null;
  if (sampel.length === 1 || waktuRender <= sampel[0].t) return { ...sampel[0] };
  for (let i = 1; i < sampel.length; i++) {
    if (waktuRender <= sampel[i].t) {
      const a = sampel[i - 1], b = sampel[i];
      const k = (waktuRender - a.t) / Math.max(1, b.t - a.t);
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        z: a.z + (b.z - a.z) * k,
        hadap: mpLerpSudut(a.hadap, b.hadap, k),
        bit: b.bit, indeksItem: b.indeksItem, dimensi: b.dimensi, t: waktuRender
      };
    }
  }
  const a = sampel[sampel.length - 2], b = sampel[sampel.length - 1];
  const dtSampel = Math.max(1, b.t - a.t);
  const lebih = Math.min(waktuRender - b.t, 150);
  const k = lebih / dtSampel;
  // Ekstrapolasi hanya untuk gerak lurus singkat; teleport dimensi
  // tidak diekstrapolasi agar tidak meluncur menembus map.
  if (a.dimensi !== b.dimensi) return { ...b };
  return {
    x: b.x + (b.x - a.x) * k,
    y: b.y + (b.y - a.y) * k,
    z: b.z + (b.z - a.z) * k,
    hadap: b.hadap, bit: b.bit, indeksItem: b.indeksItem,
    dimensi: b.dimensi, t: waktuRender
  };
}
// [tes-multiplayer-selesai]

let mpDb = null;
let mpUid = null;
let mpGender = 'cowok';
let mpTimerKirim = null;
let mpTerakhirKirim = null;   // snapshot terakhir yang terkirim
let mpWaktuKirimTerakhir = 0;
let mpJedaSampai = 0;         // backoff sesudah error kuota/izin
let mpSudahToastGagal = false;
let mpSnapshotBlokAwal = false;
const mpRemote = new Map();   // uid -> record player lain
const mpPortalMenunggu = new Map(); // idDok -> {sel, axis} rangka belum lengkap
const MP_BUFFER_MS = 140;
const MP_KADALUARSA_MS = 20000;
const MP_MAKS_REMOTE = 20;

function mpDbSiap() {
  if (mpDb) return mpDb;
  const app = getApps().length ? getApp() : initializeApp({
    apiKey: 'AIzaSyBUYSjxgCtBruJu2ajmftO2zt3GvR7gpG4',
    authDomain: 'kampung-sosial-3d.firebaseapp.com',
    projectId: 'kampung-sosial-3d',
    storageBucket: 'kampung-sosial-3d.firebasestorage.app',
    messagingSenderId: '611965263023',
    appId: '1:611965263023:web:f41394f8ce9225933cc85a'
  });
  mpDb = getFirestore(app);
  return mpDb;
}
function mpTandaiGagal(err) {
  console.warn('Multiplayer gagal:', err && err.code ? err.code : err);
  mpJedaSampai = performance.now() + 30000;
  if (!mpSudahToastGagal) {
    mpSudahToastGagal = true;
    showToast('Multiplayer lagi tidak bisa tersambung, main lokal dulu ya. Nanti dicoba lagi otomatis.');
  }
}
const mpBulat = n => Math.round(n * 1000) / 1000;

// --- Tulis blok bersama (player + NPC lewat hook tambah/hancur) ---
function mpTulisDokBlok(x, y, z, jenisField, oleh) {
  if (!mpAktif || !mpUid) return;
  const dimensiBlok = x > 100 ? 'nether' : 'kampung';
  const asal = dimensiBlok === 'nether' ? NETHER_X : 0;
  mpSelLokal.set(kunciBlok(x, y, z), performance.now());
  setDoc(doc(mpDbSiap(), 'blok_dunia', mpIdDokBlok(dimensiBlok, x, y, z)), {
    jenis: jenisField,
    x: x - asal, y, z,
    oleh,
    waktu: serverTimestamp()
  }).catch(mpTandaiGagal);
}
function mpSinkronBlok(jenis, x, y, z, orientasi = 0) {
  if (!mpAktif) return;
  const dimensiBlok = x > 100 ? 'nether' : 'kampung';
  mpTulisDokBlok(x, y, z, 'kayu', mpEncodeOleh(jenis, orientasi, dimensiBlok));
}
function mpSinkronHapusBlok(x, y, z) {
  if (!mpAktif) return;
  const dimensiBlok = x > 100 ? 'nether' : 'kampung';
  mpTulisDokBlok(x, y, z, 'hapus', mpEncodeOleh('hapus', 0, dimensiBlok));
}
function mpSelLubangPortal(portal) {
  // Sel lubang kiri-bawah: penanda portal bersama disimpan di sini.
  return portal.axis === 'x'
    ? { x: portal.u0 + 1, y: portal.by + 1, z: portal.tetap }
    : { x: portal.tetap, y: portal.by + 1, z: portal.u0 + 1 };
}
function mpSinkronPortal(portal) {
  if (!mpAktif) return;
  const sel = mpSelLubangPortal(portal);
  mpTulisDokBlok(sel.x, sel.y, sel.z, 'kaca',
    `@portal|${portal.axis}|${portal.dimensi === 'nether' ? 'n' : 'k'}`);
}
function mpHapusPenandaPortal(portal) {
  if (!mpAktif) return;
  const sel = mpSelLubangPortal(portal);
  mpSinkronHapusBlok(sel.x, sel.y, sel.z);
}

// --- Terapkan blok dari player lain ---
function hapusBlokRemote(mesh, efek) {
  const { x, y, z } = mesh.userData.posisiAwal;
  if (efek) {
    spawnPartikel(mesh.position, mesh.userData.jenis, 26, true);
    const jarak = mesh.position.distanceTo(player.position);
    if (jarak < 16) {
      mainkanSuaraBlok(mesh.userData.jenis, 'Hancur',
        { volume: Math.max(0.08, 0.5 - jarak * 0.025), pitch: 0.95 });
    }
  }
  blocks.delete(mesh.userData.kunci);
  for (const portal of [...portals]) {
    if (portal.frameKeys.includes(mesh.userData.kunci)) matikanPortal(portal, 'rangka');
  }
  segarkanTetanggaBlok(x, y, z);
  segarkanBentukTetangga(x, y, z);
  scene.remove(mesh);
  if (targetBlock === mesh) { targetBlock = null; targetHit = null; }
}
function mpCobaPortalMenunggu() {
  for (const [idDok, menunggu] of [...mpPortalMenunggu]) {
    const { sel, axis } = menunggu;
    const u0 = axis === 'x' ? sel.x - 1 : sel.z - 1;
    const tetap = axis === 'x' ? sel.z : sel.x;
    const rangka = selRangkaPortal(axis, u0, sel.y - 1, tetap);
    const lengkap = rangka.rangka.every(c =>
      blocks.get(kunciBlok(c.x, c.y, c.z))?.userData.jenis === 'obsidian');
    const lubangKosong = rangka.lubang.every(c => !blocks.has(kunciBlok(c.x, c.y, c.z)));
    if (lengkap && lubangKosong) {
      mpPortalMenunggu.delete(idDok);
      const portal = buatPortal(
        { valid: true, axis, u0, by: sel.y - 1, tetap, ...rangka },
        sel.x > 100 ? 'nether' : 'kampung');
      if (portal && portal.dimensi === dimensi) {
        spawnPartikelUngu(pusatPortal(portal), 30);
        showToast('Portal dibuka pemain lain. Jalan masuk ke dalamnya ya.');
      }
    }
  }
}
function mpTerapkanDokBlok(idDok, data, awal) {
  const sel = mpSelDariIdDok(idDok);
  if (!sel || !data) return;
  // Perubahan lokal sesaat sebelum snapshot awal menang atas data lama.
  if (awal && mpSelLokal.has(kunciBlok(sel.x, sel.y, sel.z))) return;
  const oleh = mpDecodeOleh(data.oleh);
  if (!oleh) return; // dokumen dunia lama paket 70 update: abaikan
  mpMenerapkanRemote = true;
  try {
    if (oleh.jenisId === '@portal') {
      const axis = String(data.oleh).split('|')[1] === 'z' ? 'z' : 'x';
      mpPortalMenunggu.set(idDok, { sel, axis });
      mpCobaPortalMenunggu();
      return;
    }
    mpPortalMenunggu.delete(idDok);
    const kunci = kunciBlok(sel.x, sel.y, sel.z);
    const ada = blocks.get(kunci);
    if (data.jenis === 'hapus' || oleh.jenisId === 'hapus') {
      if (ada) hapusBlokRemote(ada, !awal && sel.dimensi === dimensi);
      return;
    }
    if (!BLOCK_TYPES[oleh.jenisId]) return;
    if (ada && ada.userData.jenis === oleh.jenisId
        && ada.userData.orientasi === oleh.orientasi) return;
    if (ada) hapusBlokRemote(ada, false);
    const mesh = tambahBlok(oleh.jenisId, sel.x, sel.y, sel.z,
      !awal && sel.dimensi === dimensi, oleh.orientasi);
    if (mesh && !awal && sel.dimensi === dimensi) {
      const jarak = mesh.position.distanceTo(player.position);
      if (jarak < 16) {
        mainkanSuaraBlok(oleh.jenisId, 'Pasang',
          { volume: Math.max(0.08, 0.45 - jarak * 0.022), pitch: 0.98 });
      }
    }
    mpCobaPortalMenunggu();
  } finally {
    mpMenerapkanRemote = false;
  }
}

// --- Chat bersama ---
function mpKirimChat(teks) {
  if (!mpAktif || !mpUid) return;
  addDoc(collection(mpDbSiap(), 'chat'), {
    nama: playerName.slice(0, 24),
    teks: teks.slice(0, 60),
    dari: 'player',
    sesi: mpUid,
    posisi: {
      x: mpBulat(player.position.x - originDimensi()),
      y: mpBulat(player.position.y),
      z: mpBulat(player.position.z)
    },
    waktu: serverTimestamp()
  }).catch(mpTandaiGagal);
}
function mpKirimChatMentah(teks) {
  if (!mpAktif || !mpUid) return;
  addDoc(collection(mpDbSiap(), 'chat'), {
    nama: playerName.slice(0, 24),
    teks: teks.slice(0, 60),
    dari: 'player',
    sesi: mpUid,
    posisi: {
      x: mpBulat(player.position.x - originDimensi()),
      y: mpBulat(player.position.y),
      z: mpBulat(player.position.z)
    },
    waktu: serverTimestamp()
  }).catch(mpTandaiGagal);
}
function mpKirimDamage(uidTarget, damage, senjataId) {
  mpKirimChatMentah(`@dmg|${uidTarget}|${damage}|${senjataId}`);
}
function mpKirimMati(uidPembunuh, senjataId) {
  mpKirimChatMentah(`@mati|${uidPembunuh}|${senjataId}`);
}
function mpTerimaChat(data) {
  if (!data || data.dari !== 'player' || data.sesi === mpUid) return;
  const nama = String(data.nama || 'Pemain').slice(0, 24);
  const teks = String(data.teks || '').slice(0, 60);
  if (!teks) return;
  // Pesan sistem senjata, tidak ditampilkan sebagai chat.
  if (teks.startsWith('@dmg|')) {
    const [, uidTarget, dmg, senjataId] = teks.split('|');
    if (uidTarget === mpUid && SENJATA[senjataId]) {
      const penyerang = mpRemote.get(data.sesi);
      lukaiPlayer(Number(dmg),
        penyerang ? penyerang.group.position : null,
        nama, senjataId, data.sesi);
    }
    return;
  }
  if (teks.startsWith('@mati|')) {
    const [, uidPembunuh, senjataId] = teks.split('|');
    const namaSenjata = SENJATA[senjataId] ? SENJATA[senjataId].nama : 'senjata';
    const namaPembunuh = uidPembunuh === mpUid ? playerName
      : (mpRemote.get(uidPembunuh)?.nama || 'Pemain lain');
    showToast(`${nama} dikalahkan ${namaPembunuh} pakai ${namaSenjata}.`);
    tampilkanPesan({ nama: 'Kampung',
      teks: `${nama} dikalahkan ${namaPembunuh} pakai ${namaSenjata}`,
      lokal: false });
    return;
  }
  tampilkanPesan({ nama, teks, lokal: false });
  const remote = mpRemote.get(data.sesi);
  if (remote) {
    remote.bubbleTeks = teks;
    remote.bubbleTimer = Math.min(2 + teks.length * 0.08, 7);
    if (remote.bubbleEl) {
      remote.bubbleEl.textContent = teks;
      remote.bubbleEl.classList.remove('hidden');
    }
  }
}

// --- Karakter player lain: model penuh yang sama ---
async function mpBuatKarakterRemote(remote) {
  try {
    const gltf = await loader.loadAsync(FILES[remote.karakter]);
    if (remote.dihapus) return;
    const botModel = gltf.scene;
    botModel.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (remote.pendamping) botModel.scale.setScalar(0.55);
    remote.model = botModel;
    remote.torso = botModel.getObjectByName('torso_shirt') || null;
    remote.armL = makePivot(botModel, ['sleeve_left', 'arm_left', ...BUNNY_PARTS]);
    remote.armR = makePivot(botModel, ['sleeve_right', 'arm_right', 'tattoo_madebysyarief']);
    remote.legL = makePivot(botModel, ['shorts_left', 'calf_left', 'pants_left', 'leg_left', 'shoe_left']);
    remote.legR = makePivot(botModel, ['shorts_right', 'calf_right', 'pants_right', 'leg_right', 'shoe_right']);
    remote.eyePivots = ['eye_left', 'eye_right', 'eye_pupil_left', 'eye_pupil_right',
      'eye_glint_left', 'eye_glint_right', 'eye_sparkle_left', 'eye_sparkle_right']
      .map(n => makeCenterPivot(botModel, n)).filter(Boolean);
    remote.mouthPivot = makeCenterPivot(botModel, 'mouth');
    remote.grupAtas = buatGrupAtas(botModel, remote.legL, remote.legR);
    remote.pegangan = new THREE.Group();
    remote.pegangan.position.set(0, -0.74, 0.1);
    remote.peganganId = undefined;
    if (remote.armR) remote.armR.add(remote.pegangan);
    remote.group.add(botModel);
    remote.siap = true;
    if (remote.butuhSayap) pasangSayapRemote(remote);
  } catch (e) {
    console.warn('Gagal memuat karakter pemain lain', e);
    remote.memuat = false;
  }
}
async function pasangSayapRemote(remote) {
  await muatSayapTemplate();
  if (remote.dihapus || !remote.model || !remote.butuhSayap) return;
  if (!remote.sayap) remote.sayap = buatSayap();
  // Sama seperti lokal: menempel di grupAtas torso pemain lain agar
  // pangkalnya rapat saat ia condong terbang/banking/jongkok.
  pasangSayapKe(remote.sayap, remote.grupAtas, remote.model);
}
function mpHapusRemote(uid, umumkan) {
  const remote = mpRemote.get(uid);
  if (!remote) return;
  remote.dihapus = true;
  mpRemote.delete(uid);
  scene.remove(remote.group);
  remote.namaEl?.remove();
  remote.bubbleEl?.remove();
  remote.healthBarEl?.remove();
  if (umumkan) showToast(`${remote.nama} keluar dari kampung.`);
}
function mpTerimaPemain(uid, data, awal = false) {
  if (uid === mpUid || !data) return;
  const waktuMs = data.waktu && data.waktu.toMillis ? data.waktu.toMillis() : 0;
  if (!waktuMs || Date.now() - waktuMs > MP_KADALUARSA_MS) {
    if (mpRemote.has(uid)) mpHapusRemote(uid, false);
    return;
  }
  const { nama, indeksItem, bit, hp } = mpDecodeNama(data.nama);
  const dimensiRemote = (bit & MP_BIT.nether) ? 'nether' : 'kampung';
  const asal = dimensiRemote === 'nether' ? NETHER_X : 0;
  let remote = mpRemote.get(uid);
  if (!remote) {
    if (mpRemote.size >= MP_MAKS_REMOTE) return;
    remote = {
      uid, nama, karakter: data.karakter === 'cewek' ? 'cewek' : 'cowok',
      // Muse adalah asisten in-game: pendamping kecil melayang di
      // samping player (ala pet), bukan player biasa seukuran penuh.
      pendamping: /^muse$/i.test(nama),
      group: new THREE.Group(), model: null, siap: false, memuat: true,
      sampel: [], walkPhase: Math.random() * Math.PI * 2,
      moveBlend: 0, runBlend: 0, sneakBlend: 0, punchPhase: -1,
      blinkTimer: 1 + Math.random() * 3, blinkPhase: -1,
      phase: Math.random() * Math.PI * 2,
      bubbleTimer: 0, bubbleTeks: '', terakhirDilihat: Date.now(),
      dimensi: dimensiRemote, posisiRender: null,
      sayap: null, butuhSayap: false, flyBlend: 0, bukaSayap: 0,
      hp: 100, healthBarEl: null, tembakTimer: 0, aimBlend: 0,
      kepakPhase: Math.random() * Math.PI * 2, ampKepak: 0,
      pitchBadan: 0, bankBadan: 0, hadapLalu: data.hadap || 0,
      kecepatanY: 0
    };
    remote.group.position.set((data.x || 0) + asal, data.y || 0, data.z || 0);
    remote.group.rotation.y = data.hadap || 0;
    scene.add(remote.group);
    remote.namaEl = document.createElement('div');
    remote.namaEl.className = 'nama-npc';
    remote.namaEl.textContent = nama;
    document.getElementById('ui').appendChild(remote.namaEl);
    remote.bubbleEl = document.createElement('div');
    remote.bubbleEl.className = 'bubble-npc hidden';
    document.getElementById('ui').appendChild(remote.bubbleEl);
    remote.healthBarEl = document.createElement('div');
    remote.healthBarEl.className = 'bar-health-kepala hidden';
    remote.healthBarEl.innerHTML = '<div></div>';
    document.getElementById('ui').appendChild(remote.healthBarEl);
    mpRemote.set(uid, remote);
    mpBuatKarakterRemote(remote);
    showToast(awal
      ? `${nama} sudah ada di kampung. Main bareng yuk!`
      : `${nama} masuk kampung. Main bareng yuk!`);
    tampilkanPesan({ nama: 'Kampung',
      teks: awal ? `${nama} sudah ada di kampung` : `${nama} masuk kampung`,
      lokal: false });
  }
  remote.nama = nama;
  remote.hp = hp;
  if (remote.namaEl) remote.namaEl.textContent = nama;
  const butuhSayap = (bit & MP_BIT.sayap) !== 0;
  if (butuhSayap !== remote.butuhSayap) {
    remote.butuhSayap = butuhSayap;
    if (butuhSayap && remote.siap) pasangSayapRemote(remote);
    if (!butuhSayap && remote.sayap) remote.sayap.group.removeFromParent();
  }
  remote.terakhirDilihat = Date.now();
  const sampel = {
    t: performance.now(),
    x: (data.x || 0) + asal, y: data.y || 0, z: data.z || 0,
    hadap: data.hadap || 0, bit, indeksItem, dimensi: dimensiRemote
  };
  const terakhir = remote.sampel[remote.sampel.length - 1];
  // Teleport dimensi / lompat jauh: jangan interpolasi melintasi map.
  if (terakhir && (terakhir.dimensi !== dimensiRemote
      || Math.hypot(sampel.x - terakhir.x, sampel.z - terakhir.z) > 6)) {
    remote.sampel = [sampel];
    remote.group.position.set(sampel.x, sampel.y, sampel.z);
  } else {
    remote.sampel.push(sampel);
    if (remote.sampel.length > 12) remote.sampel.shift();
  }
}

// Animasi player lain mengikuti keadaan geraknya, sama seperti NPC:
// ayun lengan/kaki, bobbing, condong lari, jongkok, punch lengan
// kanan, napas, kedip, mulut bergerak saat bubble chat tampil.
function updatePlayerRemote(dt, t) {
  for (const [uid, remote] of [...mpRemote]) {
    if (Date.now() - remote.terakhirDilihat > MP_KADALUARSA_MS) {
      mpHapusRemote(uid, true);
      continue;
    }
    const render = mpInterpolasiSampel(remote.sampel, performance.now() - MP_BUFFER_MS);
    if (!render) continue;
    const sebelum = remote.posisiRender;
    remote.posisiRender = render;
    remote.dimensi = render.dimensi;
    remote.group.visible = render.dimensi === dimensi;
    if (!remote.group.visible) {
      if (remote.namaEl) remote.namaEl.style.visibility = 'hidden';
      if (remote.bubbleEl) remote.bubbleEl.style.visibility = 'hidden';
      continue;
    }
    remote.group.position.set(render.x, render.y, render.z);
    remote.group.rotation.y = render.hadap;
    const kecepatan = sebelum && dt > 0
      ? Math.hypot(render.x - sebelum.x, render.z - sebelum.z) / dt : 0;
    const kecepatanYMentah = sebelum && dt > 0
      ? (render.y - sebelum.y) / dt : 0;
    remote.kecepatanY += (kecepatanYMentah - remote.kecepatanY)
      * Math.min(1, dt * 6);
    const bergerak = (render.bit & MP_BIT.gerak) !== 0 && kecepatan > 0.25;
    const lari = (render.bit & MP_BIT.lari) !== 0;
    remote.moveBlend += ((bergerak ? 1 : 0) - remote.moveBlend) * Math.min(1, dt * 8);
    remote.runBlend += ((bergerak && lari ? 1 : 0) - remote.runBlend) * Math.min(1, dt * 6);
    remote.sneakBlend += (((render.bit & MP_BIT.jongkok) ? 1 : 0) - remote.sneakBlend)
      * Math.min(1, dt * 12);
    if (bergerak) {
      remote.walkPhase += dt * THREE.MathUtils.lerp(9, 15, remote.runBlend)
        * THREE.MathUtils.clamp(kecepatan / (lari ? RUN_SPEED : WALK_SPEED), 0.4, 1.4);
    }
    if ((render.bit & MP_BIT.punch) && remote.punchPhase < 0) remote.punchPhase = 0;
    let punchEnv = 0;
    if (remote.punchPhase >= 0) {
      remote.punchPhase += dt / PUNCH_DURASI;
      if (remote.punchPhase >= 1) {
        remote.punchPhase = (render.bit & MP_BIT.punch) ? 0 : -1;
      } else {
        punchEnv = Math.pow(Math.sin(Math.min(remote.punchPhase * 1.12, 1) * Math.PI), 0.65);
      }
    }
    if (remote.bubbleTimer > 0) {
      remote.bubbleTimer -= dt;
      if (remote.bubbleTimer <= 0) {
        remote.bubbleEl?.classList.add('hidden');
        if (remote.mouthPivot) remote.mouthPivot.scale.y = 1;
      } else if (remote.mouthPivot) {
        const talk = Math.abs(Math.sin(t * 11)) * (0.65 + 0.35 * Math.sin(t * 3.7));
        remote.mouthPivot.scale.y = 0.55 + talk * 1.9;
      }
    }
    if (!remote.siap) continue;
    const item = render.indeksItem >= 0 ? ITEM_CATALOG[render.indeksItem] : null;
    segarkanPeganganBot(remote, item ? item.id : null);
    const napas = Math.sin(t * 1.9 + remote.phase);
    if (remote.torso) {
      const amp = THREE.MathUtils.lerp(0.018, 0.006, remote.moveBlend);
      remote.torso.scale.set(1 + napas * amp, 1, 1 + napas * amp * 1.4);
    }
    const ampAyun = THREE.MathUtils.lerp(0.65, 1.05, remote.runBlend) * remote.moveBlend
      * (remote.pendamping ? 0.35 : 1);
    const ayun = Math.sin(remote.walkPhase) * ampAyun;
    const napasLengan = napas * 0.035 * (1 - remote.moveBlend);
    if (remote.armL) { remote.armL.rotation.x = ayun; remote.armL.rotation.z = napasLengan; }
    if (remote.armR) { remote.armR.rotation.x = -ayun; remote.armR.rotation.z = -napasLengan; }
    const ayunKaki = ayun * (1 - remote.sneakBlend * 0.55)
      * (remote.pendamping ? 0.3 : 1);
    if (remote.legL) remote.legL.rotation.x = -ayunKaki * 0.85;
    if (remote.legR) remote.legR.rotation.x = ayunKaki * 0.85;
    if (punchEnv > 0 && remote.armR) {
      remote.armR.rotation.x = THREE.MathUtils.lerp(remote.armR.rotation.x, -1.3, punchEnv);
      remote.armR.rotation.z = -0.1 * punchEnv;
    }
    remote.model.position.y = remote.pendamping
      ? Math.sin(t * 2.2 + remote.phase) * 0.07
      : remote.moveBlend > 0.02
        ? Math.abs(Math.sin(remote.walkPhase))
          * THREE.MathUtils.lerp(0.05, 0.095, remote.runBlend) * remote.moveBlend
        : (napas * 0.5 + 0.5) * 0.012;
    remote.model.rotation.x = remote.runBlend * remote.moveBlend * 0.17
      * (1 - remote.sneakBlend) * (remote.pendamping ? 0.4 : 1);
    terapkanJongkok(remote.grupAtas, remote.sneakBlend);
    // Sayap + badan terbang pemain lain: condong mengikuti kecepatan
    // dan arah vertikal, banking dari laju belok, tidak tegak patung.
    const remoteTerbang = (render.bit & MP_BIT.terbang) !== 0;
    remote.flyBlend += ((remoteTerbang ? 1 : 0) - remote.flyBlend)
      * Math.min(1, dt * 3.5);
    remote.bukaSayap += (((remoteTerbang || (render.bit & MP_BIT.udara))
      ? 1 : 0) - remote.bukaSayap) * Math.min(1, dt * (remoteTerbang ? 4 : 2.5));
    let lajuBelok = 0;
    if (dt > 0) {
      let diffHadap = render.hadap - remote.hadapLalu;
      while (diffHadap > Math.PI) diffHadap -= Math.PI * 2;
      while (diffHadap < -Math.PI) diffHadap += Math.PI * 2;
      lajuBelok = diffHadap / dt;
    }
    remote.hadapLalu = render.hadap;
    const bankTarget = remoteTerbang
      ? THREE.MathUtils.clamp(lajuBelok * 0.40, -0.55, 0.55) : 0;
    remote.bankBadan += (bankTarget - remote.bankBadan) * Math.min(1, dt * 5);
    const pitchTarget = THREE.MathUtils.clamp(
      0.68 + kecepatan * 0.035 - remote.kecepatanY * 0.07, 0.30, 1.20);
    remote.pitchBadan += (pitchTarget - remote.pitchBadan)
      * Math.min(1, dt * 4);
    const ampTarget = remoteTerbang
      ? (remote.kecepatanY > 0.6 ? 1 : remote.kecepatanY < -2.5 ? 0.12 : 0.32)
      : 0;
    remote.ampKepak += (ampTarget - remote.ampKepak) * Math.min(1, dt * 5);
    remote.kepakPhase += dt * (6 + remote.ampKepak * 5);
    if (remote.flyBlend > 0.01) {
      const fb = remote.flyBlend;
      const goyang = Math.sin(remote.kepakPhase) * 0.03 * remote.ampKepak;
      remote.model.rotation.x = THREE.MathUtils.lerp(
        remote.model.rotation.x, remote.pitchBadan + goyang, fb);
      remote.model.rotation.z = remote.bankBadan * fb;
      remote.model.position.y += 0.9 * (1 - Math.cos(remote.pitchBadan)) * fb;
      remote.model.position.z = -Math.sin(remote.pitchBadan) * 0.9 * fb;
      if (remote.grupAtas) remote.grupAtas.rotation.x -= fb * 0.24;
      const flutter = Math.sin(remote.kepakPhase - 0.6) * 0.08;
      if (remote.armL) {
        remote.armL.rotation.x = THREE.MathUtils.lerp(remote.armL.rotation.x, 0.18 + flutter, fb);
        remote.armL.rotation.z = THREE.MathUtils.lerp(remote.armL.rotation.z, -0.58, fb);
      }
      if (remote.armR && punchEnv <= 0) {
        remote.armR.rotation.x = THREE.MathUtils.lerp(remote.armR.rotation.x, 0.18 - flutter, fb);
        remote.armR.rotation.z = THREE.MathUtils.lerp(remote.armR.rotation.z, 0.58, fb);
      }
      if (remote.legL) remote.legL.rotation.x = THREE.MathUtils.lerp(
        remote.legL.rotation.x, 0.55 + flutter * 0.6, fb);
      if (remote.legR) remote.legR.rotation.x = THREE.MathUtils.lerp(
        remote.legR.rotation.x, 0.68 - flutter * 0.6, fb);
    } else {
      remote.model.rotation.z = 0;
      remote.model.position.z = 0;
    }
    if (remote.sayap && remote.butuhSayap) {
      animasiSayap(remote.sayap, {
        buka: remote.bukaSayap, fase: remote.kepakPhase,
        amp: remote.ampKepak, bank: remote.bankBadan * remote.flyBlend,
        goyang: Math.sin(remote.walkPhase) * 0.04 * remote.moveBlend
          * (1 - remote.flyBlend), t: t + remote.phase
      });
    }
    // Senjata pemain lain: pose membidik, efek tembakan saat bit
    // tembak menyala, badan jatuh saat HP habis lalu bangun respawn.
    const itemRemote = render.indeksItem >= 0
      ? ITEM_CATALOG[render.indeksItem] : null;
    const senjataRemote = itemRemote && itemRemote.senjata
      ? itemRemote.senjata : null;
    remote.aimBlend += ((senjataRemote && remote.hp > 0 ? 1 : 0)
      - remote.aimBlend) * Math.min(1, dt * 10);
    if (remote.aimBlend > 0.01) {
      const ab = remote.aimBlend;
      if (remote.armR) {
        remote.armR.rotation.x = THREE.MathUtils.lerp(
          remote.armR.rotation.x, -1.32, ab);
        remote.armR.rotation.z = THREE.MathUtils.lerp(
          remote.armR.rotation.z, -0.06, ab);
      }
      if (remote.armL && senjataRemote && senjataRemote !== 'pistol') {
        remote.armL.rotation.x = THREE.MathUtils.lerp(
          remote.armL.rotation.x, -1.12, ab);
        remote.armL.rotation.z = THREE.MathUtils.lerp(
          remote.armL.rotation.z, 0.38, ab);
      }
    }
    if (senjataRemote && (render.bit & MP_BIT.tembak) && remote.hp > 0) {
      remote.tembakTimer -= dt;
      if (remote.tembakTimer <= 0) {
        remote.tembakTimer = SENJATA[senjataRemote].jeda;
        efekTembakRemote(remote, senjataRemote);
        if (remote.pegangan) {
          remote.pegangan.rotation.x = -SENJATA[senjataRemote].kick * 0.14;
        }
      }
    } else {
      remote.tembakTimer = 0;
    }
    if (remote.pegangan && remote.pegangan.rotation.x !== 0) {
      remote.pegangan.rotation.x *= Math.exp(-dt * 11);
    }
    if (remote.hp <= 0 || (render.bit & MP_BIT.mati)) {
      remote.model.rotation.x += (-Math.PI / 2 + 0.12
        - remote.model.rotation.x) * Math.min(1, dt * 7);
    }
    if (remote.eyePivots.length) {
      if (remote.blinkPhase < 0) {
        remote.blinkTimer -= dt;
        if (remote.blinkTimer <= 0) remote.blinkPhase = 0;
      } else {
        remote.blinkPhase += dt / 0.22;
        const k = remote.blinkPhase >= 1
          ? 1 : 1 - Math.sin(Math.min(remote.blinkPhase, 1) * Math.PI) * 0.92;
        remote.eyePivots.forEach(p => { p.scale.y = Math.max(k, 0.08); });
        if (remote.blinkPhase >= 1) {
          remote.eyePivots.forEach(p => { p.scale.y = 1; });
          remote.blinkPhase = -1;
          remote.blinkTimer = 2 + Math.random() * 3;
        }
      }
    }
  }
}
function proyeksiPlayerRemote() {
  for (const remote of mpRemote.values()) {
    const tampil = remote.group.visible && remote.dimensi === dimensi;
    const proyeksi = (tinggi, elemen, geserY) => {
      if (!elemen) return;
      if (!tampil) { elemen.style.visibility = 'hidden'; return; }
      const pos = remote.group.position.clone()
        .add(new THREE.Vector3(0, tinggi, 0)).project(camera);
      if (pos.z >= 1) { elemen.style.visibility = 'hidden'; return; }
      const x = (pos.x * 0.5 + 0.5) * innerWidth;
      const y = (-pos.y * 0.5 + 0.5) * innerHeight;
      elemen.style.transform =
        `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - ${geserY}px))`;
      elemen.style.visibility = 'visible';
    };
    const tinggiNama = remote.pendamping ? 1.12 : 1.94 - remote.sneakBlend * 0.24;
    proyeksi(tinggiNama, remote.namaEl, 0);
    if (remote.healthBarEl) {
      const tampilBar = tampil && !remote.pendamping
        && remote.hp < HP_MAKS && remote.hp > 0;
      remote.healthBarEl.classList.toggle('hidden', !tampilBar);
      if (tampilBar) {
        const isi = remote.healthBarEl.firstChild;
        isi.style.width = Math.max(0, remote.hp) + '%';
        isi.classList.toggle('rendah', remote.hp <= 30);
        proyeksi(tinggiNama + 0.16, remote.healthBarEl, 0);
      }
    }
    if (remote.bubbleTimer > 0) {
      proyeksi(remote.pendamping ? 1.42 : 2.3 - remote.sneakBlend * 0.24, remote.bubbleEl, 14);
    } else if (remote.bubbleEl) {
      remote.bubbleEl.style.visibility = 'hidden';
    }
  }
}

// --- Kirim posisi sendiri ---
function mpKeadaanSendiri() {
  const sebelum = mpTerakhirKirim;
  const dx = sebelum ? player.position.x - sebelum.xAbs : 0;
  const dz = sebelum ? player.position.z - sebelum.zAbs : 0;
  const bergerak = Math.hypot(dx, dz) > 0.03;
  let bit = 0;
  if (dimensi === 'nether') bit |= MP_BIT.nether;
  if (bergerak) bit |= MP_BIT.gerak;
  if (bergerak && runBlend > 0.5) bit |= MP_BIT.lari;
  if (sneakBlend > 0.5) bit |= MP_BIT.jongkok;
  if (punchPhase >= 0 || punchHeld || klikKiriDesktopDitahan || pukulKeyboardDitahan) bit |= MP_BIT.punch;
  if (!grounded) bit |= MP_BIT.udara;
  if (sayapDipakai) bit |= MP_BIT.sayap;
  if (terbang) bit |= MP_BIT.terbang;
  if (triggerTembak || performance.now() - terakhirTembak < 160) {
    bit |= MP_BIT.tembak;
  }
  if (playerMati) bit |= MP_BIT.mati;
  const itemId = itemAktifId();
  const indeksItem = itemId ? ITEM_CATALOG.findIndex(i => i.id === itemId) : -1;
  return {
    xAbs: player.position.x, zAbs: player.position.z,
    x: mpBulat(player.position.x - originDimensi()),
    y: mpBulat(player.position.y),
    z: mpBulat(player.position.z),
    hadap: mpBulat(facing), bit, indeksItem, hp: Math.round(hpPlayer)
  };
}
function mpKirimPosisi(paksa = false) {
  if (!mpAktif || !mpUid || performance.now() < mpJedaSampai) return;
  const kini = mpKeadaanSendiri();
  const lalu = mpTerakhirKirim;
  const berubah = !lalu
    || Math.hypot(kini.xAbs - lalu.xAbs, kini.zAbs - lalu.zAbs) > 0.02
    || Math.abs(kini.y - lalu.y) > 0.02
    || Math.abs(mpLerpSudut(lalu.hadap, kini.hadap, 1) - lalu.hadap) > 0.03
    || kini.bit !== lalu.bit || kini.indeksItem !== lalu.indeksItem
    || kini.hp !== lalu.hp;
  const heartbeat = performance.now() - mpWaktuKirimTerakhir > 4000;
  if (!paksa && !berubah && !heartbeat) return;
  mpTerakhirKirim = kini;
  mpWaktuKirimTerakhir = performance.now();
  setDoc(doc(mpDbSiap(), 'pemain', mpUid), {
    nama: mpEncodeNama(playerName.slice(0, 16), kini.indeksItem, kini.bit, kini.hp),
    karakter: mpGender,
    x: kini.x, y: kini.y, z: kini.z, hadap: kini.hadap,
    waktu: serverTimestamp()
  }).catch(mpTandaiGagal);
}

async function mulaiMultiplayer(kind) {
  if (mpAktif) return;
  mpGender = kind === 'cewek' ? 'cewek' : 'cowok';
  let user = null;
  try { user = getAuth().currentUser; } catch (e) { /* belum login */ }
  if (!user) {
    showToast('Multiplayer butuh login. Main lokal dulu ya.');
    return;
  }
  mpUid = user.uid;
  mpAktif = true;
  const db = mpDbSiap();
  const waktuGabung = Date.now();
  // Blok bersama: snapshot awal memuat dunia yang sudah ada, lalu
  // perubahan player lain diterapkan real-time. Penanda portal
  // diterapkan sesudah blok rangka pada snapshot awal.
  let blokAwalSelesai;
  const blokAwal = new Promise(r => { blokAwalSelesai = r; });
  onSnapshot(collection(db, 'blok_dunia'), snap => {
    const perubahan = snap.docChanges();
    const urut = [...perubahan].sort((a, b) =>
      (String(a.doc.data().oleh).startsWith('@portal') ? 1 : 0)
      - (String(b.doc.data().oleh).startsWith('@portal') ? 1 : 0));
    for (const ubah of urut) {
      if (ubah.type === 'removed') continue;
      mpTerapkanDokBlok(ubah.doc.id, ubah.doc.data(), !mpSnapshotBlokAwal);
    }
    if (!mpSnapshotBlokAwal) {
      mpSnapshotBlokAwal = true;
      blokAwalSelesai();
    }
  }, mpTandaiGagal);
  let pemainAwal = true;
  onSnapshot(collection(db, 'pemain'), snap => {
    for (const ubah of snap.docChanges()) {
      if (ubah.type === 'removed') mpHapusRemote(ubah.doc.id, true);
      else mpTerimaPemain(ubah.doc.id, ubah.doc.data(), pemainAwal);
    }
    pemainAwal = false;
  }, mpTandaiGagal);
  const qChat = query(collection(db, 'chat'),
    where('waktu', '>', Timestamp.fromMillis(waktuGabung - 2000)),
    orderBy('waktu'));
  onSnapshot(qChat, snap => {
    for (const ubah of snap.docChanges()) {
      if (ubah.type === 'added') mpTerimaChat(ubah.doc.data());
    }
  }, mpTandaiGagal);
  mpKirimPosisi(true);
  mpTimerKirim = setInterval(() => mpKirimPosisi(false), 125);
  addEventListener('beforeunload', () => {
    // Presence dibersihkan sebisa mungkin; bila tab ditutup paksa,
    // dokumen kadaluarsa sendiri sesudah 20 detik tanpa heartbeat.
    if (mpUid) deleteDoc(doc(db, 'pemain', mpUid)).catch(() => {});
  });
  await blokAwal;
  showToast('Multiplayer tersambung. Pemain lain yang masuk akan muncul di kampung ini.');
}

// ---------- Landscape wajib + Layar Penuh ----------
let pausedPortrait = false;
const rotateOverlay = document.getElementById('rotate-overlay');
function inputSedangFokus() {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement;
}
function updateOrientation() {
  // Keyboard HP menyusutkan viewport: jangan anggap portrait gara-gara itu.
  if (inputSedangFokus()) return;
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
  btnFullscreen.querySelector('.label-tombol').textContent = isFullscreen() ? 'Keluar Layar Penuh' : 'Layar Penuh';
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
document.addEventListener('fullscreenchange', () => { updateFullscreenButton(); updateOrientation(); resize(true); });
document.addEventListener('webkitfullscreenchange', () => { updateFullscreenButton(); updateOrientation(); resize(true); });

// ---------- Resize ----------
// Black screen glitch saat keyboard muncul/hilang: dulu tiap event
// resize langsung renderer.setSize() mengikuti innerHeight yang
// menyusut/membesar karena keyboard, sehingga buffer WebGL dialokasi
// ulang dan tampil hitam sesaat. Sekarang: meta viewport memakai
// interactive-widget=overlays-content (keyboard menimpa, layout tidak
// berubah) DAN resize saat input fokus ditunda sampai keyboard tutup,
// dengan debounce. Ukuran render dipertahankan selama mengetik.
let ukuranRender = { w: 0, h: 0 };
let resizeTimer = 0;
function resize(paksa = false) {
  if (!paksa && inputSedangFokus()) { jadwalResize(); return; }
  const w = innerWidth, h = innerHeight;
  if (!paksa && w === ukuranRender.w && h === ukuranRender.h) { updateOrientation(); return; }
  ukuranRender = { w, h };
  renderer.setSize(w, h, false); // CSS canvas 100%x100% yang mengatur tampil
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  updateOrientation();
}
function jadwalResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => resize(), 300);
}
addEventListener('resize', jadwalResize);
addEventListener('orientationchange', () => setTimeout(() => resize(true), 80));
if (window.visualViewport) {
  // Keyboard mengubah visualViewport, bukan layout: abaikan selama fokus,
  // sesudahnya debounce di jadwalResize yang memutuskan.
  visualViewport.addEventListener('resize', jadwalResize);
}
document.addEventListener('focusout', jadwalResize);
resize(true);
updateFullscreenButton();

// ---------- Loop ----------
const clock = new THREE.Clock();
let cahayaBlokTerakhir = -1;
const WALK_SPEED = 3.2;   // kecepatan jalan normal
const RUN_SPEED = 5.8;    // kecepatan berlari (joystick penuh / Shift)

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (pausedPortrait) return; // portrait: game pause di balik overlay putar HP
  if (panelInventoryTerbuka) { renderer.render(scene, camera); return; }

  // Arah input relatif kamera
  let ix = 0, iz = 0;
  if (keys[hotkeys.maju] || keys['ArrowUp']) iz += 1;
  if (keys[hotkeys.mundur] || keys['ArrowDown']) iz -= 1;
  if (keys[hotkeys.kiri] || keys['ArrowLeft']) ix -= 1;
  if (keys[hotkeys.kanan] || keys['ArrowRight']) ix += 1;
  if (joy.active) { ix += joy.x; iz -= joy.y; }
  const mag = Math.hypot(ix, iz);
  const moving = started && mag > 0.12;

  // Berlari: joystick didorong penuh sampai tepi, atau Shift di keyboard.
  // runBlend mengejar targetnya pelan-pelan supaya transisi jalan<->lari halus.
  const joyMag = joy.active ? Math.hypot(joy.x, joy.y) : 0;
  const mauLari = moving && !terbang && !sneakHeld && (joyMag > 0.92 || keys[hotkeys.lari]
    || (hotkeys.lari === 'ShiftLeft' && keys['ShiftRight']));
  runBlend += ((mauLari ? 1 : 0) - runBlend) * Math.min(1, dt * 6);
  if (Math.abs(runBlend - (mauLari ? 1 : 0)) < 0.001) runBlend = mauLari ? 1 : 0;
  // Saat terbang tombol jongkok = turun, badan tidak ikut jongkok.
  sneakBlend += ((sneakHeld && started && !terbang ? 1 : 0) - sneakBlend)
    * Math.min(1, dt * 12);
  const speed = THREE.MathUtils.lerp(WALK_SPEED, RUN_SPEED, runBlend)
    * THREE.MathUtils.lerp(1, 0.42, sneakBlend) // jongkok jalan lebih pelan
    * (bidikAktif() && !terbang ? 0.55 : 1); // membidik jalan lebih pelan

  if (terbang && started) {
    // Terbang mengikuti POV asli: arah horizontal dari input relatif
    // kamera, naik-turun mengikuti pitch kamera saat maju (lihat atas
    // naik, lihat bawah menukik), ditambah tahan lompat/jongkok.
    const fxT = -Math.sin(camYaw), fzT = -Math.cos(camYaw);
    const rxT = -fzT, rzT = fxT;
    let arahX = Math.sin(facing), arahZ = Math.cos(facing);
    if (moving) {
      const nx = ix / Math.max(mag, 1), nz = iz / Math.max(mag, 1);
      arahX = fxT * nz + rxT * nx;
      arahZ = fzT * nz + rzT * nx;
      const panjang = Math.hypot(arahX, arahZ) || 1;
      arahX /= panjang; arahZ /= panjang;
    }
    const majuInput = moving ? THREE.MathUtils.clamp(iz, -1, 1) : 0;
    const menukik = Math.max(0, Math.sin(camPitch)) * Math.max(0, majuInput);
    const mendaki = Math.max(0, -Math.sin(camPitch)) * Math.max(0, majuInput);
    // Momentum: menukik menambah kecepatan, mendaki menguranginya,
    // tanpa input meluncur santai, joystick penuh/Shift lebih cepat.
    const targetMaju = THREE.MathUtils.clamp(
      (moving ? 5.4 + Math.min(mag, 1) * 2.2 : 3.9)
      + (joyMag > 0.92 || keys[hotkeys.lari] ? 2.4 : 0)
      + menukik * 5.0 - mendaki * 2.2, 2.6, 13);
    kecepatanMaju += (targetMaju - kecepatanMaju) * Math.min(1, dt * 1.1);
    const targetVelX = arahX * kecepatanMaju * Math.cos(camPitch * Math.max(0, majuInput));
    const targetVelZ = arahZ * kecepatanMaju * Math.cos(camPitch * Math.max(0, majuInput));
    velTerbangXZ.x += (targetVelX - velTerbangXZ.x) * Math.min(1, dt * 3.2);
    velTerbangXZ.z += (targetVelZ - velTerbangXZ.z) * Math.min(1, dt * 3.2);
    const terhalangTerbang = gerakHorizontal(player.position,
      velTerbangXZ.x * dt, velTerbangXZ.z * dt);
    if (terhalangTerbang) kecepatanMaju *= Math.max(0, 1 - dt * 2.5);
    player.position.x = THREE.MathUtils.clamp(player.position.x,
      originDimensi() - BOUND, originDimensi() + BOUND);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -BOUND, BOUND);
    // Hadap + banking mengikuti belokan.
    const targetHadap = Math.atan2(velTerbangXZ.x, velTerbangXZ.z);
    let diffHadap = targetHadap - facing;
    while (diffHadap > Math.PI) diffHadap -= Math.PI * 2;
    while (diffHadap < -Math.PI) diffHadap += Math.PI * 2;
    const langkahHadap = diffHadap * Math.min(1, dt * 5);
    facing += langkahHadap;
    const bankTarget = THREE.MathUtils.clamp(
      (dt > 0 ? langkahHadap / dt : 0) * 0.38, -0.55, 0.55);
    bankBadan += (bankTarget - bankBadan) * Math.min(1, dt * 5);
    // Vertikal: pitch kamera + tombol, meluncur turun pelan bila diam.
    let targetVelY = -Math.sin(camPitch) * kecepatanMaju
      * Math.max(0, majuInput) - 0.55;
    if (jumpHeld) targetVelY = Math.max(targetVelY, 3.6);
    if (sneakHeld) targetVelY = Math.min(targetVelY, -4.4);
    targetVelY = THREE.MathUtils.clamp(targetVelY, -8, 5.5);
    velY += (targetVelY - velY) * Math.min(1, dt * 3.4);
    player.position.y += velY * dt;
    if (player.position.y > 42) { // langit-langit lembut di atas map
      player.position.y = 42;
      velY = Math.min(velY, 0);
    }
    if (velY > 0 && blokBertabrakan(
        player.position.x, player.position.y, player.position.z)) {
      const mentok = blokBertabrakan(
        player.position.x, player.position.y, player.position.z);
      player.position.y = mentok.userData.posisiAwal.y
        + mentok.userData.tabrak.y0 - BADAN_TINGGI;
      velY = 0;
    }
    const pijakanTerbang = tinggiPijakan(
      player.position.x, player.position.y, player.position.z);
    if (player.position.y <= pijakanTerbang + 0.02 && velY <= 0.6) {
      // Mendarat mulus: berhenti terbang, sayap kembali jadi perisai.
      if (velY < -2.2) {
        mainkanSfx('mendarat', { volume: 0.5, pitch: 0.85 + Math.random() * 0.2 });
      }
      player.position.y = pijakanTerbang;
      velY = 0;
      terbang = false;
      grounded = true;
      kecepatanMaju = 0;
      velTerbangXZ.x = 0; velTerbangXZ.z = 0;
    }
  } else if (moving) {
    const nx = ix / Math.max(mag, 1), nz = iz / Math.max(mag, 1);
    // forward kamera di bidang tanah
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = -fz, rz = fx;
    const vx = fx * nz + rx * nx;
    const vz = fz * nz + rz * nx;
    gerakHorizontal(player.position, vx * speed * dt, vz * speed * dt);
    player.position.x = THREE.MathUtils.clamp(player.position.x,
      originDimensi() - BOUND, originDimensi() + BOUND);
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
  if (!terbang && grounded && player.position.y > pijakan + 0.02) grounded = false; // pijakan hilang/pergi
  if (terbang) {
    // Vertikal sudah ditangani fisika terbang di atas.
  } else if (!grounded) {
    const kecepatanJatuh = velY;
    velY += GRAVITY * dt;
    player.position.y += velY * dt;
    if (velY > 0) { // naik: kepala mentok bawah blok
      const mentok = blokBertabrakan(player.position.x, player.position.y, player.position.z);
      if (mentok) {
        player.position.y = mentok.userData.posisiAwal.y + mentok.userData.tabrak.y0 - BADAN_TINGGI;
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
  updatePortal(dt, clock.elapsedTime);

  // Animasi jalan/berlari: ayun lengan/kaki berlawanan; saat lari ayunannya
  // lebih besar (runBlend 0 = jalan, 1 = lari penuh).
  const t = clock.elapsedTime;
  // Animasi punch Minecraft: ayunan lengan kanan singkat berulang.
  // Envelope 0..1; ditahan = langsung ayunan berikutnya tanpa jeda.
  let punchEnv = 0;
  if (punchPhase >= 0) {
    punchPhase += dt / PUNCH_DURASI;
    if (punchPhase >= 1) {
      punchPhase = (punchHeld || klikKiriDesktopDitahan || pukulKeyboardDitahan || punchQueued) ? 0 : -1;
      punchQueued = false;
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
    // Kaki tetap menapak saat jongkok: hanya ayun jalan yang dikecilkan.
    const sKaki = s * (1 - sneakBlend * 0.55);
    if (limbs.legL) limbs.legL.rotation.x = -sKaki * 0.85;
    if (limbs.legR) limbs.legR.rotation.x = sKaki * 0.85;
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
  // Keadaan sayap + badan terbang, semua transisi delta-time agar
  // mulus sama di 60/90/120 FPS. Badan tidak tegak patung: condong
  // mengikuti kecepatan dan arah vertikal, banking saat berbelok,
  // kepala menengadah, kaki menjuntai, lengan rileks tertinggal.
  flyBlend += ((terbang ? 1 : 0) - flyBlend) * Math.min(1, dt * 3.5);
  if (!terbang) bankBadan += (0 - bankBadan) * Math.min(1, dt * 5);
  const targetBuka = terbang ? (sneakHeld ? 0.55 : 1)
    : (!grounded && sayapDipakai ? 0.30 : 0);
  bukaSayap += (targetBuka - bukaSayap)
    * Math.min(1, dt * (terbang ? 4.5 : 2.6));
  const targetAmp = terbang
    ? (jumpHeld || velY > 1.2 ? 1
      : velY < -2.5 ? 0.12 : 0.32)
    : 0;
  ampKepak += (targetAmp - ampKepak) * Math.min(1, dt * 5);
  kepakPhase += dt * (6 + ampKepak * 5);
  const targetPitch = THREE.MathUtils.clamp(
    0.68 + kecepatanMaju * 0.035 - velY * 0.07, 0.30, 1.20);
  pitchBadan += (targetPitch - pitchBadan) * Math.min(1, dt * 4);
  if (limbs && flyBlend > 0.01) {
    const fb = flyBlend;
    const flutter = Math.sin(kepakPhase - 0.6) * 0.08;
    if (limbs.armL) {
      limbs.armL.rotation.x = THREE.MathUtils.lerp(limbs.armL.rotation.x, 0.18 + flutter, fb);
      limbs.armL.rotation.z = THREE.MathUtils.lerp(limbs.armL.rotation.z, -0.58, fb);
    }
    if (limbs.armR && punchEnv <= 0) {
      limbs.armR.rotation.x = THREE.MathUtils.lerp(limbs.armR.rotation.x, 0.18 - flutter, fb);
      limbs.armR.rotation.z = THREE.MathUtils.lerp(limbs.armR.rotation.z, 0.58, fb);
    }
    if (limbs.legL) limbs.legL.rotation.x = THREE.MathUtils.lerp(
      limbs.legL.rotation.x, 0.55 + flutter * 0.6, fb);
    if (limbs.legR) limbs.legR.rotation.x = THREE.MathUtils.lerp(
      limbs.legR.rotation.x, 0.68 - flutter * 0.6, fb);
  }
  // Pose membidik senjata: lengan kanan terangkat lurus ke arah
  // bidikan kamera (mengikuti pitch), senjata panjang ditopang
  // lengan kiri. Recoil mengangkat lengan sesaat (kickSenjata).
  if (limbs && aimBlend > 0.01) {
    const ab = aimBlend;
    const pitchLengan = -1.32 + camPitch * 0.78 - kickSenjata * 0.13;
    if (limbs.armR) {
      limbs.armR.rotation.x = THREE.MathUtils.lerp(
        limbs.armR.rotation.x, pitchLengan, ab);
      limbs.armR.rotation.z = THREE.MathUtils.lerp(
        limbs.armR.rotation.z, -0.06, ab);
    }
    const idSenjata = senjataAktifId();
    if (limbs.armL && idSenjata && idSenjata !== 'pistol') {
      limbs.armL.rotation.x = THREE.MathUtils.lerp(
        limbs.armL.rotation.x, -1.12 + camPitch * 0.72, ab);
      limbs.armL.rotation.z = THREE.MathUtils.lerp(
        limbs.armL.rotation.z, 0.38, ab);
    }
  }
  if (model) {
    // Bobbing ringan saat jalan, lebih terasa saat berlari; saat
    // terbang bobbing mengikuti kepakan sayap.
    const bobDarat = moving && !terbang
      ? Math.abs(Math.sin(walkPhase)) * THREE.MathUtils.lerp(0.05, 0.095, runBlend)
      : (breath * 0.5 + 0.5) * 0.012;
    const bobTerbang = Math.sin(kepakPhase) * 0.045 * ampKepak
      + Math.sin(t * 2.3) * 0.02;
    model.position.y = THREE.MathUtils.lerp(bobDarat, bobTerbang, flyBlend)
      + 0.9 * (1 - Math.cos(pitchBadan)) * flyBlend;
    // Condong lari di darat; condong terbang mengikuti pitch badan
    // dengan poros pinggul (kompensasi posisi di atas/bawah).
    const goyangKepak = Math.sin(kepakPhase) * 0.03 * ampKepak;
    model.rotation.x = THREE.MathUtils.lerp(
      runBlend * 0.17 * (1 - sneakBlend), pitchBadan + goyangKepak, flyBlend);
    model.rotation.z = bankBadan * flyBlend;
    terapkanJongkok(grupAtas, sneakBlend);
    // Kepala + dada menengadah melawan condong badan agar pandangan
    // tetap ke arah terbang, bukan menunduk ke tanah.
    if (grupAtas) grupAtas.rotation.x -= flyBlend * 0.24;
    // Badan diam saat punch, seperti Minecraft: hanya lengan kanan bergerak.
    model.rotation.y = 0;
    model.position.z = -Math.sin(pitchBadan) * 0.9 * flyBlend;
  }
  if (sayapLokal && sayapDipakai) {
    animasiSayap(sayapLokal, {
      buka: bukaSayap, fase: kepakPhase, amp: ampKepak,
      bank: bankBadan * flyBlend,
      goyang: Math.sin(walkPhase) * 0.04 * (moving && !terbang ? 1 : 0)
        * (1 - flyBlend),
      t
    });
  }

  // NPC spawn bergerak bebas di peta 12x12: idle sebentar (napas/kedip),
  // jalan ke titik acak, kadang lari, berhenti, lalu ganti arah lagi.
  // Tiap bot pola waktunya beda agar tidak bergerak kompak. Tanpa tabrakan,
  // jadi tidak mengganggu gerak player, dan selalu di dalam batas peta.
  for (const bot of bots) {
    if (bot.mati) {
      // NPC mati: badan jatuh miring ke tanah lalu hilang.
      bot.matiTimer -= dt;
      bot.model.rotation.x += (-Math.PI / 2 + 0.12 - bot.model.rotation.x)
        * Math.min(1, dt * 7);
      bot.model.position.y = Math.max(0.12, bot.model.position.y);
      if (bot.bubbleEl) bot.bubbleEl.classList.add('hidden');
      if (bot.healthBarEl) bot.healthBarEl.classList.add('hidden');
      if (bot.matiTimer <= 0) bot.hapusNanti = true;
      continue;
    }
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
        bot.buildPlan = null;
        bot.buildCooldown = 20 + Math.random() * 22;
        bot.state = 'idle'; bot.stateTimer = 1 + Math.random() * 2.4;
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
            mainkanSuaraBlok(sel.jenis, 'Pasang', {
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
          const tinggiDepan = depan ? depan.userData.posisiAwal.y + depan.userData.tabrak.y1 : 0;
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
        if (mentok) { bot.group.position.y = mentok.userData.posisiAwal.y + mentok.userData.tabrak.y0 - BADAN_TINGGI; bot.velY = 0; }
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
    const ayunKaki = ayun * (1 - bot.sneakBlend * 0.55);
    if (bot.legL) bot.legL.rotation.x = -ayunKaki * 0.85;
    if (bot.legR) bot.legR.rotation.x = ayunKaki * 0.85;
    // Animasi punch NPC sama seperti player gaya Minecraft: hanya lengan
    // kanan berayun ke depan-bawah, badan diam, tanpa damage.
    let botPunchEnv = 0;
    if (bot.punchPhase >= 0) {
      bot.punchPhase += dt / PUNCH_DURASI;
      if (bot.punchPhase >= 1) bot.punchPhase = bot.state === 'break' ? 0 : -1;
      else botPunchEnv = Math.pow(Math.sin(Math.min(bot.punchPhase * 1.12, 1) * Math.PI), 0.65);
    }
    if (botPunchEnv > 0 && bot.armR) {
      bot.armR.rotation.x = THREE.MathUtils.lerp(bot.armR.rotation.x, -1.3, botPunchEnv);
      bot.armR.rotation.z = -0.1 * botPunchEnv;
    }
    segarkanPeganganBot(bot, bot.state === 'build' && bot.buildPlan
      ? (bot.buildPlan[bot.buildIndex]?.jenis || null)
      : bot.state === 'break' ? 'beliung-batu' : null);
    bot.model.rotation.y = 0;
    bot.model.position.z = 0;
    bot.model.position.y = bot.moveBlend > 0.02
      ? Math.abs(Math.sin(bot.walkPhase)) * THREE.MathUtils.lerp(0.05, 0.095, bot.runBlend) * bot.moveBlend
      : (botBreath * 0.5 + 0.5) * 0.012;
    bot.model.rotation.x = bot.runBlend * bot.moveBlend * 0.17 * (1 - bot.sneakBlend);
    terapkanJongkok(bot.grupAtas, bot.sneakBlend);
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

  for (const bot of [...bots]) {
    if (bot.hapusNanti) { hapusBot(bot); updateModMenu(); }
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
  const target = player.position.clone().add(new THREE.Vector3(
    0, 1.45 - sneakBlend * 0.24 - flyBlend * 0.30, 0));
  const rawBlend = THREE.MathUtils.clamp(
    (POV_BLEND_DIST - camDist) / (POV_BLEND_DIST - POV_FULL_DIST), 0, 1);
  // Scope sniper masuk POV penuh agar badan sendiri tidak menutupi
  // lingkaran scope; lepas scope kamera kembali ke jarak semula.
  const scopeZoom = senjataAktifId() === 'sniper' && bidikAktif();
  const targetBlend = started
    ? (scopeZoom ? 1 : rawBlend * rawBlend * (3 - 2 * rawBlend)) : 0;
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
      o.material = (badanTerlihat || o.userData.lenganPov || o.userData.sayapPov)
        ? o.userData.matAsli : matBayanganSaja;
      o.castShadow = true;
    });
  }

  // TTP bebas: kamera mengikuti pitch penuh, boleh di bawah target
  // (melihat ke atas) maupun hampir tegak di atas. Satu-satunya batas:
  // kamera tidak masuk tanah/pijakan player.
  // Recoil menggeser kamera sesaat: pitch efektif naik (kick) lalu
  // pulih; sebagian kenaikan permanen sudah masuk camPitch sendiri.
  const pitchKam = camPitch - recoilPitch;
  const yawKam = camYaw + recoilYaw;
  const orbitPos = new THREE.Vector3(
    target.x + Math.sin(yawKam) * Math.cos(pitchKam) * camDist,
    target.y + Math.sin(pitchKam) * camDist,
    target.z + Math.cos(yawKam) * Math.cos(pitchKam) * camDist
  );
  orbitPos.y = Math.max(orbitPos.y, player.position.y + 0.3);
  const fx = -Math.sin(yawKam), fz = -Math.cos(yawKam);
  const bobPov = terbang
    ? Math.sin(kepakPhase) * 0.035 * ampKepak
    : moving ? Math.abs(Math.sin(walkPhase)) * 0.035 : Math.sin(t * 1.9) * 0.006;
  // POV asli: mata mengikuti badan yang condong terbang (maju dan
  // turun), sayap terlihat di tepi layar saat mengepak tanpa
  // menghalangi crosshair di tengah.
  const eyeMaju = 0.12 + flyBlend * 0.28;
  const eyePos = player.position.clone().add(new THREE.Vector3(
    fx * eyeMaju,
    1.58 - sneakBlend * 0.26 - flyBlend * 0.45 + bobPov,
    fz * eyeMaju)); // POV ikut turun saat jongkok dan condong terbang
  const lookDir = new THREE.Vector3(
    fx * Math.cos(pitchKam), -Math.sin(pitchKam), fz * Math.cos(pitchKam));
  const povLook = eyePos.clone().add(lookDir.multiplyScalar(10));
  camera.position.lerpVectors(orbitPos, eyePos, povBlend);
  camera.lookAt(target.clone().lerp(povLook, povBlend));
  // Kamera ikut miring banking sebagian (orang ketiga dan POV),
  // dan FOV melebar halus saat terbang cepat agar terasa meluncur.
  if (flyBlend > 0.01) camera.rotateZ(bankBadan * 0.25 * flyBlend);
  const targetFov = scopeZoom ? 22
    : bidikAktif() ? 46
    : 55 + flyBlend * THREE.MathUtils.clamp((kecepatanMaju - 5) * 1.1, 0, 8);
  if (Math.abs(camera.fov - targetFov) > 0.02) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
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
    namaKepala.style.visibility = namaFixedDiLayar(1.94 - sneakBlend * 0.24, namaKepala, 0) ? 'visible' : 'hidden';
  } else {
    namaKepala.style.visibility = 'hidden';
  }

  // Nama Muse + bubble semua NPC fixed menempel di kepala, proyeksi
  // sinkron frame ini agar tidak tertinggal saat kamera digeser.
  if (started && dimensi !== 'kampung') {
    if (museBot?.namaEl) museBot.namaEl.style.visibility = 'hidden';
    for (const bot of bots) if (bot.bubbleEl) bot.bubbleEl.style.visibility = 'hidden';
  }
  if (started && dimensi === 'kampung') {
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
    if (museBot) proyeksiBot(museBot, 1.94 - museBot.sneakBlend * 0.24, museBot.namaEl, 0);
    for (const bot of bots) {
      const tampilBar = !bot.mati && (bot.hp ?? HP_MAKS) < HP_MAKS;
      if (tampilBar && !bot.healthBarEl) {
        bot.healthBarEl = document.createElement('div');
        bot.healthBarEl.className = 'bar-health-kepala';
        bot.healthBarEl.innerHTML = '<div></div>';
        document.getElementById('ui').appendChild(bot.healthBarEl);
      }
      if (bot.healthBarEl) {
        bot.healthBarEl.classList.toggle('hidden', !tampilBar);
        if (tampilBar) {
          const isi = bot.healthBarEl.firstChild;
          isi.style.width = Math.max(0, bot.hp) + '%';
          isi.classList.toggle('rendah', bot.hp <= 30);
          proyeksiBot(bot, 2.08 - bot.sneakBlend * 0.24, bot.healthBarEl, 0);
        }
      }
    }
    for (const bot of bots) {
      if (bot.bubbleTimer > 0) {
        proyeksiBot(bot, 2.3 - bot.sneakBlend * 0.24, bot.bubbleEl, 14);
      }
    }
  }

  // Player lain: interpolasi gerak + label nama/bubble menempel kepala.
  if (started) updatePlayerRemote(dt, t);
  if (started) proyeksiPlayerRemote();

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
        (!povActive && namaFixedDiLayar(2.3 - sneakBlend * 0.24, chatBubble, 14)) ? 'visible' : 'hidden';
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
  crosshairEl.classList.toggle('hidden', !(started && (povActive || senjataAktifId() || pointerTerkunci) && !scopeZoom));
  placeCooldown = Math.max(0, placeCooldown - dt);
  flintCooldown = Math.max(0, flintCooldown - dt);
  if (started) {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 14;
    const hits = raycaster.intersectObjects([...blocks.values()], true).filter(hitTerlihat);
    const hit = hits.find(h => h.distance <= (povActive ? 5.5 : camDist + 5));
    targetBlock = hit ? (hit.object.userData.blokInduk || hit.object) : null;
    targetHit = hit || null;
  } else {
    targetBlock = null;
    targetHit = null;
  }
  if (targetBlock) {
    // Sorotan mengikuti kotak bentuk blok (pagar tinggi, karpet tipis).
    const t = targetBlock.userData.tabrak;
    highlight.visible = true;
    highlight.position.copy(targetBlock.userData.posisiAwal);
    highlight.position.y += (t.y0 + t.y1) / 2;
    highlight.scale.set(t.hx * 2, t.y1 - t.y0, t.hz * 2);
  } else {
    highlight.visible = false;
  }
  // Hologram tile tujuan pasang (slot blok saja, posisi valid saja),
  // bentuk dan orientasinya sama dengan blok yang akan dipasang.
  const selHologram = started && !pausedPortrait ? hitungSelPasang() : null;
  if (selHologram) {
    segarkanHologram(itemAktifBlok(), orientasiPasang());
    hologram.position.set(selHologram.x, selHologram.y, selHologram.z);
    hologram.visible = true;
  } else {
    hologram.visible = false;
  }
  // Tahan punch dengan slot tangan ke blok: retak bertahap + partikel +
  // getaran halus, lalu hancur dengan ledakan partikel warna blok.
  // Klik kiri desktop menghancurkan apa pun slotnya (blok/flint/alat/
  // tangan) kecuali senjata; jalur sentuh tetap hanya tangan/alat.
  const pukulTerusDesktop = (klikKiriDesktopDitahan || pukulKeyboardDitahan)
    && !senjataAktifId();
  if (((punchHeld && bisaPukul()) || pukulTerusDesktop) && targetBlock) {
    if (breakTarget !== targetBlock) { breakTarget = targetBlock; breakProgress = 0; }
    breakProgress += dt * kecepatanPukul() / BLOCK_TYPES[targetBlock.userData.jenis].keras;
    particleTimer -= dt;
    if (particleTimer <= 0) {
      particleTimer = 0.09;
      spawnPartikel(targetBlock.position, targetBlock.userData.jenis, 4);
    }
    const goyang = 0.012;
    targetBlock.position.set(
      targetBlock.userData.posisiAwal.x + (Math.random() - 0.5) * goyang,
      targetBlock.userData.posisiAwal.y + (Math.random() - 0.5) * goyang,
      targetBlock.userData.posisiAwal.z + (Math.random() - 0.5) * goyang);
    if (breakProgress >= 1) hancurkanBlok(targetBlock);
  } else if (breakTarget) {
    breakTarget.position.copy(breakTarget.userData.posisiAwal);
    if (!punchHeld && !pukulTerusDesktop) { breakProgress = 0; breakTarget = null; }
  }
  if (breakTarget && breakProgress > 0 && blocks.has(breakTarget.userData.kunci)) {
    const tahap = Math.min(4, Math.floor(breakProgress * 5));
    crackOverlay.material.map = crackTextures[tahap];
    crackOverlay.material.needsUpdate = true;
    crackOverlay.position.copy(breakTarget.userData.posisiAwal);
    const tc = breakTarget.userData.tabrak;
    crackOverlay.position.y += (tc.y0 + tc.y1) / 2;
    crackOverlay.scale.set(tc.hx * 2, tc.y1 - tc.y0, tc.hz * 2);
    crackOverlay.visible = true;
  } else {
    crackOverlay.visible = false;
  }
  // Tap Pasang sesaat setelah lompat: pasang di bawah kaki begitu cukup tinggi.
  if (pasangBawahTimer > 0) {
    pasangBawahTimer -= dt;
    if (itemAktifBlok() && !grounded) pasangBlok();
  }
  // Tahan Pasang di slot blok: pasang berulang dengan jeda kecil.
  // Tahan di slot flint: percikan berulang dengan jeda cooldown-nya.
  if (punchHeld && itemAktifFlint()) pakaiFlintSteel();
  else if (punchHeld && itemAktifBlok()) pasangBlok();
  // Tahan klik kanan desktop: pasang/pakai berulang dengan cooldown
  // yang ada (termasuk pasang di bawah kaki saat lompat + lihat bawah
  // lewat pasangBawahTimer). Bila slot berganti senjata saat ditahan,
  // klik kanan berubah jadi bidik sampai dilepas.
  if (klikKananDesktopDitahan) {
    if (senjataAktifId()) {
      if (!bidikMouseDitahan) { bidikMouseDitahan = true; segarkanBidik(); }
    } else pakaiKananDesktopSekali();
  }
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
    pt.vel.y += (pt.naik ? 1.6 : -9) * dt; // percikan api naik, serpihan blok jatuh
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

  // Api kecil di obsidian: berkedip-kedip lalu padam sendiri.
  for (let i = apiKecil.length - 1; i >= 0; i--) {
    const a = apiKecil[i];
    a.life += dt;
    const sisa = 1 - a.life / a.maxLife;
    const kedip = 0.85 + Math.sin(t * 23 + i * 2.1) * 0.18 + Math.random() * 0.08;
    a.grup.scale.set(kedip, kedip * Math.min(1, sisa * 3), kedip);
    if (a.life >= a.maxLife) {
      scene.remove(a.grup);
      a.grup.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
      apiKecil.splice(i, 1);
    }
  }

  // Bayangan mengikuti player agar tetap tajam di map 48x48.
  sun.position.set(player.position.x + 8, 14, player.position.z + 6);
  sun.target.position.set(player.position.x, 0, player.position.z);
  sun.target.updateMatrixWorld();
  // Langit mengikuti player; awan melayang pelan; debu/bara berputar
  // halus mengelilingi player. Semua berbasis waktu (delta/clock),
  // bukan per-frame, jadi sama di 60/90/120 FPS.
  kubahLangit.position.set(player.position.x, 0, player.position.z);
  if (awan.visible) perbaruiAwan(t);
  if (debu.visible) {
    debu.position.set(player.position.x, Math.sin(t * 0.35) * 0.35, player.position.z);
    debu.rotation.y = t * 0.016;
  }
  if (t - cahayaBlokTerakhir > 0.4) {
    cahayaBlokTerakhir = t;
    segarkanCahayaBlok();
  }
  updateSenjata(dt);
  renderer.render(scene, camera);
}

// ---------- Menu utama + Pengaturan Grafik ----------
const btnMenu = document.getElementById('btn-menu');
const menuUtama = document.getElementById('hud');
const panelGrafik = document.getElementById('panel-grafik');
function tutupMenuUtama() {
  menuUtama.classList.add('hidden');
  btnMenu.setAttribute('aria-expanded', 'false');
}
btnMenu.addEventListener('click', () => {
  const buka = menuUtama.classList.toggle('hidden') === false;
  if (buka) lepasKunciMouse();
  btnMenu.setAttribute('aria-expanded', String(buka));
  if (buka) panelGrafik.classList.add('hidden');
});
for (const id of ['btn-fullscreen', 'btn-mod']) {
  document.getElementById(id).addEventListener('click', tutupMenuUtama);
}
document.getElementById('btn-grafik').addEventListener('click', () => {
  lepasKunciMouse();
  tutupMenuUtama();
  panelGrafik.classList.remove('hidden');
});
document.getElementById('btn-grafik-tutup').addEventListener('click', () => {
  panelGrafik.classList.add('hidden');
});

const PRESET_GRAFIK = {
  ringan: { pr: 0.85, bayangan: true, kualitas: 512, jarak: 90, fps: false },
  medium: { pr: 1.25, bayangan: true, kualitas: 1024, jarak: 125, fps: false },
  tinggi: { pr: Math.min(devicePixelRatio || 1, 2), bayangan: true, kualitas: 2048, jarak: 160, fps: false },
  fps: { pr: 0.75, bayangan: false, kualitas: 512, jarak: 80, fps: true },
};
let grafik = { preset: 'medium', ...PRESET_GRAFIK.medium };
try {
  const tersimpan = JSON.parse(localStorage.getItem('ks3d-grafik') || 'null');
  if (tersimpan && typeof tersimpan === 'object') grafik = { ...grafik, ...tersimpan };
} catch (e) { /* pakai bawaan medium */ }

const fpsCounter = document.getElementById('fps-counter');
const vignetteEl = document.getElementById('vignette');
// Cahaya titik untuk blok menyala terdekat dari player di dimensi
// yang sama. Jumlah aktif mengikuti tingkat efek (Tinggi 10,
// Medium 4, Ringan/FPS 0) agar tidak membebani HP.
function segarkanCahayaBlok() {
  const maksAktif = tingkatEfek >= 2 ? 10 : tingkatEfek === 1 ? 4 : 0;
  if (!maksAktif) {
    for (const c of cahayaBlokPool) { c.visible = false; c.intensity = 0; }
    return;
  }
  const kandidat = [];
  for (const mesh of blocks.values()) {
    const def = BLOCK_TYPES[mesh.userData.jenis];
    if (!def || !(def.cahaya > 0)) continue;
    const p = mesh.userData.posisiAwal;
    if ((p.x > 100) !== (dimensi === 'nether')) continue;
    const d2 = (p.x - player.position.x) ** 2 + (p.z - player.position.z) ** 2;
    if (d2 < 30 * 30) kandidat.push([d2, p, def]);
  }
  kandidat.sort((a, b) => a[0] - b[0]);
  cahayaBlokPool.forEach((c, i) => {
    const k = kandidat[i];
    if (i < maksAktif && k) {
      c.position.copy(k[1]);
      c.color.set(k[2].warna);
      c.intensity = 7 * k[2].cahaya;
      c.visible = true;
    } else {
      c.visible = false;
      c.intensity = 0;
    }
  });
}
// Nyalakan/matikan efek visual mengikuti preset. Ringan/FPS tetap
// ringan seperti sebelumnya; Medium seimbang (langit, awan, tanah
// bertekstur, 4 cahaya blok); Tinggi seperti pratinjau (semua efek).
function terapkanEfekGrafik() {
  tingkatEfek = grafik.preset === 'tinggi' ? 2
    : grafik.preset === 'medium' ? 1
    : grafik.preset === 'custom'
      ? (grafik.kualitas >= 2048 ? 2 : grafik.kualitas >= 1024 ? 1 : 0)
      : 0;
  awan.visible = tingkatEfek >= 1 && dimensi === 'kampung';
  debu.visible = tingkatEfek >= 2;
  grid.visible = tingkatEfek === 0;
  const gridNether = scene.getObjectByName('grid-nether');
  if (gridNether) gridNether.visible = tingkatEfek === 0;
  if (vignetteEl) vignetteEl.style.opacity = tingkatEfek >= 2 ? '1' : tingkatEfek === 1 ? '0.55' : '0';
  segarkanCahayaBlok();
}
function terapkanGrafik() {
  renderer.setPixelRatio(Math.max(0.5, Math.min(grafik.pr, 2)));
  resize(true); // pixelRatio baru harus diterapkan walau ukuran sama
  sun.castShadow = !!grafik.bayangan;
  const ukuran = [512, 1024, 2048].includes(grafik.kualitas) ? grafik.kualitas : 1024;
  if (sun.shadow.mapSize.x !== ukuran) {
    sun.shadow.mapSize.set(ukuran, ukuran);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  // Kabut Nether lebih rapat agar atmosferik; jarak pandang preset
  // tetap batas atasnya. Tidak ada kunci FPS di preset mana pun:
  // render mengikuti requestAnimationFrame layar (120 Hz = 120 FPS).
  scene.fog.far = dimensi === 'nether' ? Math.min(grafik.jarak, 78) : grafik.jarak;
  scene.fog.near = Math.round(scene.fog.far * 0.45);
  camera.far = Math.max(260, grafik.jarak + 40);
  terapkanEfekGrafik();
  camera.updateProjectionMatrix();
  fpsCounter.classList.toggle('hidden', !grafik.fps);
  document.querySelectorAll('.grafik-preset button').forEach(b => {
    b.classList.toggle('terpilih', b.dataset.preset === grafik.preset);
  });
  document.getElementById('grafik-custom').classList.toggle('hidden', grafik.preset !== 'custom');
  document.getElementById('grafik-res').value = grafik.pr;
  document.getElementById('grafik-res-nilai').textContent = Number(grafik.pr).toFixed(2) + 'x';
  document.getElementById('grafik-bayangan').checked = !!grafik.bayangan;
  document.getElementById('grafik-bayangan-kualitas').value = String(ukuran);
  document.getElementById('grafik-jarak').value = grafik.jarak;
  document.getElementById('grafik-jarak-nilai').textContent = grafik.jarak;
  document.getElementById('grafik-fps').checked = !!grafik.fps;
  try { localStorage.setItem('ks3d-grafik', JSON.stringify(grafik)); } catch (e) {}
}
document.querySelectorAll('.grafik-preset button').forEach(b => {
  b.addEventListener('click', () => {
    const nama = b.dataset.preset;
    if (nama === 'custom') grafik = { ...grafik, preset: 'custom' };
    else grafik = { preset: nama, ...PRESET_GRAFIK[nama] };
    terapkanGrafik();
  });
});
function ubahCustom(ubah) {
  grafik = { ...grafik, ...ubah, preset: 'custom' };
  terapkanGrafik();
}
document.getElementById('grafik-res').addEventListener('input', e => ubahCustom({ pr: parseFloat(e.target.value) }));
document.getElementById('grafik-bayangan').addEventListener('change', e => ubahCustom({ bayangan: e.target.checked }));
document.getElementById('grafik-bayangan-kualitas').addEventListener('change', e => ubahCustom({ kualitas: parseInt(e.target.value, 10) }));
document.getElementById('grafik-jarak').addEventListener('input', e => ubahCustom({ jarak: parseInt(e.target.value, 10) }));
document.getElementById('grafik-fps').addEventListener('change', e => {
  grafik = { ...grafik, fps: e.target.checked };
  terapkanGrafik();
});
terapkanGrafik();
// Penampil FPS: hitung frame sendiri, perbarui 2x per detik.
let fpsFrame = 0, fpsTerakhir = performance.now();
(function hitungFps() {
  requestAnimationFrame(hitungFps);
  fpsFrame++;
  const kini = performance.now();
  if (kini - fpsTerakhir >= 500) {
    if (grafik.fps) fpsCounter.textContent = Math.round(fpsFrame * 1000 / (kini - fpsTerakhir)) + ' FPS';
    fpsFrame = 0;
    fpsTerakhir = kini;
  }
})();

animate();
