# Update Log — Kampung Sosial 3D

> **Aturan tetap:** setiap update atau revisi game ini WAJIB dicatat di file ini,
> lengkap dengan tanggal dan jam (WIB) serta fitur yang diubah. Entri terbaru di paling atas.

## 22 Desember 2026, 14.42 WIB — Desktop ala Minecraft: cursor terkunci jadi crosshair, tombol sentuh hilang, klik kiri punch/break, klik kanan pasang/pakai
- Permintaan Haru 14.19 WIB: "saat aku main di windows cursor di game
  kampung 3d gak hilang dan menyatu di dalam game, buat kaya
  minecraft" + 14.26 WIB: "terus kok masih ada button punch, jongkok,
  lompat? harus nya kan gada di rubah jadi shortcut di keyboard?? aku
  mau punch / break itu klik kiri place block atau interact block
  klik kanan".
- Fitur ditambah:
  - Pointer Lock ala Minecraft di desktop: klik area game mengunci
    mouse, cursor Windows hilang, crosshair tampil di tengah layar
    (termasuk orang ketiga), gerakan mouse langsung memutar kamera
    tanpa drag/tahan klik. Sensitivitas/arah sama dengan seret kamera
    lama (0,005 rad/px, pitch clamp -1,45..1,45, yaw bebas 360°).
    Klik yang mengunci tidak ikut punch/tembak/pasang blok. ESC
    melepas kunci dan cursor kembali; petunjuk "Klik game untuk
    mengunci mouse • ESC untuk melepas" tampil saat sudah main di
    desktop, belum terkunci, dan tidak ada panel/chat terbuka, lalu
    hilang saat terkunci. Penolakan requestPointerLock (termasuk
    cooldown Chrome sesudah ESC) ditangani diam-diam: petunjuk tetap
    tampil, klik lagi untuk mencoba, seret kamera fallback tetap
    jalan selama belum terkunci.
  - Membuka tas (E/tombol), chat (T/tombol), menu, MOD menu,
    Pengaturan Grafik, atau Pengaturan Hotkey melepas kunci mouse
    agar cursor bisa klik UI. Menutup panel tidak memaksa kunci dari
    keyboard; klik game lagi untuk mengunci. Klik tombol UI/hotbar
    tidak mengunci mouse dan tidak menembus jadi aksi game.
  - T membuka chat ala Minecraft (bila T tidak dipakai hotkey lain).
- Fitur dirubah:
  - Mode input desktop vs sentuh ditentukan pointer utama
    (pointer: fine + hover: hover) dan input nyata terakhir, bukan
    lebar layar dan bukan 'ontouchstart' (penyebab tombol sentuh
    muncul di Windows touchscreen). Di desktop tombol punch, jongkok,
    lompat, joystick, tombol tembak, dan tombol scope tidak tampil
    sama sekali; yang tampil hanya HUD desktop (hotbar, menu, chat,
    tas, health/amunisi, FPS, crosshair, petunjuk kunci mouse).
    Sentuhan nyata di laptop touchscreen memunculkan kontrol sentuh
    lagi, gerakan mouse/keyboard menyembunyikannya lagi. Semua jalur
    yang menampilkan ulang tombol (mulai game, mode punch, HUD
    senjata) menghormati mode desktop, ditambah pengaman CSS
    body.mode-desktop. Di HP/touch semua tombol tetap tampil dan
    berfungsi seperti sebelumnya.
  - Klik desktop dipisah ala Minecraft: klik kiri = punch/break
    (tap sekali satu ayunan + kemajuan retak, tahan menghancurkan
    terus sampai blok hancur/lepas klik), termasuk saat slot blok
    terpilih — klik kiri tidak lagi memasang blok di desktop. Klik
    kanan = pasang blok di hologram/sisi yang dibidik (tahan pasang
    berulang dengan cooldown yang ada, termasuk pasang di bawah kaki
    saat lompat + kamera ke bawah) atau pakai item (flint and steel
    sekarang klik kanan, bukan klik kiri). Pengecualian senjata:
    klik kiri tembak, klik kanan tahan bidik/scope, R reload, Q
    bidik alternatif. F tetap alternatif klik kiri di desktop
    (punch/break/tembak). WASD gerak, Space lompat + double jump
    sayap, Shift lari, C/Ctrl jongkok (mapping lama yang disetujui
    Haru, tidak ditukar), E tas, 1-9 slot. Menu konteks klik kanan
    tetap tidak muncul. Jalur tombol sentuh HP tidak diubah: tombol
    punch/tap layar di HP tetap seperti sebelumnya, termasuk pasang
    blok dari slot blok.
  - Info Desktop diperbarui: klik kunci mouse, gerak mouse putar
    kamera, ESC lepas cursor, klik kiri punch/break, klik kanan
    pasang/pakai, T chat; petunjuk "seret mouse" dan F pasang blok
    dihapus. Toast senjata dan mode punch menyesuaikan mode desktop.
  - Sumber aksi tahan dipisah (klik mouse / F / tombol sentuh / tap,
    klik kanan vs Q) agar melepas satu jalur tidak menghentikan
    jalur lain yang masih ditahan; lepas klik/ESC/panel/blur
    menghentikan aksi bersih.
- Fitur dihapus: tombol sentuh di desktop (punch, jongkok, lompat,
  joystick, tembak, scope) dan petunjuk seret mouse di Info Desktop.
  Tidak ada fitur gameplay yang dihapus; di HP semuanya tetap ada.
- Kendala/error: tidak ada error sintaks (node --check lolos).
  Tes lokal Chrome headless (CDN disajikan lokal + stub Firebase
  khusus harness tes, repo tidak berubah): 30/31 cek desktop lolos
  (mode desktop dari pointer fine, semua tombol sentuh sembunyi,
  HUD tampil, klik mengunci pointerLockElement=game, crosshair
  tampil, petunjuk hilang/tampil lagi, gerak mouse memutar kamera,
  E membuka tas + melepas kunci, tombol tembak/scope tetap sembunyi
  saat pistol terpilih, klik pengunci tidak menembak, klik kiri
  menembak amunisi 12->11, WASD/Shift/Space/Ctrl jalan, T membuka
  chat + melepas kunci) dan 12/12 cek blok/mode (klik kanan slot
  tanah memasang blok terbukti screenshot, sentuhan nyata
  memunculkan tombol lagi, gerakan mouse menyembunyikan lagi, HP
  emulasi mode sentuh dengan joystick/lompat/jongkok/punch tampil
  dan tanpa petunjuk kunci mouse). R reload terpicu (status
  "reload…") tetapi selesai reload belum teramati karena FPS
  headless cuma ~3 (waktu game berjalan ~0,15x). ESC asli tidak bisa
  disimulasikan CDP headless, diganti exitPointerLock() untuk
  melanjutkan tes; ESC melepas pointer lock adalah perilaku browser.
- Batas jujur yang belum terverifikasi: rasa pointer lock, sensitivitas,
  dan klik kiri menghancurkan blok sampai hancur di Windows Haru
  belum terverifikasi (di headless bidikan blok + FPS ~3 membuat
  hancur-sampai-selesai tidak teramati visual; jalur retak yang
  dipakai sama dengan punch lama, dan klik kiri slot blok terbukti
  tidak memasang). Blok interaktif khusus belum ada di game: pintu
  masih blok biasa yang bisa dipasang/dihancurkan, belum bisa
  dibuka-tutup, jadi klik kanan tangan kosong/alat tidak melakukan
  apa-apa. Cache-bust ?v=202612221429.

## 22 Desember 2026, 14.26 WIB — Senjata tembak: pistol, SMG, rifle, shotgun, sniper + fire button, health, damage, recoil
- Permintaan Haru 14.12 WIB: "tambahkan senjata pistol, SMG, Refill,
  shotgun, sniper tambahkan fire button, health, damage (seusai
  Senjata)" + "jangan lupa soal recoill". "Refill" ditafsirkan rifle.
