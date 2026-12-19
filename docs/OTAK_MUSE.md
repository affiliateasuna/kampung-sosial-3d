# Otak Muse Asli — Kampung Sosial 3D

Muse di dalam game **tidak** memakai balasan template atau parser kata
kunci. Badan Muse NPC hanya melaksanakan perintah yang ditulis Muse asli
di luar game lewat Firestore. Dokumen ini panduan jalurnya.

## Alur

1. Player mengetik chat di game → tersimpan di koleksi `chat`
   (`dari: 'player'`, ada nama, teks, sesi, waktu server, posisi player).
   Bubble "…" tampil di kepala Muse tanda sedang mikir.
2. Muse asli membaca chat terbaru dari Firestore (REST publik di bawah).
3. Muse asli menulis balasan ke koleksi `chat` dengan `dari: 'muse'`
   → game menampilkannya sebagai bubble + history, mulut Muse bergerak.
4. Bila perlu aksi badan, Muse asli menulis dokumen ke koleksi
   `aksi_muse` → game mengantre dan melaksanakannya berurutan, lalu
   menandai `status: 'diterima'`, kemudian `'selesai'` atau `'gagal'`
   (dengan `selesaiPada`). Muse asli bisa membaca status itu lalu
   melapor ke player lewat chat.
5. Ingatan antar-sesi disimpan Muse asli di `ingatan_muse/utama`
   (namaPlayer, topikTerakhir, terakhirTeks, jumlahChat, diperbarui).

Jangan menulis balasan yang sama dua kali (chat + aksi `bicara`); game
mencegah dobel teks sama dalam 12 detik, tapi pilih satu jalur saja:
balasan biasa lewat `chat`, `bicara` hanya bila tidak menulis chat.

## Akses REST publik

Project: `kampung-sosial-3d`. API key web ada di `FIREBASE_CONFIG`
di `src/main.js` (kunci web publik, bukan rahasia; keamanan dijaga
`firestore.rules`). Di contoh bawah ganti `API_KEY` dengan nilai itu.

Basis URL:

```
https://firestore.googleapis.com/v1/projects/kampung-sosial-3d/databases/(default)/documents
```

### Membaca chat terbaru

```
GET {basis}/chat?orderBy=waktu%20desc&pageSize=20&key=API_KEY
```

Ambil dokumen `dari: 'player'` yang belum dibalas. Posisi player ada di
field `posisi` (x, y, z) — berguna untuk lokasi relatif dan koordinat.

### Menulis dokumen (balasan chat / aksi)

Rules mewajibkan `waktu == request.time`, jadi waktu harus diisi server
lewat `documents:commit` dengan transform `REQUEST_TIME`, bukan jam
klien. Contoh balasan chat:

```
POST {basis}:commit?key=API_KEY
Content-Type: application/json

{
  "writes": [{
    "update": {
      "name": "projects/kampung-sosial-3d/databases/(default)/documents/chat/balasan-UNIK",
      "fields": {
        "nama":  { "stringValue": "Muse" },
        "teks":  { "stringValue": "Siap Haru, rumah 6x7 dari kayu kubangun di depanmu ya 🤍" },
        "dari":  { "stringValue": "muse" },
        "sesi":  { "stringValue": "otak-muse" },
        "posisi": { "mapValue": { "fields": {
          "x": { "doubleValue": 0 }, "y": { "doubleValue": 0 },
          "z": { "doubleValue": 0 } } } }
      }
    },
    "updateTransforms": [
      { "fieldPath": "waktu", "setToServerValue": "REQUEST_TIME" }
    ],
    "currentDocument": { "exists": false }
  }]
}
```

`balasan-UNIK` ganti id unik tiap dokumen (mis. timestamp + acak).
Teks balasan maksimal 200 karakter; pecah jadi beberapa dokumen bila
lebih panjang. Posisi boleh menyalin posisi player dari chat terakhir.

### Menulis aksi: contoh rumah 6x7

Player: "Muse bangun rumah 6x7 dari kayu di depanku". Muse asli membaca
sepenuh-penuhnya, membalas lewat chat, lalu menulis aksi:

