#!/usr/bin/env python3
"""Buat model Sayap Arutala Putih versi game (GLB ringan, satu berkas).

Sumber design: model Sculta natural yang disetujui Haru 22 Des 2026
(pose perisai di darat + pose terbang terbuka, bulu lembaran melengkung
bervariasi, permata inti cyan bercincin emas). Dua pose Sculta punya
topologi berbeda sehingga tidak bisa langsung jadi morph target; di sini
grid bulu yang sama (rumus generator pratinjau) dibangun ulang sebagai
satu geometri: posisi dasar = pose perisai, morph target "terbang" =
pose terbuka. Hasilnya transisi perisai -> terbuka mulus di game tanpa
ganti model kasar, dan jauh lebih ringan dari GLB Sculta mentah
(86 node / ~14 ribu segitiga / ~465 KB per pose).

Bulu digabung per sisi x segmen (pangkal/tengah/ujung) = 6 mesh sayap
+ alas pangkal punggung + permata + cincin, agar
kepakan bisa bergelombang pangkal ke ujung lewat rotasi segmen di
main.js. Warna bulu memakai vertex color. Alas pangkal
bahu (22 Des 2026, perbaikan tempelan) membungkus punggung dan
menutup sambungan pangkal sayap agar terlihat tumbuh dari punggung,
bukan melayang di belakang bahu.

Sumbu keluaran GLB (Y-up): X bentang sayap, Y atas, Z depan karakter
(sayap di belakang = Z negatif). Origin tengah punggung setinggi bahu.
"""
import json
import math
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "props" / "sayap-arutala-putih.glb"

PUTIH = {
    "penutup1": (1.00, 1.00, 1.00),
    "penutup2": (0.965, 0.975, 1.00),
    "penutup3": (0.92, 0.94, 0.99),
    "sekunder": (0.90, 0.92, 0.98),
    "primer_a": (0.985, 0.985, 1.00),
    "primer_b": (0.845, 0.875, 0.95),
    "alas": (0.80, 0.835, 0.915),
}


def jitter(seed, amp=1.0):
    return amp * math.sin(seed * 12.9898) * math.cos(seed * 4.1414)


def shade(color, f):
    return tuple(min(1.0, c * f) for c in color)


def feather_grid(anchor, y0, angle_deg, length, width, bend_deg=14.0,
                 bow=0.10, twist_deg=9.0, ridge=0.014, sign=1):
    """Grid 8x5 lembaran bulu melengkung (Z-up: x bentang, y belakang, z atas)."""
    stations = [0.0, 0.14, 0.30, 0.48, 0.66, 0.84, 0.94, 1.0]
    spine = []
    x, z = anchor
    prev_u = 0.0
    for u in stations:
        steps = 24
        for k in range(steps):
            uu = prev_u + (u - prev_u) * (k + 0.5) / steps
            th = math.radians(angle_deg + bend_deg * uu ** 1.4)
            ds = length * (u - prev_u) / steps
            x += math.cos(th) * ds
            z += math.sin(th) * ds
        spine.append((x, z))
        prev_u = u
    rows = []
    for (sx, sz), u in zip(spine, stations):
        th = math.radians(angle_deg + bend_deg * u ** 1.4)
        px, pz = -math.sin(th), math.cos(th)
        prof = (0.22 + 0.78 * math.sin(math.pi * min(u * 1.12, 1.0)) ** 0.75)
        prof *= (1.0 - 0.80 * u ** 4.0)
        half = 0.5 * width * max(prof, 0.17)
        twist = math.radians(twist_deg) * u ** 1.3
        row = []
        for v in (-1.0, -0.5, 0.0, 0.5, 1.0):
            asym = 0.80 if v < 0 else 1.0
            off = v * half * asym * math.cos(twist * 0.75)
            fx = sx + px * off
            fz = sz + pz * off
            fy = (y0 + bow * u ** 2
                  + ridge * (1 - v * v) * math.sin(math.pi * min(u * 1.15, 1.0))
                  + v * half * math.sin(twist)
                  - 0.012 * v * v * u)
            row.append((sign * fx, fy, fz))
        if sign < 0:
            row = list(reversed(row))
        rows.append(row)
    return rows


