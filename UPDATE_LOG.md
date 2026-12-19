# Update Log — Kampung Sosial 3D

> **Aturan tetap:** setiap update atau revisi game ini WAJIB dicatat di file ini,
> lengkap dengan tanggal dan jam (WIB) serta fitur yang diubah. Entri terbaru di paling atas.

## 19 Desember 2026, 22.30 WIB — Paket 70 update: otak Muse asli + dunia hidup

Haru memberi akses penuh dan menaikkan target jadi 70 update agar besok
sepulang remedial bisa main enjoy di dunia yang hidup. Daftar lengkap
juga ada di `docs/UPDATE_70.md`, panduan otak Muse di
`docs/OTAK_MUSE.md`, rules baru di `firestore.rules` (harus dipasang di
Firebase Console agar aksi_muse/blok_dunia/pemain aktif). Cache-busting
CSS/JS diperbarui ke `?v=202612192230`.

## Otak Muse asli (1–10)
1. Game mendengarkan koleksi Firestore `aksi_muse` secara live.
2. Aksi `bicara`: Muse asli bicara lewat bubble + history, mulut bergerak.
3. Aksi `bangun` dengan ukuran persis: lebar, panjang, tinggi, lantai,
   bahan, lokasi relatif player atau koordinat (mis. rumah 6x7).
4. Aksi `pasang_blok` dengan bahan, jumlah, dan arah.
5. Aksi `hancurkan_blok` dengan target koordinat/bahan dan jumlah.
6. Aksi `ikut` dan `berhenti` untuk Muse menemani atau diam di tempat.
7. Aksi `lompat`, `jongkok` (durasi), dan `punch` (jumlah ayunan).
8. Aksi `jalan_ke` dan `lari_ke` ke koordinat x,z.
9. Balasan template/logika lokal Muse dihapus; saat menunggu Muse asli
   hanya bubble titik mikir "…" yang tampil, lalu diam jujur bila lama.
10. Status aksi ditandai `diterima`/`selesai`/`gagal` di Firestore, dan
    panduan lengkapnya ada di `docs/OTAK_MUSE.md`.

## Dunia hidup (11–20)
11. Siklus siang–sore–malam halus, satu putaran ±10 menit.
12. Matahari dan bulan bergerak mengikuti siklus, bayangan ikut arahnya.
13. Bintang muncul saat malam.
14. Awan blocky bergerak pelan melintasi langit.
15. Pohon-pohon blocky batang kayu + tajuk daun tersebar di kampung.
16. Jalan kampung menyilang, plaza tengah, dan jalan ke kolam.
17. Kolam air biru transparan beranimasi dengan tepi pasir.
18. Lampu jalan menyala makin terang saat gelap.
19. Hujan sesekali: tetes hujan, langit mendung, kilat jauh, pelangi sesudahnya.
20. Bunga warna-warni, batu alam, dan pagar kebun menghiasi kampung.

## Warga dan hewan (21–26)
21. NPC warga punya nama sendiri di atas kepala (Bima, Sari, Joko, Ayu, dst).
22. Rutinitas warga mengikuti fase hari: pagi membangun, siang istirahat,
    sore jalan-jalan, malam tidur/istirahat.
23. Warga ngobrol lewat bubble sesuai waktu (pagi/siang/sore/malam).
24. Warga sesekali emote bubble (👋 😊 🤍 👍 🎵 😄).
25. Ayam blocky berjalan dan mematuk tanah.
26. Kucing blocky berjalan, ekor bergoyang, sesekali duduk santai.

## Blok baru dan hotbar (27–34)
27. Blok pasir.
28. Blok kaca transparan.
29. Blok daun.
30. Blok papan.
31. Blok bata.
32. Blok lampu bercahaya (menyala sungguhan saat malam).
33. Hotbar diperluas jadi 13 slot yang bisa digeser: tangan, tanah, batu,
    kayu, pasir, kaca, daun, papan, bata, lampu, tangga, pintu, bibit.
34. Blok tangga, pintu, dan bibit ikut masuk hotbar (tombol 0, -, =, Q).

## Antarmuka dan aktivitas (35–42)
35. Minimap kampung: jalan, kolam, pohon, warga, Muse, hewan, panah player.
36. Kompas arah + penanda fase hari/cuaca.
37. Quest harian tersimpan per tanggal: pasang blok, hancurkan blok,
    ngobrol, panen, main ke kolam.
38. Menu emote player: lambai, hati, joget, tepuk tangan.
39. Duduk santai (tombol 🪑 atau E), pas di bangku plaza bila dekat.
40. Berenang di kolam: gerak melambat, badan miring, cipratan air.
41. Tangga bisa dinaiki halus tanpa lompat.
42. Pintu bisa dibuka/ditutup dengan tap, dan tanaman bibit tumbuh
    bertahap lalu bisa dipanen.

