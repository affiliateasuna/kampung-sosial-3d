# Catatan perbaikan dari Haru (20 Des 2026)

1. Pose jongkok aneh dan badan nembus ke tanah (screenshot Haru 20.27 WIB, FPS 119).
2. Setiap keyboard mau muncul atau hilang ada black screen seperti glitch; perbaiki.
3. Kamera third-person (TTP, bukan POV) tidak bisa gerak bebas 360 derajat; Haru mau geser kamera tak terbatas saat TTP.
4. Suara punch/break/place block sesuai jenis bloknya: batu suara batu, tanah suara tanah, kayu suara kayu, untuk dipukul, dihancurkan, dan dipasang.
5. Tekstur/model karakter diperbaiki: baju terlihat 3D sungguhan seperti memakai baju, ada ketebalan/lapisan di atas badan, bukan kulit yang cuma diberi warna.
6. Mata karakter muncul di baju (dada), kepala polos (screenshot Haru 20.42 WIB): pivot mata player dibuat setelah grup jongkok sehingga posisi mata bergeser turun ke dada. Diperbaiki urutan + pivot mengikuti parent.
7. Suara punch dihapus (ayunan + pukul blok player/NPC); suara hancur + pasang per bahan tetap.
8. Hologram blok transparan di tile tujuan pasang mengikuti arah kamera.
9. Pasang blok bebas di tile mana pun mengikuti arah kamera (tanah kosong/blok), tidak lagi memaksa di depan karakter; jangkauan 7,5 blok dari mata.