def alas_grid(pose, sign):
    rows = []
    if pose == "perisai":
        for i in range(8):
            u = i / 7
            z = 0.16 - 1.22 * u ** 1.06
            xc = 0.205 + 0.060 * math.sin(math.pi * u) - 0.040 * u ** 2
            hw = 0.200 * (0.58 + 0.50 * math.sin(math.pi * min(u * 1.25, 1.0))) * (1 - 0.42 * u ** 2.4)
            row = []
            for v in (-1.0, -0.5, 0.0, 0.5, 1.0):
                x = xc + v * hw
                y = 0.005 + 0.075 * (1 - v * v) * math.sin(math.pi * min(u * 1.2, 1.0)) \
                    - 0.055 * abs(v) ** 2 + 0.10 * u ** 2.2
                zz = z + 0.035 * v * v * (1 - u)
                row.append((sign * x, y, zz))
            if sign < 0:
                row = list(reversed(row))
            rows.append(row)
    else:
        for i in range(8):
            s = i / 7
            x = 0.07 + 1.16 * s
            z_lead = 0.04 + 0.56 * math.sin(math.pi * (0.10 + 0.60 * s)) - 0.06 * s ** 2
            chord = 0.36 * (1 - 0.50 * s ** 1.6) + 0.04
            sweep = 0.34 * s ** 1.7
            row = []
            for t in (0.0, 0.25, 0.5, 0.75, 1.0):
                zz = z_lead - chord * t + 0.05 * math.sin(math.pi * t) * (1 - s)
                y = -0.055 + sweep + 0.10 * t * (0.4 + 0.6 * s) \
                    + 0.030 * math.sin(math.pi * t)
                row.append((sign * x, y, zz))
            if sign < 0:
                row = list(reversed(row))
            rows.append(row)
    return rows


