# 70 Update Kampung Sosial 3D — 19 Desember 2026, 22.30 WIB

Paket besar untuk Haru sepulang remedial: otak Muse asli, dunia hidup,
warga bernama, blok baru, dan banyak hal kecil yang bikin kampung terasa
hidup. Semua di bawah terpasang di game dan terverifikasi live, bukan janji.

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
