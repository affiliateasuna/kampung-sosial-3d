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
scene.fog = new THREE.Fog(0xaee2ff, 30, 70);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

// Cahaya
scene.add(new THREE.HemisphereLight(0xffffff, 0x7ec850, 0.95));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
scene.add(sun);

// ---------- Peta 3x3 petak, tanah polos ----------
const TILE = 4;                 // 1 petak = 4 unit, peta total 12x12
const MAP = TILE * 3;
const BOUND = MAP / 2 - 0.45;   // batas gerak karakter
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(MAP, MAP),
  new THREE.MeshLambertMaterial({ color: 0x58b368 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Garis petak tipis biar petak 3x3 kebaca (tanah tetap polos satu warna)
const grid = new THREE.GridHelper(MAP, 3, 0xffffff, 0xffffff);
grid.material.transparent = true;
grid.material.opacity = 0.28;
grid.position.y = 0.01;
scene.add(grid);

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
const raycaster = new THREE.Raycaster();

function teksturBlok(jenis) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const acak = (warna, n, ukuran) => {
    g.fillStyle = warna;
    for (let i = 0; i < n; i++) g.fillRect(Math.random() * 64, Math.random() * 64, ukuran, ukuran);
  };
  if (jenis === 'tanah') {
    g.fillStyle = '#8a5a33'; g.fillRect(0, 0, 64, 64);
    acak('#6f4525', 90, 5); acak('#a06a3b', 70, 4);
    g.fillStyle = '#65a30d'; g.fillRect(0, 0, 64, 13);
    acak('#4d7c0f', 40, 4);
  } else if (jenis === 'batu') {
    g.fillStyle = '#8b939e'; g.fillRect(0, 0, 64, 64);
    acak('#6b7280', 80, 6); acak('#aeb6c2', 60, 5);
    g.strokeStyle = 'rgba(55,65,81,.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 22); g.lineTo(64, 18); g.moveTo(0, 45); g.lineTo(64, 50); g.stroke();
  } else {
    g.fillStyle = '#b45309'; g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 16) {
      g.fillStyle = x % 32 ? '#92400e' : '#c2660a'; g.fillRect(x, 0, 8, 64);
      g.fillStyle = 'rgba(69,26,3,.6)'; g.fillRect(x, 0, 2, 64);
    }
    acak('#7c2d12', 35, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const blockMaterials = {};
for (const jenis of Object.keys(BLOCK_TYPES)) {
  blockMaterials[jenis] = new THREE.MeshLambertMaterial({ map: teksturBlok(jenis) });
}
const blockGeo = new THREE.BoxGeometry(1, 1, 1);
const kunciBlok = (x, y, z) => `${x},${y},${z}`;
function tambahBlok(jenis, x, y, z, animasi = false) {
  const kunci = kunciBlok(x, y, z);
  if (blocks.has(kunci)) return null;
  const mesh = new THREE.Mesh(blockGeo, blockMaterials[jenis]);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { isBlock: true, jenis, kunci, posisiAwal: new THREE.Vector3(x, y, z) };
  scene.add(mesh);
  blocks.set(kunci, mesh);
  if (animasi) { mesh.scale.setScalar(0.55); placingAnims.push({ mesh, t: 0 }); }
  return mesh;
}
// Blok tes awal di peta
tambahBlok('tanah', -2.5, 0.5, -2.5);
tambahBlok('batu', 0.5, 0.5, -3.5);
tambahBlok('kayu', 2.5, 0.5, -2.5);
tambahBlok('kayu', 2.5, 1.5, -2.5);
tambahBlok('tanah', -3.5, 0.5, 1.5);
tambahBlok('batu', 3.5, 0.5, 1.5);
tambahBlok('kayu', -0.5, 0.5, 3.5);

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
  blocks.delete(mesh.userData.kunci);
  scene.remove(mesh);
  if (targetBlock === mesh) { targetBlock = null; targetHit = null; }
  breakTarget = null;
  breakProgress = 0;
  crackOverlay.visible = false;
  highlight.visible = false;
}

// ---------- Player ----------
const player = new THREE.Group();
scene.add(player);
let model = null;        // grup model GLB
let limbs = null;        // pivot lengan/kaki untuk animasi jalan
let walkPhase = 0;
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
const FILES = {
  cowok: 'assets/characters/male_default_blocky.glb',
  cewek: 'assets/characters/female_default_blocky.glb?v=202612182331'
};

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
      armL: makePivot(model, ['sleeve_left', 'arm_left']),
      armR: makePivot(model, ['sleeve_right', 'arm_right']),
      legL: makePivot(model, ['shorts_left', 'calf_left', 'pants_left', 'shoe_left']),
      legR: makePivot(model, ['shorts_right', 'calf_right', 'pants_right', 'shoe_right'])
    };
    torso = model.getObjectByName('torso_shirt') || null;
    // Tandai mesh lengan: saat POV badan disembunyikan, lengan tetap
    // terlihat agar animasi punch kelihatan dari mata karakter.
    [limbs.armL, limbs.armR].forEach(pivot => {
      if (pivot) pivot.traverse(o => { if (o.isMesh) o.userData.lenganPov = true; });
    });
    // Mata dibungkus pivot di tengah mata supaya berkedip = skala Y mengecil di tempat
    eyePivots = ['eye_left', 'eye_right', 'eye_glint_left', 'eye_glint_right']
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
  if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') sneakHeld = true;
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
const JUMP_VEL = 6.2;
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
  if (targetBlock && targetHit && targetHit.face) {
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
  if (Math.abs(x) > 5.5 || Math.abs(z) > 5.5 || y < 0.5 || y > 4.5) return;
  if (blocks.has(kunciBlok(x, y, z))) return;
  // Jangan pasang menembus badan player sendiri
  if (Math.abs(x - player.position.x) < 0.75 && Math.abs(z - player.position.z) < 0.75
      && y < player.position.y + 1.9 && y + 0.5 > player.position.y) return;
  if (tambahBlok(jenis, x, y, z, true)) placeCooldown = 0.24;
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
  slotTerpilih = THREE.MathUtils.clamp(i, 0, 3);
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

function updateModMenu() {
  const total = bots.length + botPending;
  modCount.textContent = `Bot: ${total}/${BOT_MAX}`;
  const penuh = total >= BOT_MAX;
  btnSpawnCowok.disabled = penuh;
  btnSpawnCewek.disabled = penuh;
  btnDeleteBot.disabled = bots.length === 0;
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

// Pilih titik tujuan acak di dalam peta 3x3, cukup jauh agar geraknya terasa,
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
  const spawnX = THREE.MathUtils.clamp(
    player.position.x + Math.sin(sudutGeser) * jarakGeser, -BOUND, BOUND);
  const spawnZ = THREE.MathUtils.clamp(
    player.position.z + Math.cos(sudutGeser) * jarakGeser, -BOUND, BOUND);
  const spawnFacing = facing;
  try {
    const gltf = await loader.loadAsync(FILES[kind]);
    const botModel = gltf.scene;
    botModel.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const bot = {
      group: new THREE.Group(),
      model: botModel,
      torso: botModel.getObjectByName('torso_shirt') || null,
      armL: makePivot(botModel, ['sleeve_left', 'arm_left']),
      armR: makePivot(botModel, ['sleeve_right', 'arm_right']),
      legL: makePivot(botModel, ['shorts_left', 'calf_left', 'pants_left', 'shoe_left']),
      legR: makePivot(botModel, ['shorts_right', 'calf_right', 'pants_right', 'shoe_right']),
      eyePivots: ['eye_left', 'eye_right', 'eye_glint_left', 'eye_glint_right']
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
      punchTimer: 2.5 + Math.random() * 5
    };
    bot.group.position.set(spawnX, 0, spawnZ);
    bot.group.rotation.y = spawnFacing;
    bot.group.add(botModel);
    scene.add(bot.group);
    bots.push(bot);
  } catch (e) {
    console.error('Gagal spawn bot', e);
    showToast('Gagal spawn bot, coba lagi ya.');
  } finally {
    botPending--;
    updateModMenu();
  }
}
btnSpawnCowok.addEventListener('click', () => spawnBot('cowok'));
btnSpawnCewek.addEventListener('click', () => spawnBot('cewek'));
btnDeleteBot.addEventListener('click', () => {
  if (!bots.length) return;
  for (const bot of bots) {
    scene.remove(bot.group);
    bot.group.traverse(o => {
      if (!o.isMesh) return;
      o.geometry?.dispose();
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      materials.forEach(m => m?.dispose());
    });
  }
  bots.length = 0;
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
    player.position.x = THREE.MathUtils.clamp(player.position.x + vx * speed * dt, -BOUND, BOUND);
    player.position.z = THREE.MathUtils.clamp(player.position.z + vz * speed * dt, -BOUND, BOUND);
    const target = Math.atan2(vx, vz);
    let diff = target - facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    facing += diff * Math.min(1, dt * 12);
    // Langkah lari lebih cepat daripada langkah jalan.
    walkPhase += dt * THREE.MathUtils.lerp(9, 15, runBlend);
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

  // Gravitasi: lompat naik, lalu tertarik turun sampai menempel tanah lagi
  if (!grounded) {
    velY += GRAVITY * dt;
    player.position.y += velY * dt;
    if (player.position.y <= 0) {
      player.position.y = 0;
      velY = 0;
      grounded = true; // mendarat
    }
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

  // NPC spawn bergerak bebas di peta 3x3: idle sebentar (napas/kedip),
  // jalan ke titik acak, kadang lari, berhenti, lalu ganti arah lagi.
  // Tiap bot pola waktunya beda agar tidak bergerak kompak. Tanpa tabrakan,
  // jadi tidak mengganggu gerak player, dan selalu di dalam batas peta.
  for (const bot of bots) {
    let botMoving = false;
    if (bot.state === 'idle') {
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
        if (bot.stateTimer <= 0) pilihTargetBot(bot);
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
        bot.group.position.x = THREE.MathUtils.clamp(
          bot.group.position.x + Math.sin(bot.facing) * kecepatan * dt, -BOUND, BOUND);
        bot.group.position.z = THREE.MathUtils.clamp(
          bot.group.position.z + Math.cos(bot.facing) * kecepatan * dt, -BOUND, BOUND);
        bot.walkPhase += dt * THREE.MathUtils.lerp(8.5, 14.5, bot.runBlend);
      }
    }
    bot.group.rotation.y = bot.facing;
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
    if (bot.legL) bot.legL.rotation.x = -ayun * 0.85;
    if (bot.legR) bot.legR.rotation.x = ayun * 0.85;
    // Animasi punch NPC sama seperti player gaya Minecraft: hanya lengan
    // kanan berayun ke depan-bawah, badan diam, tanpa damage.
    let botPunchEnv = 0;
    if (bot.punchPhase >= 0) {
      bot.punchPhase += dt / PUNCH_DURASI;
      if (bot.punchPhase >= 1) bot.punchPhase = -1;
      else botPunchEnv = Math.pow(Math.sin(Math.min(bot.punchPhase * 1.12, 1) * Math.PI), 0.65);
    }
    if (botPunchEnv > 0 && bot.armR) {
      bot.armR.rotation.x = THREE.MathUtils.lerp(bot.armR.rotation.x, -1.3, botPunchEnv);
      bot.armR.rotation.z = -0.1 * botPunchEnv;
    }
    bot.model.rotation.y = 0;
    bot.model.position.z = 0;
    bot.model.position.y = bot.moveBlend > 0.02
      ? Math.abs(Math.sin(bot.walkPhase)) * THREE.MathUtils.lerp(0.05, 0.095, bot.runBlend) * bot.moveBlend
      : (botBreath * 0.5 + 0.5) * 0.012;
    bot.model.rotation.x = bot.runBlend * bot.moveBlend * 0.17;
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
  const target = player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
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
      if (o.isMesh) o.visible = badanTerlihat || !!o.userData.lenganPov;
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
  const eyePos = player.position.clone().add(new THREE.Vector3(fx * 0.12, 1.58 + bobPov, fz * 0.12));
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
    namaKepala.style.visibility = namaFixedDiLayar(1.94, namaKepala, 0) ? 'visible' : 'hidden';
  } else {
    namaKepala.style.visibility = 'hidden';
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
        (!povActive && namaFixedDiLayar(2.3, chatBubble, 14)) ? 'visible' : 'hidden';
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

  renderer.render(scene, camera);
}
animate();