def wing_specs(pose, seed):
    """(nama, f_posisi 0..1 pangkal->ujung, spec, warna) satu sayap kanan."""
    parts = [("alas", 0.18, "ALAS", PUTIH["alas"])]
    if pose == "perisai":
        for i in range(9):
            f = i / 8
            x = 0.075 + 0.285 * f ** 0.92
            z = -0.24 - 0.26 * math.sin(math.pi * (0.15 + 0.62 * f))
            panjang = (0.70 + 0.16 * math.sin(math.pi * (0.10 + 0.72 * f))
                       + jitter(seed + i * 3.1, 0.045))
            sudut = -95 + 13 * f + jitter(seed + i * 5.7, 2.6)
            bend = 5 + 6 * f + jitter(seed + i * 7.3, 3.0)
            warna = PUTIH["primer_a"] if i % 2 == 0 else PUTIH["primer_b"]
            parts.append((f"primer{i+1}", 0.55 + 0.45 * f,
                          ((x, z), 0.030 + 0.008 * math.sin(i * 2.2), sudut,
                           panjang, 0.245 + jitter(seed + i, 0.016), bend,
                           0.13 + 0.05 * f, 8 + jitter(seed + i * 9.1, 4)),
                          shade(warna, 1 + jitter(seed + i * 2.3, 0.025))))
        for i in range(8):
            f = i / 7
            x = 0.075 + 0.295 * f
            z = -0.02 - 0.24 * math.sin(math.pi * (0.12 + 0.66 * f))
            panjang = 0.57 + 0.09 * math.sin(math.pi * f) + jitter(seed + 40 + i * 3.7, 0.035)
            sudut = -92 + 18 * f + jitter(seed + 40 + i * 5.1, 2.4)
            parts.append((f"sekunder{i+1}", 0.30 + 0.45 * f,
                          ((x, z), 0.058 + 0.007 * math.cos(i * 1.9), sudut,
                           panjang, 0.235 + jitter(seed + 40 + i, 0.016),
                           12 + 9 * f, 0.10 + 0.04 * f,
                           8 + jitter(seed + 40 + i * 8.3, 4)),
                          shade(PUTIH["sekunder"], 1 + jitter(seed + 40 + i * 2.9, 0.02))))
        for baris in (1, 2, 3):
            for i in range(8):
                f = i / 7
                x = 0.065 + 0.30 * f ** 0.95
                z = (0.30 - 0.16 * (baris - 1)
                     - 0.20 * math.sin(math.pi * (0.10 + 0.68 * f))
                     - 0.05 * (baris - 1) * f)
                panjang = 0.30 + 0.04 * (baris - 1) + 0.05 * math.sin(math.pi * f) \
                    + jitter(seed + baris * 60 + i * 3.3, 0.028)
                sudut = -89 + 22 * f + 3 * (baris - 1) + jitter(seed + baris * 60 + i * 4.9, 2.8)
                parts.append((f"penutup{baris}_{i+1}", 0.08 + 0.80 * f,
                              ((x, z), 0.082 + 0.020 * (baris - 1) + 0.006 * math.sin(i * 2.6 + baris),
                               sudut, panjang, 0.205 + jitter(seed + baris * 60 + i, 0.015),
                               14 + 8 * f, 0.075 + 0.03 * f,
                               7 + jitter(seed + baris * 60 + i * 7.7, 4)),
                              shade(PUTIH[f"penutup{baris}"],
                                    1 + jitter(seed + baris * 60 + i * 2.1, 0.018))))
    else:
        for i in range(9):
            f = i / 8
            x = 0.56 + 0.52 * f ** 1.05
            z = 0.00 + 0.42 * math.sin(math.pi * (0.16 + 0.56 * f))
            y = 0.10 + 0.24 * f ** 1.6
            panjang = 0.50 + 0.24 * math.sin(math.pi * (0.08 + 0.78 * f)) \
                + jitter(seed + 100 + i * 3.1, 0.04)
            sudut = -52 + 60 * f + jitter(seed + 100 + i * 5.7, 2.6)
            bend = 8 + 11 * f + jitter(seed + 100 + i * 7.3, 3.0)
            warna = PUTIH["primer_a"] if i % 2 == 0 else PUTIH["primer_b"]
            parts.append((f"primer{i+1}", 0.55 + 0.45 * f,
                          ((x, z), y, sudut, panjang,
                           0.245 + jitter(seed + 100 + i, 0.016), bend,
                           0.16 + 0.10 * f, 9 + jitter(seed + 100 + i * 9.1, 4)),
                          shade(warna, 1 + jitter(seed + 100 + i * 2.3, 0.025))))
        for i in range(8):
            f = i / 7
            x = 0.18 + 0.46 * f
            z = 0.06 + 0.26 * math.sin(math.pi * (0.15 + 0.55 * f))
            y = 0.05 + 0.10 * f
            panjang = 0.54 + 0.10 * math.sin(math.pi * (0.15 + 0.7 * f)) \
                + jitter(seed + 140 + i * 3.7, 0.035)
            sudut = -74 + 30 * f + jitter(seed + 140 + i * 5.1, 2.4)
            parts.append((f"sekunder{i+1}", 0.30 + 0.45 * f,
                          ((x, z), y, sudut, panjang,
                           0.245 + jitter(seed + 140 + i, 0.016),
                           12 + 8 * f, 0.13 + 0.05 * f,
                           8 + jitter(seed + 140 + i * 8.3, 4)),
                          shade(PUTIH["sekunder"], 1 + jitter(seed + 140 + i * 2.9, 0.02))))
        for baris in (1, 2, 3):
            for i in range(8):
                f = i / 7
                x = 0.09 + 0.96 * f ** 1.02
                z = (0.14 + 0.42 * math.sin(math.pi * (0.10 + 0.60 * f))
                     - 0.15 * (baris - 1) - 0.06 * (baris - 1) * f)
                y = 0.03 + 0.26 * f ** 1.7 + 0.02 * (baris - 1)
                panjang = 0.36 + 0.05 * (baris - 1) + 0.04 * math.sin(math.pi * f) \
                    + jitter(seed + 200 + baris * 60 + i * 3.3, 0.028)
                sudut = -62 + 44 * f + 3 * (baris - 1) + jitter(seed + 200 + baris * 60 + i * 4.9, 2.8)
                parts.append((f"penutup{baris}_{i+1}", 0.08 + 0.80 * f,
                              ((x, z), y, sudut, panjang,
                               0.210 + jitter(seed + 200 + baris * 60 + i, 0.015),
                               13 + 9 * f, 0.10 + 0.06 * f,
                               7 + jitter(seed + 200 + baris * 60 + i * 7.7, 4)),
                              shade(PUTIH[f"penutup{baris}"],
                                    1 + jitter(seed + 200 + baris * 60 + i * 2.1, 0.018))))
    return parts


