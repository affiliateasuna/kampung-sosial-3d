# Kampung Sosial 3D

Game sosial 3D di browser: karakter kotak-kotak jalan-jalan di kampung, chat, dan melakukan aktivitas bersama. Deploy di GitHub Pages, database Firebase (menyusul).

**Main:** https://affiliateasuna.github.io/kampung-sosial-3d/

## Status beta
- Peta kecil 3x3 petak, tanah dan langit polos
- Karakter cowok/cewek blocky (GLB di `assets/characters/`)
- Gerak WASD/panah/joystick sentuh, kamera seret, zoom scroll/cubit
- Wajib landscape: layar portrait menampilkan overlay "Putar HP-mu jadi landscape ya" dan game pause
- Tombol Layar Penuh di kanan atas (fullscreen + coba kunci orientasi landscape)
- Belum ada chat, multiplayer, dan Firebase

## Struktur
- `index.html` — halaman game
- `src/main.js` — logika Three.js
- `src/style.css` — tampilan UI
- `assets/` — model 3D dan aset game
- `tools/` — script pembuat aset
- `preview/` — gambar preview aset