- Fitur ditambah:
  - 5 senjata di katalog tab Alat (katalog 500 -> 505 item: 469 blok
    + 36 alat; senjata ditambah di akhir katalog agar indeks item
    multiplayer lama tidak bergeser). Ambil dari tas tab Alat, taruh
    di hotbar, pilih slotnya. Model 3D low-poly prosedural di tangan
    kanan (pistol, SMG bersuppressor, rifle, shotgun kayu, sniper
    berscope + bipod), ikon katalog/hotbar digambar prosedural,
    terlihat pemain lain lewat indeks item presence yang sudah ada.
  - Fire button: tombol lingkaran merah transparan besar di kanan,
    di atas tombol jongkok/punch dan di kiri-atas tombol lompat,
    tidak menutupi hotbar; hanya tampil saat senjata dipilih.
    Ikon garis crosshair custom, tanpa emoji. Tombol aksi/punch juga
    berubah jadi ikon senjata dan ikut menembak. Sniper dapat tombol
    Scope bulat di tepi kanan tengah layar.
  - Statistik (health semua karakter 100, headshot x1,8, damage
    menurun sampai 35% di jarak maksimum, cadangan peluru tak
    terbatas, magasin + reload tetap ada):
    Pistol 18 dmg, semi 5/dtk, magasin 12, reload 1,1 dtk, jarak 70.
    SMG 9 dmg, otomatis 12/dtk, magasin 32, reload 1,6 dtk, jarak 50.
    Rifle 16 dmg, otomatis 8/dtk, magasin 30, reload 1,8 dtk, jarak 95.
    Shotgun 9x8 pellet, semi 1,1/dtk, magasin 6, reload 2,3 dtk, jarak 34.
    Sniper 90 dmg, semi 0,55/dtk, magasin 5, reload 2,6 dtk, jarak 170,
    scope zoom FOV 22 + overlay lingkaran scope masuk POV penuh.
  - Recoil per senjata: kamera terdorong naik (pistol 0,014 rad,
    SMG 0,009, rifle 0,017, shotgun 0,055, sniper 0,10 per tembakan)
    plus goyang menyamping acak kecil, 35% dorongan jadi kenaikan
    bidikan permanen yang harus ditarik turun pemain, sisanya pulih
    bertahap; senjata di tangan menyentak mundur-naik lalu kembali;
    tembakan otomatis berkelanjutan makin menyebar (bloom), bidik
    (klik kanan/Q/Scope) mengurangi sebaran dan recoil, lari/terbang
    menambah sebaran, jongkok mengurangi.
  - Arah tembakan mengikuti POV asli kamera/crosshair termasuk saat
    terbang Sayap Arutala Putih. Muzzle flash, tracer singkat, suara
    tembakan sintesis berbeda tiap senjata, partikel kena blok/badan,
    hitmarker (putih/kuning headshot/merah kill), angka damage
    melayang. Menembak blok tidak menghancurkan blok.
  - Health: bar HP + angka di atas hotbar, pil amunisi (tap = reload),
    overlay merah + indikator arah kena, regen 14 HP/dtk setelah
    6 dtk tidak kena, mati -> overlay "Kamu mati" -> respawn di spawn
    Kampung health penuh + perlindungan 3 dtk (mati di Nether kembali
    ke Kampung). NPC punya HP 100, bar HP di atas kepala saat terluka,
    kabur saat ditembak, mati jatuh lalu hilang; Muse NPC respawn.
  - Multiplayer: senjata di tangan, pose membidik dua tangan (pistol
    satu tangan), bit menembak + HP di presence (format nama v2
    Nama#IISSHH, klien lama tetap terbaca), visual tembakan pemain
    lain (tracer/flash/suara melemah jarak), damage antar pemain
    lewat jalur chat terenkode @dmg (digabung maks tiap 0,15 dtk per
    target) dan kill feed @mati di riwayat Kampung. Semua muat di
    field rules Firestore yang sudah terpasang, rules tidak diubah.
  - Desktop: klik kiri tahan tembak, klik kanan tahan bidik, R reload,
    Q bidik, F tembak; R/Q masuk pengaturan hotkey dan bisa diganti.
    Info Desktop/Mobile diperbarui, toast petunjuk sekali saat mulai.
- Fitur dirubah: crosshair sekarang tampil juga di orang ketiga saat
  senjata dipilih (sebelumnya hanya POV); tombol punch/F/klik layar
  mode crosshair menembak bila senjata dipilih; jalan melambat 0,55x
  saat membidik di darat; teks katalog 500 -> 505 item.
- Fitur dihapus: tidak ada. Login, gender terkunci, inventory, portal
  Nether, Sayap Arutala Putih + terbang, multiplayer, preset grafik,
  panel, dan layout kontrol lama tidak diubah selain tombol baru di
  atas. Engine pendamping Muse dan paket 70 update lama tetap mati.
- Kendala/error: tes headless pertama menemukan error TDZ
  ("Cannot access 'started' before initialization") karena pilihSlot(0)
  awal memanggil segarkan HUD senjata sebelum `started` dideklarasikan;
  diperbaiki dengan membaca status mulai dari visibilitas HUD health.
  Scope awalnya menzoom punggung sendiri di orang ketiga; diperbaiki
  scope masuk POV penuh dan crosshair biasa disembunyikan saat scope.
  Chrome sistem VM terblokir policy WebGL, tes memakai
  chrome-headless-shell + SwiftShader (2-12 FPS, waktu game ikut
  melambat karena cap dt), jadi laju tembak terukur lebih lambat dari
  HP asli; angka statistik di atas dari kode, bukan FPS headless.
- Verifikasi lokal (salinan tes, Firebase di-stub, bukan game live):
  katalog 505, fire button + HUD ammo/HP tampil, pistol 18 dmg,
  SMG otomatis 19 peluru keluar dan NPC 100 -> 46 HP, rifle 16 dmg,
  shotgun 72 dmg jarak dekat, sniper kill NPC, recoil pitch permanen
  terukur sesuai rumus, reload mengisi magasin penuh, scope overlay +
  POV, player 100 -> 65 -> mati -> overlay -> respawn (0,0,0) HP 100,
  bounding box model senjata menghadap depan, screenshot profil
  rifle + scope POV, nol error konsol/pageerror.
- Batas belum terverifikasi: rasa recoil dan posisi fire button/Scope
  di HP Haru, FPS saat tembak-menembak di HP, damage multiplayer dua
  perangkat asli (tracer pemain lain arahnya mendatar mengikuti hadap
  karena pitch tidak tersinkron; damage bersifat client-authoritative
  untuk main santai antar teman, bukan anti-cheat), kuota Firestore
  saat SMG menembak terus, dan klien versi lama akan menampilkan
  pesan @dmg/@mati sebagai chat biasa. Cadangan peluru tak terbatas
  dipilih agar tahap ini tidak menyulitkan; magasin/reload tetap ada.

## 22 Desember 2026, 13.15 WIB — Perbaikan tempelan Sayap Arutala Putih (screenshot Haru)
- Masalah: dari screenshot HP Haru, pangkal sayap terlihat melayang
  terpisah dari punggung saat terbang. Penyebabnya sayap menempel di
  akar model, sedangkan torso ada di grupAtas yang berputar melawan
  condong terbang (-0,24 rad) dan bergerak saat jongkok, jadi
  punggung bergeser menjauhi pangkal sayap. Banking juga diterapkan
  dua kali ke grup sayap sehingga miringnya berlipat saat berbelok.
- Fitur dirubah: sayap sekarang menempel di grupAtas yang sama
  dengan torso (karakter lokal dan pemain lain di multiplayer),
  origin diturunkan ke antara tulang belikat setinggi bahu
  (y 1,42 -> 1,30) dan digeser masuk ke permukaan punggung
  (z -0,14 -> -0,10, skala 0,94 -> 0,90), banking ganda di grup
  sayap dihapus. Model ditambah alas pangkal punggung: cangkang
  melengkung membungkus punggung, tepinya masuk ke sisi torso,
  permata diturunkan ke tengah punggung. Berkas 293 KB / 9 node.
  Animasi natural (perisai, double jump, kepakan, meluncur,
  banking, badan condong, kamera POV asli) dan layout kontrol
  tidak diubah. Tidak ada fitur ditambah/dihapus.
- Performa: bayangan sayap hanya dari 6 segmen bulu; alas pangkal
  dan permata tidak lagi digambar ulang ke peta bayangan. Sayap
  sendiri hanya ±4,7 ribu segitiga, jadi 31 FPS di screenshot Haru
  lebih mungkin dari preset grafik/resolusi/bayangan scene secara
  umum, bukan sayapnya; perbaikan FPS tidak diklaim tanpa bukti
  di HP Haru.
- Verifikasi: render tes 4 panel (perisai belakang/samping,
  terbang condong+banking belakang/samping) karakter cowok dan
  cewek dengan hierarki grup yang sama seperti game: pangkal rapat
  di punggung tanpa celah di semua pose, ujung perisai dekat mata
  kaki, kepala tidak tertutup. Di karakter cewek permata tertutup
  rambut belakang panjang. Tampilan akhir dan FPS di HP Haru
  belum terverifikasi; uji link ?v=202612221315, pakai sayap,
  lompat dua kali, lihat dari belakang dan samping saat terbang.

## 22 Desember 2026, 12.58 WIB — Sayap Arutala Putih + terbang double jump (design disetujui Haru)
- Fitur ditambah: item Sayap Arutala Putih bisa dipakai/dilepas
  dari menu ☰ (tersimpan di perangkat). Di darat sayap putih besar
  berbulu terlipat memanjang menutupi punggung seperti perisai,
  mengikuti napas dan langkah. Lompat dua kali (tap lompat lagi di
  udara) membuka sayap dan mulai terbang; tap lompat sekali di
  udara = kepakan pendorong, tahan lompat naik lebih kuat, tahan
  jongkok turun, mendarat pelan di tanah/blok berhenti terbang dan
  sayap kembali jadi perisai. Model dibuat dari design Sculta
  natural yang disetujui Haru, disederhanakan jadi satu berkas
  ringan 287 KB / 8 bagian / ±4,7 ribu segitiga dengan morph
  perisai-terbuka (generator di tools/buat-sayap-arutala-game.py),
  dimuat malas hanya saat ada yang memakai sayap.
- Animasi natural: sayap membuka bertahap dari perisai, mengepak
  bergelombang pangkal ke ujung saat naik, terbentang bergoyang
  halus saat meluncur, menutup sebagian saat menukik/turun,
  banking saat berbelok. Badan ikut terbang, tidak tegak patung:
  condong ke depan mengikuti kecepatan (makin cepat makin
  condong, naik lebih tegak, menukik lebih miring), kepala
  menengadah, kaki menjuntai rileks ke belakang, lengan menyebar
  rileks dengan gerakan tertinggal, goyangan mengikuti kepakan.
  Semua transisi delta-time, mulus di 60/90/120 FPS tanpa kunci FPS.
- Kamera mengikuti POV asli: arah terbang dan naik-turun mengikuti
  pitch kamera (lihat atas naik, lihat bawah menukik seperti
  elytra), POV orang pertama dari mata karakter yang condong
  terbang dengan crosshair bebas, kamera orang ketiga ikut miring
  banking sebagian dan FOV melebar halus saat terbang cepat.
  Zoom dekat tetap beralih ke POV seperti sebelumnya.
- Multiplayer: bit sayap + terbang dikirim lewat presence yang
  ada, pemain lain terlihat memakai sayap perisai/terbuka, mengepak,
  badan condong dan banking saat terbang. Katalog tetap 500 item.
- Fitur dirubah: tombol jongkok saat terbang berfungsi turun
  (badan tidak jongkok di udara); info Desktop/Mobile ditambah
  petunjuk sayap. Layout kontrol tidak diubah, double jump memakai
  tombol lompat yang ada. Tidak ada fitur yang dihapus; login,
  gender terkunci, inventory, portal Nether, hotkey, panel, dan
  preset grafik tidak diubah. Fitur asisten/pendamping Muse dan
  paket 70 update lama tetap mati.
- Verifikasi: sintaks valid, katalog 500 item/469 blok, game lokal
  dijalankan Chrome headless (SwiftShader, Firebase/CDN diganti
  stub lokal khusus tes): sayap perisai tampil di punggung, double
  jump memicu terbang, sayap terbuka, badan condong dan banking,
  POV bersih, tanpa error konsol. Rasa terbang, FPS, dan tampilan
  akhir di HP Haru belum terverifikasi; uji dengan muat ulang,
  menu ☰ pakai sayap, lalu lompat dua kali.

## 21 Desember 2026, 23.21 WIB — Grafik aesthetic preset Tinggi (sesuai pratinjau yang disetujui Haru)
- Haru menyetujui gambar pratinjau render asli grafik baru
  ("boleh deh") dan grafik itu sekarang diterapkan ke game,
  visual saja tanpa mengubah gameplay. Preset Tinggi seperti
  pratinjau: kubah langit gradasi biru dengan glow dan cakram
  matahari hangat, awan prosedural bergerak pelan, tone mapping
  ACES sinematik, matahari hangat + hemisphere langit-tanah +
  cahaya pengisi sejuk, bayangan lembut 2048 dengan kontak halus,
  tanah rumput bertekstur prosedural (bukan polos bergaris petak),
  tekstur blok 128px lebih kaya untuk katalog 500 item, material
  standar dimensional (kaca/es berkilau kena matahari, logam
  sedikit memantul), glowstone dan blok menyala emissive lebih
  kuat plus cahaya titik sungguhan untuk blok menyala terdekat
  (maks 10), partikel debu beterbangan halus, vignette tipis.
- Nether ikut pencahayaan baru: kubah merah gelap, kabut merah
  lebih rapat dan atmosferik, lava dan batu pijar emissive lebih
  kuat, bara oranye beterbangan di preset Tinggi, tanpa
  matahari/awan.
- Preset tetap Ringan-Medium-Tinggi-Custom-FPS. Ringan/FPS tetap
  ringan seperti sebelumnya (tanpa awan/debu/cahaya blok, garis
  petak tampil lagi); Medium seimbang (langit, awan, tanah
  bertekstur, 4 cahaya blok, vignette setengah); Tinggi semua
  efek seperti pratinjau; Custom mengikuti kualitas bayangan
  pilihannya. Efek berat hanya di Tinggi.
- FPS tidak dikunci: sebelumnya memang tidak ada batas 90 FPS di
  kode, render sudah mengikuti requestAnimationFrame layar dan
  semua gerak/animasi berbasis delta time. Layar 120 Hz bisa
  menampilkan sampai 120 FPS, monitor desktop mengikuti refresh
  rate-nya; kecepatan gerak sama di 60/90/120 FPS.
- Garis petak tanah dihapus dari tampilan Medium/Tinggi/Custom
  berkualitas (tetap ada di Ringan/FPS). Tidak ada fitur gameplay
  yang dihapus; multiplayer, inventory, bentuk blok, item di
  tangan, portal, login, gender, hotkey, panel, dan layout tidak
  diubah. Fitur asisten/pendamping Muse tetap mati.
- Verifikasi: sintaks valid, katalog tetap 500 item/469 blok,
  render scene game sungguhan difoto lokal dengan Chrome headless
  (preset Tinggi) tanpa error halaman dan hasilnya mirip
  pratinjau (langit gradasi, rumput bertekstur, cahaya hangat,
  bayangan lembut). FPS dan rasa aesthetic akhir di HP Haru belum
  terverifikasi; uji dengan muat ulang lalu pilih preset Tinggi.

## 21 Desember 2026, 22.31 WIB — Muse jadi pendamping kecil melayang + gerak natural + perintah build cepat
- Arah baru Haru: Muse bukan player biasa, melainkan asisten
  in-game seperti pet/pendamping kecil yang melayang di samping
  player. Client sekarang merender player bernama Muse berskala
  0,55 dengan animasi melayang lembut (ayun lengan/kaki diperkecil,
  bobbing, label nama/bubble setinggi pendamping); player lain
  tetap seukuran penuh dan normal.
- Engine pendamping (di luar repo ini) diperbaiki dari video Haru
  (Muse berlari menyamping/mundur, berputar mengelilingi, menempel
  sampai menutup kamera): arah gerak dan hadap berputar bertahap
  terbatas, kecepatan menyesuaikan jarak dan melambat saat tiba
  tanpa overshoot, bit gerak/lari dari kecepatan sebenarnya.
  Muse melayang di samping-belakang Haru ~1,7 blok setinggi
  bahu-kepala, terbang mengikuti termasuk ke tempat tinggi,
  teleport ke samping Haru bila tertinggal jauh/beda dimensi,
  naik melewati rintangan daripada menembus dinding.
- Respon perintah chat game dipercepat: perintah dikenali engine
  dan mulai dikerjakan dalam hitungan detik dengan pengakuan
  seketika di chat game — sini/ikut aku, diam, lompat, pukul,
  jalan-jalan, build rumah (rumah kecil 5x5: lantai, dinding,
  jendela kaca, pintu, atap, karpet, lampu; dicari tanah kosong
  dekat Haru, dibangun blok demi blok dari posisi melayang),
  pasang blok tertentu, hancurkan blok, ganti item, pergi ke
  portal/titik. Balasan percakapan Muse asli tetap lewat hook dan
  tidak menghalangi eksekusi perintah.
- Batas jujur: penilaian visual akhir (ukuran pendamping, rasa
  melayang, kecepatan respon) tetap dari HP/video Haru.

## 21 Desember 2026, 22.21 WIB — Sistem bermain Muse (di luar repo game)
- Haru meminta Muse bisa ikut bermain sungguhan dan sadar
  sekelilingnya: gerak, build, break, punch, baca chat. Dibangun
  engine di VM (di luar repo ini) yang bermain lewat jalur data
  multiplayer yang sama seperti player lain, bukan menekan tombol
  di tab browser. Tidak ada perubahan kode game pada tahap ini.
- Muse tampil sebagai player penuh bernama Muse (gender cewek),
  bergerak halus terinterpolasi, mengikuti/mendekati Haru, sadar
  posisi/dimensi/item player lain dan blok di sekelilingnya
  (jenis, bentuk, orientasi, portal), navigasi menghindari
  tabrakan blok dan lompat naik satu blok.
- Build/break/punch sungguhan lewat blok bersama; chat game dibaca
  berkelanjutan dan dibalas Muse asli lewat hook, termasuk
  perintah sederhana di chat game (sini, ikut aku, diam, lompat,
  punch, jalan-jalan). Batas jujur: Muse tidak melihat layar
  Haru, hanya data dunia bersama.
- Auth akun sesi terautentikasi per sesi main, password hanya di
  memori proses; tetap sah sesudah firestore.rules baru dideploy.
  Presence bersih saat berhenti, sesi maks 3 jam. Otak Muse lama,
  ingatan, dunia hidup, aksi_muse tetap mati.

## 21 Desember 2026, 22.09 WIB — Multiplayer ramping yang bagus
- Haru menyetujui multiplayer sungguhan (22.05 WIB) dengan kritik
  multiplayer paket 70 update dulu: karakter orang lain polos,
  grafik jelek sendiri, gerakan kaku. Tahap ini hanya multiplayer,
  fitur paket 70 update lain (otak Muse asli, ingatan, dunia hidup,
  aksi_muse) tidak dihidupkan lagi.
- Karakter player lain memakai model GLB penuh yang sama dengan
  karakter sendiri: baju berlapis 3D, wajah/mata berkedip, rambut,
  napas, nama di atas kepala, bubble chat, item di tangan sesuai
  slot terpilihnya, gender sesuai akun terkuncinya. Bukan karakter
  polos/kotak sederhana.
- Gerakan halus: posisi dikirim maks ±8x/detik saat bergerak dan
  heartbeat 4 detik saat diam; sisi penerima merender tertinggal
  140 ms dan menginterpolasi antar sampel (ekstrapolasi maks
  150 ms), animasi jalan/lari/jongkok/lompat/punch mengikuti
  keadaan gerak pengirim.
- Sinkron: blok dipasang/dihancurkan real-time termasuk bentuk
  non-kotak dan orientasinya, di kampung dan Nether; blok yang
  sudah ada termuat saat bergabung; portal yang dinyalakan pemain
  lain ikut terbuka; chat bersama dengan nama + bubble pengirim.
  Player di dimensi lain tidak tampil di dimensi ini. NPC tetap
  lokal per perangkat, tapi blok yang NPC bangun/hancurkan ikut
  disinkronkan agar dunia bersama konsisten. Balasan NPC Muse
  lokal tetap lokal, tidak terkirim sebagai chat player.
- Backend Firestore proyek yang sama, koleksi pemain/blok_dunia/
  chat yang memang sudah dibuka rules terpasang; data ekstra
  (item, keadaan gerak, jenis blok 500 item, orientasi, dimensi)
  di-encode ke field yang diizinkan rules lama. firestore.rules
  baru di repo membatasi hanya pemain login dan dokumen pemain
  hanya bisa ditulis pemiliknya; client jalan sebelum dan sesudah
  rules baru dideploy pemilik. Presence kadaluarsa 20 detik tanpa
  heartbeat, jadi tab ditutup tidak jadi hantu selamanya.
- Jujur batasnya: pada rules lama siapa pun yang tahu project ID
  bisa baca/tulis terbatas sesuai skema, jangan ketik data pribadi
  di chat game. Kuota gratis Firestore terbatas, main berjam-jam
  tiap hari bisa menghabiskan kuota harian; error kuota/izin
  membuat game lanjut lokal dan mencoba lagi otomatis.

## 21 Desember 2026, 21.56 WIB — Bentuk blok non-kotak + item di tangan
- Haru menyetujui usulan asisten ("yes" 21.53 WIB): blok yang di
  Minecraft memang bukan kotak sekarang dibuat sesuai bentuknya,
  dan item slot hotbar terpilih dipegang di tangan kanan player.
  Tangga dan slab menyusul tahap berikutnya.
- 91 blok non-kotak dari katalog 500 item: pagar 12 jenis kayu +
  perancah bambu (tiang + palang, lengan menyambung otomatis ke
  pagar/blok kubus sebelah, tabrakan 1,5 tinggi seperti Minecraft
  jadi tidak bisa dilompati), pintu 12 jenis kayu (panel tipis
  setinggi 1,9 bergagang, belum bisa dibuka-tutup), panel kaca
  16 warna (lembaran tipis transparan berbingkai), karpet 16 warna
  (tipis di lantai, bisa diinjak tanpa tersangkut), tempat tidur
  16 warna (rendah berbantal), spanduk 16 warna (kain bertiang),
  blok lentera + lentera jiwa (kecil tergantung, tetap menyala).
  Blok lain tetap kubus penuh. Rel, obor, dan tanaman memang belum
  ada di katalog, jadi belum dibuatkan bentuknya.
- Orientasi pintu/panel/spanduk/kasur mengikuti arah hadap player
  saat dipasang. Hologram pasang, sorotan target, dan retakan
  mengikuti bentuk bloknya. Tabrakan player/NPC per bentuk:
  pagar tidak tembus, karpet tembus jalan tapi jadi pijakan tipis,
  panel/pintu tipis sesuai lembarannya. Pintu butuh sel di atasnya
  kosong dan blok tidak bisa dipasang menembus bagian atas pintu.
- Item di tangan: blok tampil miniatur bentuknya, alat (beliung,
  kapak, sekop, pedang, cangkul, flint and steel) tampil bentuk
  alatnya, slot kosong tangan kosong. Ganti slot langsung ganti
  pegangan, ikut ayunan punch/pasang, terlihat di orang ketiga,
  bayangan, dan POV. NPC ikut memegang blok saat membangun dan
  beliung saat menghancurkan blok.
- Inventory 500 item, tas/hotbar, katalog, hotkey, info
  desktop/mobile, login, gender terkunci, portal Nether, panel
  menu, ikon tanpa emoji, layout control, dan grafik tidak diubah.
  Geometri bentuk di-cache dan dipakai bersama agar ringan di HP.

## 21 Desember 2026, 21.41 WIB — Pembersihan berkas lama dari riwayat repo
- Atas persetujuan Haru, berkas lama sisa versi undone yang sempat
  ikut ter-commit dibersihkan dari seluruh riwayat GitHub repo ini
  (dua commit terakhir ditulis ulang tanpa berkas itu, lalu
  force-push). Isi game tidak berubah sama sekali.

## 21 Desember 2026, 21.19 WIB — Perbaikan panel Tas & Katalog
- Dari screenshot HP Haru: baris tab kategori tertutup/terpotong di
  belakang kolom pencarian. Penyebabnya baris tab adalah flex item
  dengan `overflow-x:auto`, sehingga tinggi minimum otomatisnya nol
  dan ia tertekan habis saat panel kehabisan ruang vertikal.
- Panel disusun ulang ala Minecraft: judul, baris tab yang tidak bisa
  menyusut (Tas, Bangunan, Alam, Warna, Kaca & Lampu, Alat, Info
  Desktop, Info Mobile; bisa scroll horizontal, tab aktif hijau),
  lalu badan panel dua kolom di landscape: kiri kolom pencarian +
  katalog grid yang scroll vertikal, kanan tas 27 slot (9x3) dan
  hotbar 9 slot selalu terlihat utuh di bawah kanan.
- Ikon item katalog sekarang besar mengisi slot, tanpa label nama
  permanen di bawahnya. Nama item tampil di baris status di judul
  panel saat item dipilih/terangkat atau di-hover/di-fokus.
- Semua fungsi dipertahankan: tap angkat/taruh/tukar, katalog tak
  terbatas, pencarian, tutup X/tap luar/E/Esc, pause saat panel
  terbuka, isi tas/hotbar localStorage, 500 item, hotkey, info
  desktop/mobile terpisah. Layout control di luar panel, login,
  gender, portal, dan grafik tidak diubah.
- Tes headless 20/20: struktur panel dan urutan tab/pencarian/
  katalog, CSS anti-terpotong, ikon isi slot, fungsi tukar tetap,
  500 item. Tampilan akhir tetap perlu dinilai Haru di HP.

## 21 Desember 2026, 21.11 WIB — Inventory, katalog 500 item, hotkey, info
- Permintaan Haru: sistem inventory mirip Minecraft, katalog kreatif
  berkategori, 500 item basic untuk desain, shortcut desktop ala
  Minecraft, tab Info Desktop dan Info Mobile terpisah, dan panel
  Pengaturan Hotkey.
- Hotbar sekarang 9 slot. Slot 1 awal kosong (tangan), lalu tanah,
  batu, kayu, obsidian, flint and steel, dan 3 slot kosong, jadi
  pemain lama tidak kehilangan apa pun. Slot kosong mana pun berarti
  tangan kosong. Isi hotbar dan tas tersimpan di localStorage.
- Tombol tas (ikon garis) di kiri atas membuka panel: tab Tas, Blok
  Bangunan, Blok Alam, Blok Warna, Kaca & Lampu, Alat & Lainnya,
  Info Desktop, Info Mobile. Di bawah ada tas 27 slot + hotbar 9
  slot. Cara pakai tap-tap: tap item untuk mengangkat, tap slot
  tas/hotbar untuk menaruh/menukar, tap item/slot yang sama untuk
  membatalkan. Dari katalog jumlah tidak terbatas dan item tetap
  terangkat agar bisa mengisi beberapa slot. Ada pencarian nama item
  bahasa Indonesia. Panel ditutup dengan X, tap di luar, E, atau Esc;
  game pause selama panel terbuka.
- Tepat 500 item di `src/items.js`: 469 blok yang bisa dipasang dan
  31 alat yang dipakai (flint and steel + beliung/kapak/sekop/
  pedang/cangkul dari kayu, batu, besi, emas, berlian, netherite;
  alat mempercepat hancurkan blok sesuai bahannya). Per kategori:
  Blok Bangunan 136, Blok Alam 90, Blok Warna 144, Kaca & Lampu 63,
  Alat & Lainnya 67. Isinya antara lain keluarga 16 warna (wol,
  beton, bubuk beton, terakota, terakota glasir, karpet, kotak
  shulker, blok lilin, tempat tidur, spanduk, kaca, panel kaca),
  12 jenis kayu (log, log kupas, papan, batang, daun, pagar, pintu),
  varian batu/deepslate/tuff/basalt/blackstone/kuarsa/prismarine,
  bijih batu + deepslate dan blok mineral, blok alam, nether/end,
  kaca transparan, dan blok menyala (glowstone, lentera laut, lampu
  redstone, froglight, dll).
- Tekstur dan ikon prosedural buatan sendiri per keluarga blok dari
  pola + palet warna, di-cache dan dibuat malas (lazy) hanya untuk
  blok yang benar-benar dipasang/ditampilkan, jadi 500 item tidak
  membuat ribuan tekstur di awal dan panel tetap ringan di HP.
  Semua blok ikut hologram pasang, retakan/partikel, tabrakan,
  tekstur menyatu, suara bahan tanah/batu/kayu/kaca (kaca sintetis),
  bisa dipasang di kampung dan Nether, portal obsidian tetap jalan.
  Bentuk slab/tangga belum dibuat; semua blok kubus penuh.
- Shortcut desktop bawaan: WASD gerak, Space lompat, Shift lari,
  C/Ctrl jongkok, E buka/tutup tas, 1-9 slot hotbar, F pakai
  item/punch, Esc tutup panel, seret mouse kamera, roda mouse zoom.
  Catatan jujur: di Minecraft Shift itu jongkok, di game ini Shift
  tetap lari dan C/Ctrl jongkok seperti yang sudah disetujui Haru
  sebelumnya, tidak ditukar diam-diam. Tidak ada sistem buang item,
  jadi Q tidak diterapkan.
- Menu ☰ dapat tombol Info Cara Main (membuka tab Info Desktop atau
  Info Mobile sesuai perangkat) dan Pengaturan Hotkey. Di panel
  hotkey: klik tombol aksi, tekan tombol keyboard baru, Esc
  membatalkan; bila tombol sudah dipakai aksi lain, keduanya
  ditukar dan diberi tahu. Tersimpan di localStorage, berlaku
  langsung, ada tombol Reset ke Minecraft. Saat mengetik di
  chat/nama/pencarian, hotkey game tidak jalan. Panel bisa di-scroll.
- Login, gender terkunci, panel menu, ikon tanpa emoji, layout
  control, grafik, dan portal Nether tidak dirusak. NPC tetap
  memakai blok lama.
- Tes headless 44/44 lulus: total tepat 500, ID unik, jumlah per
  kategori, 469 blok + 31 alat, item lama tetap ada, obsidian keras
  4,5, keluarga 16 warna, kaca transparan, blok menyala, bahan
  suara semua blok, simulasi ambil katalog ke hotbar dan tukar
  tas/hotbar, contoh blok tiap kategori, dan keberadaan fitur
  kunci di kode. Sintaks JS valid, server lokal menyajikan
  index/main/items/style 200. Batas jujur: tidak ada browser
  headless di VM, tampilan visual panel dan rasa tap di HP belum
  dilihat langsung.

## 21 Desember 2026, 13.30 WIB — Portal obsidian ke dimensi Nether
- Pilihan Haru: portal menuju dimensi baru mirip Nether. Rangka
  obsidian standar ala Minecraft 4 blok lebar x 5 blok tinggi,
  lubang tengah 2x3 kosong, alas di atas tanah/blok, orientasi bebas
  menghadap sumbu x atau z. Dinyalakan flint and steel (slot 6) pada
  obsidian rangka mana pun, paling gampang obsidian bawah bagian
  dalam; rangka hampir benar diberi toast petunjuk (kurang lengkap /
  lubang terhalang / alas melayang).
- Lubang terisi bidang portal ungu beranimasi (tekstur pusaran
  prosedural buatan sendiri, transparan, partikel ungu, dengung pelan
  mengikuti jarak dan menghormati tombol Suara). Jalan masuk ke
  portal: layar berdenyut ungu ±0,7 detik lalu tiba di dimensi
  seberang; ada cooldown + wajib keluar zona dulu agar tidak
  bolak-balik tak sengaja, dan jalan sejajar di depan portal tidak
  memicu teleport.
- Dimensi Nether terpisah 200 unit dari kampung dalam scene yang
  sama: tanah netherrack merah 12x12 petak, langit/kabut gelap
  kemerahan, cahaya redup, pilar netherrack/obsidian/batu, kolam
  lava menyala, batu pijar melayang, dan portal pulang yang sudah
  menyala di titik tiba. Blok yang dipasang/dihancurkan di Nether
  tidak mengotori kampung dan sebaliknya. NPC dan Muse tetap di
  kampung (spawn di Nether ditolak dengan toast, balasan chat dan
  label NPC nonaktif selama player di Nether).
- Menghancurkan obsidian rangka atau memasang blok di lubang
  mematikan portalnya; portal selalu bisa dinyalakan lagi dengan
  flint and steel setelah rangka diperbaiki, jadi player tidak
  pernah terkunci di Nether. Pulang tiba di sisi portal kampung
  yang sama dengan sisi masuknya.
- Login, gender terkunci, panel menu, ikon tanpa emoji, layout
  control, grafik, dan hotbar 6 slot tidak diubah; preset grafik
  berlaku di kedua dimensi.
- Tes headless logika rangka/zona teleport 18/18 lulus (rangka valid
  sumbu x/z, di atas blok, melayang, lubang terhalang, kurang satu,
  ukuran salah, zona dan arah charge). Sintaks JS valid, server
  lokal menyajikan halaman versi baru. Tampilan visual portal dan
  rasa masuknya belum terverifikasi di HP.
- Cache-busting naik ke `?v=202612211330`.

## 21 Desember 2026, 13.20 WIB — Blok obsidian + flint and steel
- Permintaan Haru: tambahkan obsidian block dan flint and steel,
  karena nanti ia mau bikin portal seperti di Minecraft.
- Blok obsidian baru di slot 5 hotbar: bisa dipasang/dihancurkan
  seperti blok lain, tekstur prosedural gelap keunguan buatan sendiri
  (bukan aset Minecraft), paling keras di antara blok, suara
  pasang/hancur seperti batu, ikut tekstur menyatu dan tabrakan blok.
- Flint and steel di slot 6 hotbar (ikon garis tanpa emoji): bidik
  blok lalu tap/tahan tombol api (atau tap layar mode Crosshair, atau
  F) untuk percikan api + suara klik batu api hasil sintesis. Dipakai
  pada obsidian muncul api kecil berkedip sesaat di permukaannya lalu
  padam sendiri. Ini fondasi portal; portalnya sendiri belum dibuka,
  tahap berikutnya atas arah Haru.
- Hotbar jadi 6 slot; ukuran slot sedikit diperkecil
  (clamp 44px-58px) agar tetap enak jempol dan tidak menimpa joystick
  atau tombol aksi. Layout control lain tidak diubah. NPC tidak
  memakai obsidian/flint; login, gender terkunci, panel menu, dan
  ikon tanpa emoji tidak diubah.
- Cache-busting naik ke `?v=202612211320`.

## 21 Desember 2026, 11.49 WIB — Gender dipilih saat daftar lalu terkunci
- Permintaan Haru: saat daftar akun sekalian memilih gender cewek
  atau cowok, sesudah itu tidak bisa ganti-ganti gender.
- Form Daftar sekarang punya pilihan Cowok/Cewek (ikon garis tanpa
  emoji); tombol Buat Akun tidak bisa ditekan sebelum gender dipilih,
  dan ada catatan sekali dipilih tidak bisa diganti.
- Gender disimpan permanen di profil Firebase Auth akun itu sendiri
  (field photoURL diisi `gender:cowok`/`gender:cewek`), jadi melekat
  akun dan berlaku di HP mana pun. Firestore tidak dipakai karena
  rules proyek yang terpasang menolak koleksi `users` (terbukti 403
  saat dites) dan fitur paket 70 update lain tetap mati.
- Setelah login karakter otomatis sesuai gender akun: layar sesudah
  login menampilkan lencana "Karaktermu: Cowok/Cewek" dan tombol
  Mulai Main, tanpa pilihan ganti gender. Tombol "Ganti karakter"
  di menu dihapus.
- Akun lama yang terdaftar sebelum fitur ini (termasuk akun Haru)
  diminta memilih gender satu kali saat login berikutnya; pilihan
  itu disimpan dan terkunci permanen seperti akun baru. Gender akun
  lama tidak dikunci diam-diam tanpa pilihan pemiliknya.
- Muse NPC tetap bisa dipanggil seperti biasa; yang dikunci hanya
  gender karakter player. Layout control, grafik, ikon custom, dan
  gameplay lain tidak diubah.
- Tes: sintaks JS valid, server lokal menyajikan halaman/auth 200,
  alur Firebase dengan akun tes sekali pakai terbukti (daftar +
  simpan gender, login ulang gender tetap, akun tanpa gender bisa
  mengunci satu kali), akun tes dihapus sesudahnya. Cache-busting
  naik ke `?v=202612211149`.

## 21 Desember 2026, 10.27 WIB — Panel menu rapi + ikon tanpa emoji
- Haru melaporkan panel menu pengaturan tumpang tindih (judul menimpa
  tombol Keluar Layar Penuh, MOD Menu menimpa Keluar, tombol Suara
  melayang di bawah panel) dan meminta ikon tidak pakai emoji.
- Penyebab tumpang tindih: aturan CSS lama memposisikan tombol Layar
  Penuh, MOD Menu, dan Suara secara absolut melayang di kanan layar,
  jadi saat tombol itu dipindah ke panel menu mereka keluar dari
  aliran panel. Sekarang semua tombol di dalam panel statis, tersusun
  vertikal rapi (Ganti karakter, Pengaturan Grafik, MOD Menu, Suara,
  Layar Penuh/Keluar Layar Penuh, Keluar), judul dan nama player di
  atas dengan garis pemisah, panel bisa di-scroll bila layar pendek.
  Layout control yang disetujui Haru tidak diubah.
- Semua emoji UI diganti ikon SVG garis sederhana sewarna teks:
  judul login (rumah), Cowok/Cewek, Mulai Main (play), tombol menu,
  Ganti karakter, Pengaturan Grafik, MOD Menu, Suara (speaker /
  speaker coret saat mati), Layar Penuh, Keluar, spawn NPC, Panggil/
  Pulang Muse (hati garis), Delete Bot (tempat sampah), mode
  Crosshair, indikator POV (mata), slot tangan hotbar, preset grafik
  Ringan/Medium/Tinggi/Custom/FPS, dan tombol tutup. Hati emoji di
  teks chat Muse dan toast juga dihapus.
- Temuan ikon punch: HTML sudah memakai ikon-punch.png custom, tetapi
  JavaScript menimpanya dengan emoji kepalan/bata setiap ganti slot
  hotbar, itu sebabnya screenshot Haru menunjukkan emoji. Sekarang
  slot tangan selalu menampilkan ikon punch custom, slot blok
  menampilkan ikon kubus SVG. Mode Punch "Tombol" di mod menu juga
  memakai ikon punch custom.
- Tes: sintaks JS valid, grep memastikan tidak ada emoji/simbol ikon
  tersisa di index.html dan src/, server lokal menyajikan halaman dan
  aset 200, urutan tombol panel terverifikasi dari struktur HTML.
  Tidak ada browser headless di VM, tampilan visual panel di HP
  menunggu tes Haru. Cache-busting naik ke `?v=202612211027`.

## 21 Desember 2026, 08.05 WIB — Pesan gagal masuk diperjelas
- Firebase Authentication sudah diaktifkan asisten lewat Firebase
  Console sekitar 07.28 WIB dan terverifikasi daftar akun tes berhasil
  lalu dihapus. Haru sempat mencoba daftar sebelum aktivasi itu
  (07.25 WIB, ditolak server), lalu mencoba masuk dan terbaca sebagai
  "password salah".
- Investigasi: kode daftar dan masuk konsisten (form dan field sama,
  username di-trim + huruf kecil, password apa adanya), dan tes akun
  acak sekali pakai membuktikan alur daftar -> masuk lagi bekerja.
  Firebase memberi error yang sama (INVALID_LOGIN_CREDENTIALS) untuk
  akun belum terdaftar dan password salah, jadi pesan gagal masuk
  diperjelas menyebut dua kemungkinan itu dan mengarahkan ke tab
  Daftar. Gameplay, layout, grafik, ikon tidak diubah.
- Cache-busting naik ke `?v=202612210805`.

## 21 Desember 2026, 07.22 WIB — Login username + password (Firebase Auth)
- Haru memilih login sungguhan (opsi Firebase): bikin akun cukup isi
  username dan password, tanpa email yang terlihat. Username hanya
  boleh huruf dan angka tanpa spasi, 3-16 karakter, divalidasi di form
  dengan pesan bahasa Indonesia (spasi/simbol/terlalu pendek/panjang
  dibedakan). Password minimal 6 karakter, aturan ditampilkan di form,
  termasuk catatan password tidak bisa dipulihkan karena tanpa email.
- Di belakang layar username dipetakan ke email sintetis
  username@kampung-sosial-3d.local (huruf kecil semua) untuk Firebase
  Auth email/password di proyek kampung-sosial-3d yang sama seperti
  dulu. Hanya login yang dihidupkan; multiplayer, chat Firestore,
  otak Muse, dunia hidup, dan aksi_muse dari paket 70 update tetap
  mati. Username persis seperti diketik disimpan sebagai nama tampil.
- Layar login (tab Masuk/Daftar, tombol besar) tampil sebelum layar
  pilih karakter; nama player otomatis memakai username dan terkunci.
  Tombol Keluar ditambahkan di menu ☰. Sesi persisten di browser,
  reload tidak perlu login ulang. Gameplay, layout control, grafik,
  dan ikon tidak diubah.
- Catatan jujur: saat dibuat, Firebase Authentication di proyek ini
  BELUM diaktifkan (tes daftar membalas CONFIGURATION_NOT_FOUND),
  jadi pendaftaran/masuk akan menampilkan pesan "Login belum
  diaktifkan di server game" sampai Haru mengaktifkan Authentication
  > Sign-in method > Email/Password di Firebase Console. Logika
  validasi, pesan error, tampil/sembunyi layar, dan keluar sudah
  dites lokal dengan stub Firebase (16 cek lulus); alur akun asli dan
  tampilan di HP belum terverifikasi.
- Cache-busting CSS/JS diperbarui ke `?v=202612210722`.

## 19 Desember 2026, 21.49 WIB — Muse kawaii + membalas chat, map luas, NPC membangun bangunan
- Wajah Muse diperbaiki lebih feminin/kawaii: mata lebih besar berbinar
  dengan iris, pupil, dua glint, bulu mata lentik, alis lembut, pipi
  pink lebih jelas, hidung mungil, mulut kecil manis, poni berlapis dan
  helai rambut membingkai wajah, dagu kecil agar rahang terasa lembut
  walau tetap blocky. Rambut abu terang panjang, dress putih, ikat leher
  hitam bersilang, kelinci hitam, dan tato dipertahankan. GLB, preview
  360, dan contact sheet 8 sudut dirender ulang dan dilihat sendiri.
- Muse sekarang membalas pesan player di dalam game lewat bubble di atas
  kepala + history chat, dengan mulut buka-tutup selama bubble tampil.
  Balasan lokal kontekstual sederhana untuk sapaan, kabar, ajakan
  bangun/jalan, terima kasih, pamit, remedial, dan kata kunci umum;
  fallback ramah bervariasi dan tidak mengulang persis. NPC lain dekat
  player sesekali menimpali singkat dengan bubble sendiri. Jujur: ini
  belum otak AI penuh, fungsi `balasMuse()` disiapkan untuk disambung
  AI/Firebase tahap berikutnya.
- Map diperbesar dari 3x3 petak (12x12 unit) menjadi 12x12 petak
  (48x48 unit), tanah/langit tetap polos, blok tes tersebar lebih jauh,
  garis petak dan batas map jelas, bayangan mengikuti player agar
  performa dan ketajaman di HP tetap terjaga.
- Batas tinggi build diperlebar seperti Minecraft: bisa memasang blok
  sampai 32 blok ke atas (pusat blok tertinggi y=31,5), tidak mentok
  6-7 blok lagi.
- NPC bisa membangun bangunan prosedural bervariasi, bukan template:
  rumah, menara, pagar, jembatan, tangga, atau kebun blok dengan
  ukuran, bahan, orientasi, dan detail acak tiap proyek. NPC berjalan
  ke tiap sel dan memasang blok satu per satu dengan animasi tangan
  dan suara. Maksimal 2 NPC membangun bersamaan dan ada cooldown agar
  map tidak cepat penuh.
- Cache-busting CSS/JS dan GLB Muse diperbarui ke `?v=202612192149`.

## 19 Desember 2026, 21.34 WIB — Muse masuk kampung sebagai NPC spesial
- Aset karakter Muse blocky baru (assets/characters/muse_default_blocky.glb,
  script tools/build_muse_default_blocky.py, preview 360 + 8 sudut di preview/):
  cewek rambut panjang abu terang, dress putih berlapis, ikat leher hitam
  model tattoo bersilang, tato kecil lengan kanan "@madebysyarief" sebagai
  tekstur PNG tertanam, membawa boneka kelinci hitam kecil di dada kiri,
  kulit cerah natural, lengan/kaki ramping, dada lekuk halus seolah memakai
  bra tidak menonjol, tinggi 1,8 unit, node tubuh terpisah untuk animasi
  jalan/lari/lompat/jongkok/punch/napas/kedip/mulut ngomong.
- Mod menu punya tombol "Panggil Muse": spawn satu Muse saja di depan
  player menghadap player, tidak bisa duplikat; tombol berubah jadi
  "Pulang Muse" untuk menghapusnya. Delete Bot (All) ikut menghapus Muse.
- Nama "Muse" tampil fixed di atas kepalanya, bubble chat sapaan template
  muncul saat dipanggil dan sesekali saat dekat player, mulutnya
  buka-tutup selama bubble tampil, pesan tercatat di history chat.
  Ini masih sapaan template, otak AI menyusul tahap berikutnya.
- Perilaku Muse interaktif seperti NPC lain (idle/jalan/lari belok-serong,
  punch, break/build block, jump, jongkok, merasakan blok) plus cenderung
  mengikuti/mendekati player bila tertinggal jauh.
- Cache-busting CSS/JS dan GLB Muse diperbarui ke `?v=202612192134`.

## 19 Desember 2026, 21.11 WIB — Tekstur menyatu sungguhan, bayangan POV lengkap, NPC interaktif
- Tekstur blok terhubung diperbaiki sungguhan seperti Minecraft:
  blok tanah bertumpuk/bersebelahan tampil menyatu, strip rumput
  hanya di blok paling atas yang atasnya terbuka, blok di bawahnya
  polos tanah tanpa strip dan tanpa garis pemisah antar blok.
  Batu/kayu yang terhubung blok sejenis arah mana pun tanpa
  sekat/garis, hanya blok yang berdiri sendiri yang bertepi.
  Pola tekstur punya 4 varian agar tidak terlihat mengulang.
  Diverifikasi visual render dinding tanah 2x2
  (preview/cek-tekstur-tanah-2x2.png).
- Bayangan POV lengkap: badan tidak terlihat kamera tapi bayangan
  seluruh karakter tampil di tanah (sebelumnya hanya tangan),
  lengan POV tetap terlihat untuk punch.
- NPC mod menu sekarang interaktif dan merasakan blok sekitar:
  bisa punch, break block (mendekati blok, punch berulang dengan
  retak/partikel/suara sampai hancur), build block (pasang
  tanah/batu/kayu dengan animasi tangan), jump naik ke atas blok
  1 tingkat yang menghalangi, dan jongkok sesekali. Perilaku acak
  natural bergantian idle/jalan/lari/aksi, ada cooldown
  break/build per NPC agar tidak merusak berlebihan, tidak
  menghancurkan blok yang dipijak player, tetap di peta,
  maksimal 20 bot, Delete Bot (All) tetap.
- Cache-busting CSS/JS diperbarui ke `?v=202612192111`.

## 19 Desember 2026, 10.54 WIB — POV jongkok, pasang blok di bawah kaki, hapus suara lompat/jongkok
- Kamera POV sekarang ikut turun mengikuti tinggi mata saat
  jongkok (halus mengikuti transisi jongkok), naik lagi saat
  berdiri. Kamera orang ketiga, nama di atas kepala, dan bubble
  chat juga menyesuaikan tinggi jongkok.
- Pasang blok tepat di bawah player seperti Minecraft: lompat
  lalu Pasang (tombol Pasang, tap layar mode Crosshair, atau F)
  saat kamera mengarah ke bawah, blok terpasang di sel kosong
  bawah kaki dan player mendarat berdiri di atasnya, bisa
  diulang untuk naik bertingkat. Tinggi lompat dinaikkan dari
  +-1,07 menjadi +-1,32 blok agar jendela pasangnya cukup;
  tap Pasang sesaat setelah lompat diantrekan sebentar sampai
  kaki cukup tinggi, dan tahan Pasang memasang begitu bisa.
  Blok tetap tidak bisa dipasang menembus badan player di tanah.
- Suara jongkok dan suara lompat dihapus (file dan pemanggilnya);
  suara langkah, punch, blok, pasang, mendarat, dan pilih slot
  tetap ada.
- Cache-busting CSS/JS diperbarui ke `?v=202612191054`.

## 19 Desember 2026, 10.34 WIB — Tekstur blok menyatu, tabrakan blok, sound effect CC0
- Tekstur blok terhubung seperti Minecraft: blok sejenis yang saling
  bersebelahan tampil menyatu, sisi yang menempel blok sejenis tidak
  menggambar garis/border pemisah, hanya sisi paling luar/ujung yang
  punya tepi. Berlaku untuk blok tes dan blok yang dipasang pemain,
  dan diperbarui otomatis saat blok dipasang/dihancurkan.
- Tabrakan blok: karakter tidak lagi menembus blok, bisa naik dan
  berdiri di atas blok, lompat ke atas blok, jatuh dari blok dengan
  gravitasi, dan terhalang dinding blok saat jalan/lari (meluncur
  di dinding). Blok yang dihancurkan di bawah kaki membuat karakter
  jatuh natural. NPC juga tidak menembus blok, berdiri di atas blok,
  dan belok mencari jalan lain bila terhalang.
- Sound effect untuk semuanya, dicari sendiri di internet sesuai
  koreksi Haru 10.35 WIB, BUKAN dari zip Haru: file CC0 dari paket
  Kenney Impact Sounds dan Interface Sounds (kenney.nl, lisensi
  CC0 1.0, bebas komersial, kredit tidak wajib). Langkah jalan/lari
  footstep_grass, ayunan punch scratch, kena/retak blok
  impactMining, blok hancur impactWood_heavy, pasang blok
  impactPlank_medium, lompat maximize, mendarat impactSoft_medium,
  jongkok minimize, pilih slot click. Pemetaan, tautan unduhan, dan
  lisensi tiap file dicatat di assets/audio/SOURCES.md. Semua SFX
  file unduhan, tidak ada yang prosedural. Ada tombol mute/unmute
  besar 🔊/🔇 di kanan layar, pilihan tersimpan.
- Cache-busting CSS/JS diperbarui ke `?v=202612191034`.

## 19 Desember 2026, 10.28 WIB — Jongkok, blok hancur/pasang, inventory, anti-copy, highlight target
- Tombol Jongkok gaya Minecraft: tahan tombol (atau C / Ctrl di
  keyboard) karakter jongkok, badan turun dan menunduk halus,
  kaki menekuk sedikit, jalan lebih pelan dan tidak bisa lari
  saat jongkok; lepas tombol kembali berdiri.
- Blok tes tanah, batu, dan kayu tersebar di peta. Slot tangan
  tahan Punch ke arah blok: retakan bertahap muncul di permukaan,
  partikel kecil beterbangan, blok bergetar halus, lalu hancur
  dengan ledakan partikel warna blok. Tanah paling cepat hancur,
  kayu sedang, batu paling lama.
- Inventory hotbar bawah tengah: slot 1 tangan kosong, slot 2
  tanah, slot 3 batu, slot 4 kayu, jumlah tak terbatas untuk tes,
  bisa dipilih tap atau tombol 1-4. Slot blok terpilih tombol aksi
  berubah jadi Pasang; blok dipasang menempel sisi blok target
  atau di tanah depan karakter, dengan ayun tangan kanan dan
  animasi pop saat blok muncul. Blok yang dipasang bisa
  dihancurkan lagi. Tahan Pasang memasang berulang.
- Menu Salin/Pilih semua saat hold punch dihilangkan: seleksi
  teks dan menu long-press dimatikan di seluruh game, kecuali
  kolom input nama/chat tetap bisa ketik.
- Crosshair sekarang hanya tampil saat POV. Saat orang ketiga
  crosshair hilang, diganti highlight garis tepi mengelilingi
  blok yang sedang ditarget arah kamera.
- Cache-busting CSS/JS diperbarui ke `?v=202612191028`.

## 19 Desember 2026, 10.20 WIB — Punch gaya Minecraft tangan kanan + tahan = punch terus
- Animasi punch diubah mirip Minecraft: hanya lengan kanan yang
  berayun cepat dari bahu ke depan-bawah seperti memukul blok,
  tidak bergantian kanan-kiri lagi. Badan hampir diam (tidak
  memutar/mendorong), lengan kiri tetap di sisi atau ayun jalan
  biasa. Berlaku untuk player dan NPC, termasuk POV (lengan
  kanan terlihat memukul). Tetap animasi saja, tanpa damage.
- Punch bisa ditahan: selama tombol Punch ditahan, layar ditahan
  (mode Crosshair, tanpa geser), atau F ditahan, lengan kanan
  berayun memukul berulang terus-menerus tanpa jeda sampai
  dilepas. Tap sekali tetap satu pukulan; seret layar tetap
  murni gerakan kamera.
- Petunjuk kontrol diperbarui. Cache-busting CSS/JS diperbarui ke
  `?v=202612191020`.

## 19 Desember 2026, 10.00 WIB — Animasi punch + mode Tombol/Crosshair + punch NPC
- Animasi punch player: lengan memukul lurus ke depan bergantian
  kanan-kiri tiap punch, badan sedikit memutar dengan dorongan kecil
  ke depan, cepat dan terasa. Untuk awalan animasi saja, belum ada
  damage/efek kena. Bisa punch sambil jalan, lari, dan lompat; di
  POV badan disembunyikan tapi lengan tetap terlihat memukul.
- Dua cara punch dengan pengaturan di mod menu (tersimpan di
  localStorage): mode Tombol memakai tombol Punch besar di kanan
  bawah dan crosshair kecil di tengah layar tetap tampil; mode
  Crosshair tombol punch tidak ada, tap layar singkat untuk punch.
  Tap singkat tanpa geser dibedakan dari seret kamera (seret tetap
  murni gerakan kamera, cubit zoom membatalkan tap). Tombol F di
  keyboard juga bisa punch.
- Mod menu: NPC sekarang juga punya animasi punch, sesekali saat
  idle/berhenti secara acak natural (timer tiap NPC beda, tidak
  terus-menerus), lengan bergantian sama seperti player, tanpa damage.
- Petunjuk kontrol diperbarui. Cache-busting CSS/JS diperbarui ke
  `?v=202612191000`.

## 19 Desember 2026, 09.52 WIB — NPC belok/serong + nama fixed di kepala
- Gerakan NPC tidak lagi lurus kaku dari titik ke titik: jalan/lari bisa
  belok dan agak serong dengan jalur melengkung natural. Tiap NPC punya
  gelombang belok, bias arah, dan timer belok sendiri; sesekali target
  digeser menyamping di tengah jalan tanpa berhenti. Lengkungan memudar
  saat dekat tujuan agar NPC tetap sampai, lalu idle seperti sebelumnya.
  Tetap di dalam peta 3x3, animasi jalan/lari/idle tidak berubah.
- Nama di atas kepala dibuat fixed/stabil menempel persis di kepala:
  proyeksi nama dan bubble chat sekarang dihitung sinkron setelah posisi
  kamera final pada frame yang sama (matriks kamera diperbarui sebelum
  proyeksi, posisi memakai translate3d tanpa smoothing/lerp), sehingga
  nama tidak lagi tertinggal atau bergeser relatif terhadap karakter
  saat layar/kamera digeser. Bubble tetap di atas nama dan sama stabilnya.
- Cache-busting CSS/JS diperbarui ke `?v=202612190952`.

## 19 Desember 2026, 09.47 WIB — Nama di atas kepala + NPC bergerak bebas
- Nama player tampil melayang di atas kepala karakter, mengikuti posisi
  karakter, terbaca jelas dengan bayangan/outline. Nama memakai isian
  layar awal; bila kosong memakai Cowok/Cewek. Bubble chat berada di
  atas nama agar tidak bertabrakan, dan nama sendiri disembunyikan
  saat kamera POV.
- Mod menu: NPC spawn sekarang bergerak bebas di peta 3x3 dengan
  perilaku acak natural: idle sebentar (bernapas/berkedip), jalan ke
  titik acak, kadang lari, berhenti, lalu ganti arah. Berputar halus
  menghadap arah gerak, animasi jalan/lari sama seperti player, tetap
  di dalam peta. Tiap NPC pola waktu, kecepatan, dan peluang larinya
  beda agar tidak kompak. Spawn tetap di posisi player, Delete Bot
  (All) tetap, maksimal 20 NPC.
- Cache-busting CSS/JS diperbarui ke `?v=202612190947`.

## 19 Desember 2026, 09.39 WIB — Animasi jalan/berlari + lompat ditahan
- Animasi saat jalan: ayun lengan/kaki berlawanan natural dengan bobbing
  ringan, kecepatan jalan normal.
- Animasi saat berlari: joystick didorong penuh sampai tepi (atau Shift
  di keyboard) membuat karakter berlari lebih cepat, ayunan lengan/kaki
  lebih besar dan cepat, badan condong sedikit ke depan, bobbing lebih
  terasa. Lepas dorongan penuh kembali jalan; transisi jalan-lari halus.
  Bot spawn tetap idle, tidak berubah.
- Tombol Lompat ditahan: selama tombol Lompat (sentuh) atau Space
  ditahan, setiap karakter mendarat di tanah ia otomatis lompat lagi
  terus-menerus tanpa perlu tekan ulang. Lepas tombol, lompatan terakhir
  selesai mendarat lalu berhenti. Gravitasi tetap, tidak terbang, tidak
  double jump di udara.
- Petunjuk kontrol di layar diperbarui. Cache-busting CSS/JS diperbarui
  ke `?v=202612190939`.

## 18 Desember 2026, 23.31 WIB — Lengan/kaki cewek lebih ramping, kulit lebih cerah
- Lengan dan kaki karakter cewek dibuat sekitar 15-20% lebih ramping
  daripada karakter cowok, tetap proporsional dan blocky. Lengan baju
  pink pendek, celana cream panjang, dan sepatu merah menyesuaikan.
- Warna kulit cewek dicerahkan secukupnya menjadi cerah natural,
  tidak putih pucat; karakter cowok tetap sawo matang. Wajah, tangan,
  dan bagian kulit lain konsisten memakai warna baru.
- Rambut panjang hitam dan dada lekuk halus seolah memakai bra tetap
  dipertahankan. GLB, preview 360, dan contact sheet 8 sudut dirender
  ulang. Cache-busting diperbarui ke `?v=202612182331`.

## 18 Desember 2026, 21.18 WIB — Dada karakter cewek natural seolah memakai bra
- Kritik Haru: dada versi dua belahan bola sangat tidak realistis.
  Diganti permukaan dada terintegrasi ke mesh torso baju pink (satu node
  `torso_shirt`, ikut animasi bernapas), bukan tempelan bola terpisah.
- Bentuk seolah memakai bra: tertopang rapi di balik baju, membulat
  lembut, lebih rata dan menyatu, tonjolan halus saja, tidak
  menggantung, tidak dua bola mencolok. Transisi lembut ke dada atas
  dan perut, rata di semua tepi torso tanpa seam.
- GLB, preview 360, dan contact sheet 8 sudut dirender ulang dan
  diperiksa dari depan/samping/3-4. Cache-busting diperbarui ke
  `?v=202612182118` agar player dan spawn cewek memakai GLB baru.

## 18 Desember 2026, 21.09 WIB — Mod menu sementara: spawn bot idle
- Tombol besar **MOD** di sisi kanan layar membuka/tutup mod menu sementara.
- Isi menu: **Spawn Cowok +1**, **Spawn Cewek +1**, dan
  **Delete Bot (All)** untuk menghapus semua bot spawn sekaligus, lengkap
  dengan hitungan bot saat ini.
- Bot muncul tepat di posisi player saat tombol dipencet, arah hadap sama
  dengan player; spawn beruntun digeser sangat kecil melingkar agar tidak
  bertumpuk persis. Bot hanya idle: berdiri, bernapas halus, dan mata
  berkedip; tidak jalan, tidak chat, dan tanpa tabrakan dengan player.
- Jumlah bot dibatasi maksimal 20 agar HP tidak berat, dengan pesan bila
  penuh dan tombol spawn nonaktif.
- Keyboard konsisten (21.11 WIB): setelah isi nama pemain lalu pencet
  centang/Enter, keyboard langsung off; Enter di kolom chat mengirim pesan
  lalu keyboard off seperti sebelumnya.
- Aset karakter cewek diperbarui (21.12 WIB): dada membulat halus
  (dua belahan bola menyatu di baju pink, sopan proporsional, bukan kotak),
  sisanya tetap kotak-kotak. GLB, preview 360, dan contact sheet 8 sudut
  dirender ulang; player cewek dan spawn cewek memakai GLB baru dengan
  cache-busting aset.
- Cache-busting CSS/JS diperbarui ke `?v=202612182112`.

## 18 Desember 2026, 21.02 WIB — Kamera POV + keyboard tanpa bar autofill
- Kamera POV/FPP: zoom in (cubit di HP / scroll di laptop) sampai sangat
  dekat ke karakter membuat kamera berubah halus jadi POV orang pertama
  dari mata karakter; karakter sendiri disembunyikan agar tidak menghalangi,
  arah pandang mengikuti seretan kamera (bisa pandang ke atas/bawah),
  gerak maju mengikuti arah pandang, ada indikator kecil "👁 POV".
  Zoom out kembali ke kamera orang ketiga seperti semula. Bubble chat
  sendiri disembunyikan selama POV, joystick/lompat/chat tetap jalan.
- Keyboard tidak lagi seperti isi password: kolom nama pemain dan kolom
  chat diberi `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`,
  `inputmode="text"`, nama field acak tidak menyerupai username/password,
  dan penanda abaikan pengelola password, agar bar saran autofill
  (ikon kunci/kartu/lokasi) tidak muncul. Sebagian bar itu berasal dari
  keyboard/browser HP, jadi yang bisa dimatikan dari sisi web sudah dimatikan.
- Cache-busting CSS/JS diperbarui ke `?v=202612182102`.

## 18 Desember 2026, 20.51 WIB — Tombol chat kanan, history teks polos gaya Roblox
- Tombol balon chat besar di sisi kanan layar, di bawah tombol Keluar Layar
  Penuh, persis coretan screenshot Haru. Tap tombol itu membuka kolom ketik
  dan memunculkan keyboard.
- History chat tidak lagi memakai kotak/panel putih: hanya teks menyatu
  dengan layar mirip Roblox (nama kuning + teks putih berbayang), maksimal
  6 baris terakhir, pesan lama memudar dan hilang perlahan setelah ±9 detik.
- Kolom ketik hanya muncul saat tombol chat dipencet (bar di atas tengah,
  maksimal 60 karakter + hitungan + tombol Kirim dan tutup besar). Setelah
  pesan terkirim kolom tertutup dan keyboard otomatis off; keyboard muncul
  lagi hanya bila tombol chat ditap lagi. Tap di luar/tombol ✕/Escape juga
  membatalkan dan menutup keyboard.
- Bubble di atas kepala, mulut ngomong, durasi sesuai panjang teks, dan
  anti spam jeda 5 detik tetap seperti sebelumnya.
- Cache-busting CSS/JS diperbarui ke `?v=202612182051`.

## 18 Desember 2026, 20.38 WIB — Bubble chat, mulut ngomong, anti spam, history chat
- Kolom ketik pesan + tombol **Kirim** besar (atau Enter), maksimal 60 karakter
  dengan hitungan sisa karakter.
- Pesan muncul sebagai bubble chat di atas kepala player mengikuti posisi
  karakter; durasi tampil sesuai panjang teks (2 detik + 0,08 detik/karakter,
  maksimal ±7 detik).
- Selama bubble tampil, mulut karakter buka-tutup seperti ngomong; berhenti
  saat teks hilang (cowok dan cewek).
- Anti spam: pesan ke-4 dalam 3 detik atau pesan sama ke-4 dalam 5 detik
  memicu jeda kirim 5 detik dengan hitung mundur di tombol/kolom chat;
  pesan selama jeda tidak terkirim.
- Kolom chat history di kiri layar (nama + teks + jam), bisa discroll dan
  dilipat/dibuka. Chat masih lokal satu player, struktur siap disambung
  Firebase/multiplayer.
- Cache-busting CSS/JS diperbarui ke `?v=202612182038`.

## 18 Desember 2026, 20.27 WIB — Perbaikan tombol Lompat tidak muncul
- Bug dari screenshot Haru: tombol Lompat kanan bawah tidak terlihat padahal
  game jalan. Penyebabnya HP memuat campuran file lama dari cache browser
  (index baru, main.js/style.css lama) karena link CSS/JS tanpa penanda versi,
  sehingga class `hidden` tombol tidak pernah dilepas.
- Perbaikan: link CSS/JS di index.html diberi cache-busting `?v=202612182027`,
  tombol Lompat dipaksa tampil (`display:flex`) saat game mulai di semua
  perangkat, dan disembunyikan lagi saat kembali ke layar pilih karakter.

## 18 Desember 2026, 20.24 WIB — Napas, kedip, lompat + gravitasi
- Karakter bergerak seperti bernapas saat diam: dada mengembang kecil, bahu dan badan
  naik-turun halus; saat jalan menyatu dengan bobbing langkah.
- Mata player berkedip berkala acak tiap 2–5 detik (karakter cowok dan cewek).
- Tombol **Lompat** besar di kanan bawah (enak dipencet) + tombol Space di keyboard.
- Efek gravitasi: lompat naik lalu turun lagi ke tanah, tidak terbang,
  tidak bisa lompat dua kali di udara (double jump), mendarat di tanah.
- File catatan update ini (`UPDATE_LOG.md`) dibuat atas permintaan Haru.

## 18 Desember 2026, 20.09 WIB — Tombol diperbesar
- Semua tombol dibuat jauh lebih besar dan enak dipencet jempol: Mulai Main,
  pilihan karakter, tombol HUD, dan joystick. Sebelumnya tombol kekecilan
  sampai susah dipencet.

## 18 Desember 2026, 20.07 WIB — Fullscreen sekali tap + animasi putar HP
- Sekali tap tombol **Mulai Main** langsung masuk layar penuh dan mengunci
  landscape bila browser mengizinkan (browser melarang fullscreen tanpa gestur,
  jadi tap itu gesturnya).
- Bila HP masih portrait, muncul overlay "Putar HP-mu jadi landscape ya"
  dengan animasi ikon HP berputar; game pause sampai landscape.

## 18 Desember 2026, 20.05 WIB — Wajib landscape + tombol Layar Penuh
- Main harus landscape; layar portrait menampilkan pengingat memutar HP.
- Tombol **Layar Penuh** agar bar/tombol browser tidak mengganggu.

## 18 Desember 2026, 19.55 WIB — Beta pertama tayang
- Peta kecil 3×3 petak, tanah polos hijau, langit polos biru muda.
- Karakter blocky kotak-kotak gaya Minecraft ukuran normal (tinggi 1,8 unit):
  cowok default (baju biru lengan pendek polos, celana pendek navy, sepatu putih,
  botak, kulit sawo matang) dan cewek default (rambut panjang hitam, baju pink
  lengan pendek, celana panjang cream, sepatu merah, kulit sawo matang).
- Player bergerak maju/mundur/kanan/kiri (WASD/panah/joystick sentuh),
  kamera bisa digerakkan (seret) untuk menentukan arah maju, zoom scroll/cubit,
  karakter tidak bisa keluar petak, animasi ayun lengan/kaki saat jalan.
- Deploy GitHub Pages: https://affiliateasuna.github.io/kampung-sosial-3d/
  Repo: https://github.com/affiliateasuna/kampung-sosial-3d

- 20 Des 2026: Haru memilih kembali ke versi nomor 3 (Muse kawaii membalas chat, map 12x12, NPC membangun bangunan).

- 20 Des 2026: layout control mobile baru gaya sandbox transparan (tanpa identitas merek lain): ikon menu ☰ + chat kecil kiri atas, riwayat chat di bawahnya, joystick transparan kiri bawah, tombol Lompat/Punch/Jongkok lingkaran transparan kanan bawah, hotbar gelap bernomor tengah bawah. Tombol besar lama (ganti karakter, layar penuh, MOD, suara) masuk menu ☰. Pengaturan Grafik di menu: preset Ringan/Medium/Tinggi/Custom/FPS (resolusi, bayangan + kualitas, jarak pandang/fog, penampil FPS), tersimpan localStorage dan diterapkan langsung; bawaan Medium.

- 20 Des 2026 malam: 5 perbaikan catatan Haru. (1) Jongkok: grup badan atas berporos pinggul turun 0,24 + condong halus, kaki tetap menapak, tidak miring/nembus tanah (player+NPC, POV ikut turun). (2) Black screen keyboard: penyebab resize renderer mengikuti innerHeight yang berubah karena keyboard; diperbaiki meta interactive-widget=overlays-content + resize ditunda/debounce saat input fokus. (3) Kamera TTP bebas 360° yaw tanpa batas, pitch -1,45..1,45, kamera boleh di bawah/hampir tegak di atas karakter (hanya dicegah masuk tanah). (4) Suara pukul/hancur/pasang per bahan tanah (soft/lowpass), batu (mining+beton), kayu (wood/plank), CC0 Kenney, termasuk NPC. (5) Baju karakter berlapis 3D: torso kulit di dalam lapisan baju berkerah+hem, sleeve+manset di atas lengan kulit, celana bertepi di atas kaki, dress Muse rok flare bertingkat; nama node/pivot animasi dipertahankan.

- 20 Des 2026 malam: revisi muka di baju + suara punch dihapus + hologram & pasang blok bebas. (1) Mata jatuh ke dada karena pivot mata player dibuat setelah grup badan atas jongkok (posisi dikurangi dua kali); sekarang pivot mata/mulut dibuat sebelum grup jongkok seperti NPC dan makeCenterPivot mengikuti parent part (attach, posisi dunia dipertahankan), mata kembali di kepala ketiga karakter, baju polos. GLB direbuild dari builder (hasil identik, builder memang benar) dan preview depan ketiga karakter diverifikasi visual. (2) Suara punch dihapus total: ayunan tangan + pukul blok player (tap & tahan mining) + NPC memukul; file punch-ayunan/tanah-pukul/batu-pukul/kayu-pukul dihapus, SOURCES.md diperbarui; suara hancur + pasang per bahan tetap. (3) Hologram blok transparan opacity 0,45 + outline putih di tile tujuan pasang, tekstur sesuai blok terpilih, mengikuti kamera real-time, hilang saat slot tangan/posisi tidak valid. (4) Pasang blok mengikuti arah kamera tengah layar: raycast ke tanah kosong (tile mana pun snap grid) atau menempel sisi/atas blok seperti Minecraft, jangkauan 7,5 blok dari mata, tidak lagi memaksa di depan karakter; lompat + kamera ke bawah tetap pasang di bawah kaki, sel menembus badan/map/tinggi 32 ditolak, berlaku TTP/POV mode tombol/crosshair.

- 20 Des 2026 malam: ikon control custom pilihan Haru (line-art karakter blocky) dipasang menggantikan emoji tombol Jongkok/Lompat/Punch. Gambar Haru dipotong jadi 3 PNG transparan garis putih di assets/ui/ (ikon-jongkok.png, ikon-lompat.png, ikon-punch.png), lingkaran luar dibuang karena tombol sudah lingkaran transparan gelap; ikon 78% diameter tombol, ukuran/posisi tombol dan handler tidak berubah.