def grid_of(spec, pose, sign):
    if spec == "ALAS":
        return alas_grid(pose, sign)
    anchor, y0, sudut, panjang, lebar, bend, bow, twist = spec
    return feather_grid(anchor, y0, sudut, panjang, lebar,
                        bend_deg=bend, bow=bow, twist_deg=twist, sign=sign)


def ke_glb(p):
    """Z-up generator (x, y belakang, z atas) -> GLB Y-up (x, z, -y)."""
    return (p[0], p[2], -p[1])


# Segmen kepakan: pivot di pose terbang agar rotasi kepak natural.
PIVOT = {0: (0.10, 0.02, -0.04), 1: (0.55, 0.22, -0.14), 2: (1.02, 0.30, -0.28)}


def segmen_dari_f(f):
    return 0 if f < 0.38 else (1 if f < 0.72 else 2)


def bangun_segmen():
    """Kembalikan dict nama -> {pos, pos_morph, warna, indeks, pivot}."""
    segmen = {}
    for side, sign, seed in (("kanan", 1, 11.0), ("kiri", -1, 47.0)):
        perisai = wing_specs("perisai", seed)
        terbang = wing_specs("terbang", seed)
        assert [p[0] for p in perisai] == [p[0] for p in terbang]
        for (nama, f, spec_p, warna), (_, _, spec_t, _) in zip(perisai, terbang):
            seg = segmen_dari_f(f)
            kunci = f"sayap_{side}_seg{seg}"
            pivot = (sign * PIVOT[seg][0], PIVOT[seg][1], PIVOT[seg][2])
            data = segmen.setdefault(kunci, {
                "pos": [], "morph": [], "warna": [], "indeks": [], "pivot": pivot})
            grid_p = grid_of(spec_p, "perisai", sign)
            grid_t = grid_of(spec_t, "terbang", sign)
            dasar = len(data["pos"])
            for baris_p, baris_t in zip(grid_p, grid_t):
                for p, t in zip(baris_p, baris_t):
                    gp, gt = ke_glb(p), ke_glb(t)
                    data["pos"].append(tuple(gp[i] - pivot[i] for i in range(3)))
                    data["morph"].append(tuple(gt[i] - pivot[i] for i in range(3)))
                    data["warna"].append(warna)
            n_baris, n_kolom = len(grid_p), len(grid_p[0])
            for r in range(n_baris - 1):
                for c in range(n_kolom - 1):
                    a = dasar + r * n_kolom + c
                    b, d = a + 1, a + n_kolom
                    e = d + 1
                    data["indeks"] += [a, d, b, b, d, e]
    return segmen


def normal_dari(pos, indeks):
    n = [[0.0, 0.0, 0.0] for _ in pos]
    for i in range(0, len(indeks), 3):
        a, b, c = (pos[indeks[i + k]] for k in range(3))
        u = [b[k] - a[k] for k in range(3)]
        v = [c[k] - a[k] for k in range(3)]
        cr = (u[1] * v[2] - u[2] * v[1],
              u[2] * v[0] - u[0] * v[2],
              u[0] * v[1] - u[1] * v[0])
        for k in range(3):
            for j in range(3):
                n[indeks[i + k]][j] += cr[j]
    hasil = []
    for x, y, z in n:
        panjang = math.sqrt(x * x + y * y + z * z) or 1.0
        hasil.append((x / panjang, y / panjang, z / panjang))
    return hasil