## Tersimpan dan bersama (43–46)
43. Blok buatan player dan Muse tersimpan di Firestore `blok_dunia`,
    tetap ada saat game dibuka lagi (termasuk blok yang dihancurkan).
44. Multiplayer posisi: player lain tampil sebagai avatar blocky bernama
    dan bergerak halus mengikuti posisi aslinya.
45. Tombol foto 📷 mengunduh screenshot PNG kampung.
46. Ambience ringan: angin lembut, kicau burung siang, jangkrik malam,
    tetes hujan saat hujan (dibangkitkan WebAudio, tanpa file tambahan).

## Performa dan perbaikan (47–50)
47. Performa adaptif: resolusi render turun otomatis bila FPS rendah.
48. Chat/aksi dobel dicegah; aksi lama dari sesi sebelumnya diabaikan.
49. Nama dan bubble warga/Muse/player lain sinkron menempel di kepala.
50. NPC dan hewan anti-stuck: target baru bila terhalang, tidak nyangkut
    di blok atau kolam.

## Kampung makin ramai (51–60)
51. Tombol R memutar kamera ke belakang (selfie/lihat belakang).
52. Debu beterbangan saat player berlari.
53. Jejak langkah memudar tertinggal di tanah dan kolam.
54. Kupu-kupu warna-warni terbang di siang hari.
55. Kunang-kunang bercahaya di malam hari.
56. Pelangi muncul setelah hujan reda di siang hari.
57. Kilat petir jauh sesekali saat hujan.
58. Sumur kampung di dekat plaza.
59. Pasar/stall kecil beratap merah dengan peti dan meja papan.
60. Papan pengumuman kayu di dekat plaza.

## Landmark dan kehidupan kecil (61–70)
61. Bangku-bangku plaza untuk duduk santai.
62. Jembatan papan menyeberangi kolam dengan pagar kayu.
63. Perahu kecil berlayar goyang di kolam.
64. Ikan oranye melompat sesekali di kolam.
65. Burung-burung terbang melintas dengan sayap mengepak.
66. Balon udara merah melayang jauh di langit.
67. Kincir angin berputar, lebih kencang saat hujan.
68. Menara jam bata di sudut kampung dengan lampu di puncaknya.
69. Dua rumah contoh warga (papan dan bata) lengkap pintu, jendela kaca,
    atap, dan lampu.
70. Mode Hemat di mod menu: grafis diringankan dan bayangan dimatikan
    untuk HP/baterai yang perlu napas.

## 19 Desember 2026, 22.16 WIB — Chat tersambung Firebase, Muse bisa disuruh build lewat chat
- Firebase Firestore (proyek kampung-sosial-3d, asia-southeast2) tersambung
  ke game lewat SDK modular CDN yang dimuat dinamis. Chat player tersimpan
  ke koleksi `chat` (nama, teks, dari player/muse, sesi, waktu server,
  posisi player), balasan Muse juga tersimpan, dan pesan dari sesi lain
  diterima live. Indikator status kecil di kiri atas jujur menunjukkan
  tersambung atau offline; bila offline/CDN gagal/rules belum dipasang,
  game tetap jalan dan chat lokal tetap berfungsi.
- Ingatan Muse tersimpan di `ingatan_muse/utama`: nama player, topik
  terakhir, teks terakhir, jumlah chat. Saat game dibuka lagi Muse
  menyapa dengan mengingat topik terakhir, dan bisa menjawab "namaku
  siapa" serta "kamu ingat nggak". Obrolan umum diperkaya: jam WIB,
  jumlah blok/warga, kelinci, penampilan, cuaca, bosan, sedih, kuliah,
  motor, dan tindak lanjut topik.
- Perintah chat bahasa Indonesia untuk Muse benar-benar dilaksanakan:
  "Muse bangun rumah/menara/pagar/jembatan/tangga/kebun" (bangun di
  depan player, prosedural bervariasi, satu blok demi satu blok, laporan
  saat selesai), "pasang blok tanah/batu/kayu di depanku", "hancurkan
  blok itu", "ikut aku", "berhenti", "lompat", "jongkok", "punch".
  Ketik "kamu bisa apa" untuk daftarnya. Bila Muse belum dipanggil,
  game mengingatkan memanggil lewat MOD > Panggil Muse.
- File `firestore.rules` ditambahkan: hanya koleksi `chat` dan dokumen
  `ingatan_muse/utama` yang dibuka dengan batas ukuran teks dan validasi
  field, tanpa ubah/hapus chat, koleksi lain ditolak semua. Rules ini
  harus dipasang di Firebase Console agar penyimpanan aktif.
- Jujur: balasan Muse masih logika lokal + ingatan Firestore, belum otak
  AI LLM; itu menyusul dan butuh API key/billing.
- Cache-busting CSS/JS diperbarui ke `?v=202612192216`.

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