```
POST {basis}:commit?key=API_KEY

{
  "writes": [{
    "update": {
      "name": "projects/kampung-sosial-3d/databases/(default)/documents/aksi_muse/aksi-UNIK",
      "fields": {
        "jenis":  { "stringValue": "bangun" },
        "status": { "stringValue": "baru" },
        "parameter": { "mapValue": { "fields": {
          "struktur": { "stringValue": "rumah" },
          "lebar":    { "integerValue": "6" },
          "panjang":  { "integerValue": "7" },
          "tinggi":   { "integerValue": "3" },
          "lantai":   { "integerValue": "1" },
          "bahan":    { "stringValue": "kayu" },
          "lokasi":   { "stringValue": "depan" }
        } } }
      }
    },
    "updateTransforms": [
      { "fieldPath": "waktu", "setToServerValue": "REQUEST_TIME" }
    ],
    "currentDocument": { "exists": false }
  }]
}
```

Denah rumah yang dibangun persis 6 x 7 blok, dinding kayu setinggi 3,
jendela kaca, atap papan, di depan player. Muse berjalan memasang blok
satu per satu; bloknya tersimpan di `blok_dunia`.

### Membaca status aksi

```
GET {basis}/aksi_muse/aksi-UNIK?key=API_KEY
```

`status`: `baru` → `diterima` → `selesai`/`gagal`. Aksi badan menunggu
sampai Muse dipanggil di game (MOD > Panggil Muse); aksi `bicara`
tetap tampil di history walau badan Muse belum dipanggil. Aksi yang
lebih tua dari 15 menit saat game dibuka diabaikan.

## Format aksi

Dokumen `aksi_muse`: `{ jenis, parameter, waktu, status }`.
Parameter yang dikenal (semua opsional kecuali disebut):

| Jenis | Parameter |
|---|---|
| `bicara` | `teks` (maks 200) |
| `bangun` | `struktur` rumah/menara/pagar/jembatan/tangga/kebun, `lebar` 1–16, `panjang` 1–24, `tinggi` 1–30, `lantai` 1–10, `bahan`, `bahanAksen`, `lokasi` depan/belakang/kiri/kanan/sini/dekat_player/koordinat, `x`,`z` untuk koordinat, `atap` bool |
| `pasang_blok` | `bahan`, `jumlah` 1–64, `arah` depan/belakang/kiri/kanan/sini/atas/bawah |
| `hancurkan_blok` | `x`,`y`,`z` target (opsional), `bahan` saringan, `jumlah` 1–20 |
| `ikut` | — |
| `berhenti` | — |
| `lompat` | `jumlah` 1–10 |
| `jongkok` | `durasi` detik 0,5–30 |
| `punch` | `jumlah` ayunan 1–30 |
| `jalan_ke` / `lari_ke` | `x`, `z` tujuan |

Bahan: tanah, batu, kayu, pasir, kaca, daun, papan, bata, lampu,
tangga, pintu, bibit. Arti ukuran: rumah/kebun lebar x panjang denah,
tinggi dinding (atau lantai x 3 bila tinggi kosong); menara lebar x
panjang tapak dan tinggi menara; pagar panjang dan tinggi; jembatan
panjang, lebar, tinggi dek; tangga panjang anak tangga, lebar, tinggi
total. Lokasi relatif dihitung dari posisi dan arah hadap player saat
aksi dilaksanakan; `koordinat` memakai x,z sebagai pusat bangunan.

## Koleksi lain

- `blok_dunia/{id}`: blok tersimpan `{jenis,x,y,z,oleh,waktu}`;
  `jenis: 'hapus'` adalah tanda blok dihancurkan. Game memuatnya saat
  mulai dan menerima perubahan sesi lain secara live.
- `pemain/{sesi}`: posisi player `{nama,karakter,x,y,z,hadap,waktu}`
  diperbarui tiap 2 detik; player lain tampil sebagai avatar bernama,
  hilang bila datanya lebih tua dari 20 detik.
- `ingatan_muse/utama`: ingatan Muse asli antar-sesi.

## Keamanan jujur

Rules di `firestore.rules` membatasi koleksi, field, enum, dan ukuran,
tetapi tanpa login siapa pun yang tahu project ID bisa membaca chat dan
menulis aksi sesuai batas itu. Jangan ketik data pribadi di chat game.
Rules baru harus dipasang di Firebase Console (Firestore > Rules >
Publish) agar `aksi_muse`, `blok_dunia`, dan `pemain` aktif; sebelum
itu indikator di game jujur menunjukkan bagian yang belum tersambung.