def bola(r, pusat, skala, seg=14, ring=10):
    pos, indeks = [], []
    for i in range(ring + 1):
        phi = math.pi * i / ring
        for j in range(seg + 1):
            th = 2 * math.pi * j / seg
            pos.append((pusat[0] + r * skala[0] * math.sin(phi) * math.cos(th),
                        pusat[1] + r * skala[1] * math.cos(phi),
                        pusat[2] + r * skala[2] * math.sin(phi) * math.sin(th)))
    for i in range(ring):
        for j in range(seg):
            a = i * (seg + 1) + j
            b, d, e = a + 1, a + seg + 1, a + seg + 2
            indeks += [a, d, b, b, d, e]
    return pos, indeks


def torus(r_besar, r_kecil, pusat, seg=24, ring=8):
    # Cincin tegak menghadap belakang (bidang XY), sumbu Z.
    pos, indeks = [], []
    for i in range(seg + 1):
        th = 2 * math.pi * i / seg
        for j in range(ring + 1):
            phi = 2 * math.pi * j / ring
            rr = r_besar + r_kecil * math.cos(phi)
            pos.append((pusat[0] + rr * math.cos(th),
                        pusat[1] + rr * math.sin(th),
                        pusat[2] + r_kecil * math.sin(phi)))
    for i in range(seg):
        for j in range(ring):
            a = i * (ring + 1) + j
            b, d, e = a + 1, a + ring + 1, a + ring + 2
            indeks += [a, d, b, b, d, e]
    return pos, indeks


def tulis_glb(segmen):
    buffer = bytearray()
    views, accessors = [], []

    def tambah(data_bytes, target=None):
        while len(buffer) % 4:
            buffer.append(0)
        offset = len(buffer)
        buffer.extend(data_bytes)
        view = {"buffer": 0, "byteOffset": offset, "byteLength": len(data_bytes)}
        if target:
            view["target"] = target
        views.append(view)
        return len(views) - 1

    def accessor_vec3(titik):
        mentah = b"".join(struct.pack("<3f", *p) for p in titik)
        acc = {"bufferView": tambah(mentah, 34962), "componentType": 5126,
               "count": len(titik), "type": "VEC3",
               "min": [min(p[i] for p in titik) for i in range(3)],
               "max": [max(p[i] for p in titik) for i in range(3)]}
        accessors.append(acc)
        return len(accessors) - 1

    def accessor_warna(warna):
        mentah = b"".join(struct.pack("<3f", *w) for w in warna)
        accessors.append({"bufferView": tambah(mentah, 34962),
                          "componentType": 5126, "count": len(warna),
                          "type": "VEC3"})
        return len(accessors) - 1

    def accessor_indeks(indeks):
        mentah = b"".join(struct.pack("<I", i) for i in indeks)
        accessors.append({"bufferView": tambah(mentah, 34963),
                          "componentType": 5125, "count": len(indeks),
                          "type": "SCALAR"})
        return len(accessors) - 1

    materials = [
        {"name": "bulu_arutala", "doubleSided": True,
         "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1],
                                  "metallicFactor": 0.0, "roughnessFactor": 0.85}},
        {"name": "inti_arutala",
         "emissiveFactor": [0.10, 0.55, 0.80],
         "pbrMetallicRoughness": {"baseColorFactor": [0.35, 0.90, 1.0, 1],
                                  "metallicFactor": 0.0, "roughnessFactor": 0.2}},
        {"name": "aksen_emas",
         "pbrMetallicRoughness": {"baseColorFactor": [0.92, 0.72, 0.30, 1],
                                  "metallicFactor": 0.85, "roughnessFactor": 0.3}},
    ]
    meshes, nodes = [], []

    def tambah_mesh(nama, pos, indeks, material, morph=None, warna=None, pivot=(0, 0, 0)):
        prim = {"attributes": {"POSITION": accessor_vec3(pos),
                               "NORMAL": accessor_vec3(normal_dari(pos, indeks))},
                "indices": accessor_indeks(indeks), "material": material}
        if warna:
            prim["attributes"]["COLOR_0"] = accessor_warna(warna)
        mesh = {"name": nama, "primitives": [prim]}
        if morph:
            # Morph target glTF = selisih terhadap posisi dasar.
            delta = [tuple(m[i] - p[i] for i in range(3)) for m, p in zip(morph, pos)]
            n_dasar = normal_dari(pos, indeks)
            n_morph = normal_dari(morph, indeks)
            delta_n = [tuple(m[i] - p[i] for i in range(3))
                       for m, p in zip(n_morph, n_dasar)]
            prim["targets"] = [{"POSITION": accessor_vec3(delta),
                                "NORMAL": accessor_vec3(delta_n)}]
            mesh["weights"] = [0.0]
            mesh["extras"] = {"targetNames": ["terbang"]}
        meshes.append(mesh)
        nodes.append({"name": nama, "mesh": len(meshes) - 1,
                      "translation": list(pivot)})

    for nama in sorted(segmen):
        d = segmen[nama]
        tambah_mesh(nama, d["pos"], d["indeks"], 0,
                    morph=d["morph"], warna=d["warna"], pivot=d["pivot"])
    # Alas pangkal punggung: cangkang melengkung membungkus punggung.
    # Tengahnya menonjol ke belakang (z=-0,17), tepinya melengkung ke
    # depan masuk ke sisi torso (z=-0,01 di x=+-0,30), jadi tidak ada
    # celah visual antara sayap dan badan dari belakang/samping/atas.
    # Statis di kedua pose: pangkal selalu menempel, yang bergerak
    # hanya segmen bulu di luarnya.
    pos, warna, idx = [], [], []
    baris, kolom = 9, 9
    for r in range(baris):
        u = r / (baris - 1)               # 0 atas (bahu) -> 1 bawah
        y = 0.04 - 0.64 * u ** 1.05
        hw = 0.27 * (0.82 + 0.18 * math.sin(math.pi * min(u * 1.3, 1.0))) \
            * (1 - 0.45 * u ** 2)
        for c in range(kolom):
            v = c / (kolom - 1) * 2 - 1   # -1 kiri -> 1 kanan
            x = v * hw
            z = -0.17 + 0.16 * abs(v) ** 2.2 \
                + 0.03 * math.sin(math.pi * u) * (1 - v * v) \
                - 0.02 * u ** 2
            pos.append((x, y, z))
            warna.append(shade(PUTIH["alas"], 1.00 - 0.12 * u
                               - 0.05 * abs(v)))
    for r in range(baris - 1):
        for c in range(kolom - 1):
            a = r * kolom + c
            b, d, e = a + 1, a + kolom, a + kolom + 1
            idx += [a, d, b, b, d, e]
    tambah_mesh("pangkal_punggung", pos, idx, 0, warna=warna)
    # (Gundukan bahu ellipsoid pernah dicoba lalu dicopot: dari
    # belakang terlihat seperti dua bola, alas pangkal saja cukup.)
    # Permata + cincin di tengah punggung, menonjol dari alas pangkal
    # (z=-0,20, di belakang permukaan alas z=-0,17) agar tetap terlihat.
    pos, idx = bola(0.045, (0, -0.16, -0.20), (0.85, 1.30, 0.55))
    tambah_mesh("rangka_tengah_permata", pos, idx, 1)
    pos, idx = torus(0.060, 0.012, (0, -0.16, -0.195))
    tambah_mesh("rangka_tengah_cincin_emas", pos, idx, 2)

    gltf = {
        "asset": {"version": "2.0", "generator": "buat-sayap-arutala-game.py"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "accessors": accessors, "bufferViews": views,
        "buffers": [{"byteLength": len(buffer)}],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode()
    while len(json_bytes) % 4:
        json_bytes += b" "
    while len(buffer) % 4:
        buffer.append(0)
    total = 12 + 8 + len(json_bytes) + 8 + len(buffer)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total))
        fh.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        fh.write(json_bytes)
        fh.write(struct.pack("<II", len(buffer), 0x004E4942))
        fh.write(buffer)
    tris = sum(len(d["indeks"]) // 3 for d in segmen.values())
    print(f"tertulis {OUT} ({total} byte, {len(nodes)} node, "
          f"sayap {tris} segitiga + permata/cincin)")


if __name__ == "__main__":
    tulis_glb(bangun_segmen())
