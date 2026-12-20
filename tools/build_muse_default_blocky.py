#!/usr/bin/env python3
"""
Karakter Muse blocky (kotak-kotak gaya Minecraft) untuk Kampung Sosial 3D.
Disetujui Haru 19 Des 2026: cewek rambut panjang abu terang, dress putih,
ikat leher hitam model tattoo bersilang, tato kecil lengan kanan
"@madebysyarief", membawa boneka kelinci hitam kecil, kulit cerah natural.
Dada membulat natural terintegrasi ke permukaan depan torso dress putih
(bukan bola tempelan): tonjolan lebar landai, transisi lembut ke dada atas
dan perut, sopan proporsional. Lengan dan kaki sekitar 15-20% lebih
ramping daripada karakter cowok, tetap proporsional. Sisanya kotak-kotak.
Output: GLB statis (origin di tanah tengah kaki, tinggi 1.8 unit),
preview contact sheet 8 sudut, dan turntable 360 MP4.
Ubah warna/ukuran di bagian PARTS lalu jalankan ulang script ini.
"""
import json, math, struct, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path.home() / "workspace/kampung-sosial-3d"
GLB_PATH = ROOT / "assets/characters/muse_default_blocky.glb"
SHEET_PATH = ROOT / "preview/muse_default_blocky.png"
VIDEO_PATH = ROOT / "preview/muse_default_blocky_360.mp4"

# Warna (sRGB 0-255)
SKIN = (232, 183, 150)     # cerah natural
SKIN_DARK = (198, 145, 112)
HAIR = (205, 210, 220)     # rambut abu terang
HAIR_DARK = (165, 172, 185) # bayangan rambut abu
BLACK = (24, 22, 28)       # ikat leher + kelinci hitam
BUNNY_EYE = (245, 245, 250)
PINK = (248, 248, 250)     # dress putih
DRESS_SHADE = (226, 228, 236) # lipatan/hem dress
CREAM = (238, 240, 246)    # lapisan dress putih
RED = (32, 30, 38)         # sepatu hitam
WHITE = (245, 245, 245)
DARK = (34, 28, 26)        # mata/mulut
IRIS = (92, 58, 82)        # iris cokelat-ungu lembut agar mata berbinar
BROW = (118, 112, 126)     # alis abu lembut
MOUTH = (205, 92, 116)
CHEEK = (249, 166, 178)    # pipi pink kawaii

# (nama, pusat xyz, ukuran xyz, warna, rotasi Z derajat, pivot xyz atau None)
# Sumbu: Y ke atas, Z ke depan (wajah menghadap +Z), origin di tanah.
PARTS = [
    # Kepala kubus sedikit lebih ramping + dagu kecil agar rahang terasa
    # lebih lembut/feminin walau tetap blocky.
    ("head", (0, 1.55, 0), (0.50, 0.50, 0.50), SKIN, 0, None),
    ("chin", (0, 1.315, 0.025), (0.34, 0.09, 0.42), SKIN, 0, None),
    ("neck", (0, 1.27, 0), (0.20, 0.12, 0.20), SKIN, 0, None),
    # Rambut panjang abu terang membingkai wajah: poni berlapis, helai
    # depan di pipi, sisi, dan panel belakang panjang.
    ("hair_top", (0, 1.75, -0.01), (0.57, 0.12, 0.57), HAIR, 0, None),
    ("hair_bangs", (0, 1.705, 0.265), (0.54, 0.17, 0.06), HAIR, 0, None),
    ("hair_bang_left", (-0.17, 1.635, 0.275), (0.17, 0.13, 0.045), HAIR, 8, (-0.17, 1.69, 0.275)),
    ("hair_bang_right", (0.17, 1.635, 0.275), (0.17, 0.13, 0.045), HAIR, -8, (0.17, 1.69, 0.275)),
    ("hair_bang_center", (0, 1.67, 0.275), (0.12, 0.09, 0.04), HAIR, 0, None),
    ("hair_face_left", (-0.255, 1.34, 0.19), (0.085, 0.72, 0.16), HAIR, 3, (-0.255, 1.68, 0.19)),
    ("hair_face_right", (0.255, 1.34, 0.19), (0.085, 0.72, 0.16), HAIR, -3, (0.255, 1.68, 0.19)),
    ("hair_side_left", (-0.285, 1.30, -0.04), (0.10, 0.96, 0.50), HAIR, 0, None),
    ("hair_side_right", (0.285, 1.30, -0.04), (0.10, 0.96, 0.50), HAIR, 0, None),
    ("hair_back", (0, 1.27, -0.275), (0.57, 1.04, 0.10), HAIR, 0, None),
    ("hair_back_tip", (0, 0.71, -0.275), (0.45, 0.16, 0.09), HAIR_DARK, 0, None),
    # Wajah kawaii: mata besar berbinar, bulu mata lentik, alis lembut,
    # pipi pink jelas, hidung mungil, mulut kecil manis.
    ("eye_left", (-0.125, 1.535, 0.258), (0.105, 0.165, 0.025), IRIS, 0, None),
    ("eye_right", (0.125, 1.535, 0.258), (0.105, 0.165, 0.025), IRIS, 0, None),
    ("eye_pupil_left", (-0.125, 1.525, 0.275), (0.055, 0.105, 0.012), DARK, 0, None),
    ("eye_pupil_right", (0.125, 1.525, 0.275), (0.055, 0.105, 0.012), DARK, 0, None),
    ("eye_glint_left", (-0.145, 1.575, 0.286), (0.038, 0.052, 0.01), WHITE, 0, None),
    ("eye_glint_right", (0.105, 1.575, 0.286), (0.038, 0.052, 0.01), WHITE, 0, None),
    ("eye_sparkle_left", (-0.105, 1.49, 0.286), (0.025, 0.032, 0.01), WHITE, 0, None),
    ("eye_sparkle_right", (0.145, 1.49, 0.286), (0.025, 0.032, 0.01), WHITE, 0, None),
    ("lash_left", (-0.155, 1.625, 0.27), (0.145, 0.032, 0.022), DARK, 16, (-0.155, 1.625, 0.27)),
    ("lash_right", (0.155, 1.625, 0.27), (0.145, 0.032, 0.022), DARK, -16, (0.155, 1.625, 0.27)),
    ("lash_tip_left", (-0.215, 1.645, 0.27), (0.055, 0.024, 0.02), DARK, 42, (-0.215, 1.645, 0.27)),
    ("lash_tip_right", (0.215, 1.645, 0.27), (0.055, 0.024, 0.02), DARK, -42, (0.215, 1.645, 0.27)),
    ("brow_left", (-0.13, 1.665, 0.262), (0.13, 0.022, 0.018), BROW, 7, (-0.13, 1.665, 0.262)),
    ("brow_right", (0.13, 1.665, 0.262), (0.13, 0.022, 0.018), BROW, -7, (0.13, 1.665, 0.262)),
    ("nose", (0, 1.455, 0.265), (0.045, 0.055, 0.025), SKIN_DARK, 0, None),
    ("cheek_left", (-0.185, 1.43, 0.258), (0.115, 0.065, 0.016), CHEEK, 0, None),
    ("cheek_right", (0.185, 1.43, 0.258), (0.115, 0.065, 0.016), CHEEK, 0, None),
    ("mouth", (0, 1.385, 0.262), (0.085, 0.038, 0.02), MOUTH, 0, None),
    ("mouth_highlight", (0, 1.398, 0.276), (0.045, 0.014, 0.008), WHITE, 0, None),
    # Ikat leher hitam model tattoo bersilang: band leher + dua strip menyilang
    ("choker", (0, 1.335, 0), (0.27, 0.055, 0.27), BLACK, 0, None),
    ("neck_cross_a", (0, 1.235, 0.185), (0.045, 0.24, 0.025), BLACK, 38, (0, 1.235, 0.185)),
    ("neck_cross_b", (0, 1.235, 0.19), (0.045, 0.24, 0.025), BLACK, -38, (0, 1.235, 0.19)),
    # Badan berlapis: torso kulit lebih kecil di dalam bodice dress
    # (torso_geometry), kulit terlihat di leher/dada atas.
    ("torso_skin", (0, 0.98, 0), (0.53, 0.60, 0.26), SKIN, 0, None),
    # Kerah rangka dress + ban pinggang bodice (ikut node torso_shirt)
    ("torso_shirt#collar_front", (0, 1.225, 0.135), (0.44, 0.07, 0.07), DRESS_SHADE, 0, None),
    ("torso_shirt#collar_back", (0, 1.225, -0.135), (0.44, 0.07, 0.07), DRESS_SHADE, 0, None),
    ("torso_shirt#collar_left", (-0.185, 1.225, 0), (0.07, 0.07, 0.20), DRESS_SHADE, 0, None),
    ("torso_shirt#collar_right", (0.185, 1.225, 0), (0.07, 0.07, 0.20), DRESS_SHADE, 0, None),
    ("torso_shirt#waistband", (0, 0.70, 0), (0.66, 0.09, 0.38), DRESS_SHADE, 0, None),
    # Lengan ramping, sleeve putih pendek agak puff
    ("sleeve_left", (-0.405, 1.165, 0), (0.25, 0.27, 0.29), PINK, 7, (-0.40, 1.28, 0)),
    ("sleeve_left#cuff", (-0.423, 1.05, 0), (0.27, 0.08, 0.31), DRESS_SHADE, 7, (-0.40, 1.28, 0)),
    ("arm_left", (-0.44, 0.83, 0), (0.165, 0.42, 0.20), SKIN, 7, (-0.40, 1.28, 0)),
    ("sleeve_right", (0.405, 1.165, 0), (0.25, 0.27, 0.29), PINK, -7, (0.40, 1.28, 0)),
    ("sleeve_right#cuff", (0.423, 1.05, 0), (0.27, 0.08, 0.31), DRESS_SHADE, -7, (0.40, 1.28, 0)),
    ("arm_right", (0.44, 0.83, 0), (0.165, 0.42, 0.20), SKIN, -7, (0.40, 1.28, 0)),
    # Rok dress putih berlapis melebar ke bawah
    ("dress_waist", (0, 0.645, 0), (0.68, 0.11, 0.42), PINK, 0, None),
    ("dress_skirt", (0, 0.53, 0), (0.80, 0.18, 0.52), CREAM, 0, None),
    ("dress_skirt#tier", (0, 0.435, 0), (0.88, 0.10, 0.58), PINK, 0, None),
    ("dress_hem", (0, 0.355, 0), (0.94, 0.09, 0.63), DRESS_SHADE, 0, None),
    # Paha kulit di dalam rok (statis, ujungnya di atas hem rok)
    ("thigh_skin_left", (-0.14, 0.44, 0), (0.19, 0.24, 0.22), SKIN, 0, None),
    ("thigh_skin_right", (0.14, 0.44, 0), (0.19, 0.24, 0.22), SKIN, 0, None),
    # Kaki ramping kulit + sepatu hitam
    ("leg_left", (-0.14, 0.20, 0), (0.20, 0.26, 0.23), SKIN, 0, None),
    ("shoe_left", (-0.14, 0.06, 0.03), (0.22, 0.12, 0.35), RED, 0, None),
    ("leg_right", (0.14, 0.20, 0), (0.20, 0.26, 0.23), SKIN, 0, None),
    ("shoe_right", (0.14, 0.06, 0.03), (0.22, 0.12, 0.35), RED, 0, None),
    # Boneka kelinci hitam kecil dipeluk di depan dada kiri:
    # telinga panjang, mata putih, hidung pink, kaki kecil.
    # Nama awalan sleeve_left_ agar ikut pivot lengan kiri di game.
    ("sleeve_left_bunny_ear_l", (-0.35, 1.22, 0.27), (0.07, 0.30, 0.05), BLACK, 8, (-0.35, 1.08, 0.27)),
    ("sleeve_left_bunny_ear_r", (-0.22, 1.23, 0.27), (0.07, 0.32, 0.05), BLACK, -7, (-0.22, 1.08, 0.27)),
    ("sleeve_left_bunny_ear_in_l", (-0.35, 1.22, 0.30), (0.035, 0.20, 0.02), CHEEK, 8, (-0.35, 1.08, 0.30)),
    ("sleeve_left_bunny_ear_in_r", (-0.22, 1.23, 0.30), (0.035, 0.22, 0.02), CHEEK, -7, (-0.22, 1.08, 0.30)),
    ("sleeve_left_bunny_eye_l", (-0.33, 1.02, 0.375), (0.035, 0.05, 0.02), BUNNY_EYE, 0, None),
    ("sleeve_left_bunny_eye_r", (-0.24, 1.02, 0.375), (0.035, 0.05, 0.02), BUNNY_EYE, 0, None),
    ("sleeve_left_bunny_nose", (-0.285, 0.96, 0.38), (0.045, 0.03, 0.02), CHEEK, 0, None),
    ("sleeve_left_bunny_foot_l", (-0.36, 0.68, 0.34), (0.09, 0.07, 0.16), BLACK, 0, None),
    ("sleeve_left_bunny_foot_r", (-0.21, 0.68, 0.34), (0.09, 0.07, 0.16), BLACK, 0, None),
]

# Bagian ellipsoid halus (badan + kepala kelinci), nama ikut pivot lengan kiri.
ELLIPSOIDS = [
    ("sleeve_left_bunny_body", (-0.285, 0.80, 0.27), (0.16, 0.19, 0.13), BLACK),
    ("sleeve_left_bunny_head", (-0.285, 1.01, 0.27), (0.145, 0.135, 0.12), BLACK),
]

# Torso dress putih: balok 0.62 x 0.62 x 0.34, pusat y 0.97.
# Permukaan depan dibentuk ulang sebagai grid halus: dada membulat
# terintegrasi (dua tonjolan lebar landai + swell dada keseluruhan),
# memudar sampai rata di semua tepi torso sehingga tidak ada seam.
TORSO = {"center": (0, 0.945, 0), "size": (0.62, 0.53, 0.34), "color": PINK}

def _smoothstep(edge0, edge1, x):
    t = min(1.0, max(0.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)

def chest_bump(x, y):
    """Tonjolan dada (satuan unit) di titik (x, y) permukaan depan torso."""
    # Jendela tepi: nol di pinggir torso, penuh di area dada.
    window = (_smoothstep(0.31, 0.23, abs(x))
              * _smoothstep(0.66, 0.82, y)
              * _smoothstep(1.28, 1.19, y))
    total = 0.0
    for cx in (-0.135, 0.135):
        # Seolah memakai bra: tertopang rapi, tidak menggantung,
        # tonjolan halus dan lebih rata menyatu dengan baju.
        total += 0.045 * math.exp(-(((x - cx) / 0.11) ** 2
                                    + ((y - 1.08) / 0.11) ** 2) / 2)
    # Swell dada keseluruhan agar transisi ke bahu/perut lembut.
    total += 0.012 * math.exp(-(((x) / 0.24) ** 2
                                + ((y - 1.09) / 0.17) ** 2) / 2)
    return total * window

def torso_geometry(cols=56, rows=48):
    """Mesh torso utuh: sisi/belakang/atas/bawah balok + depan berlekuk dada."""
    cx, cy, cz = TORSO["center"]; sx, sy, sz = TORSO["size"]
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    pos, nor, idx = [], [], []
    # Sisi balok selain depan (+Z diganti grid dada)
    pts = corners(TORSO["center"], TORSO["size"])
    for normal, quad in FACES:
        if normal == (0, 0, 1):
            continue
        base = len(pos)
        for ci in quad:
            pos.append(pts[ci]); nor.append(normal)
        idx += [base, base + 1, base + 2, base, base + 2, base + 3]
    # Grid permukaan depan dengan lekuk dada
    base = len(pos)
    eps = 0.004
    for j in range(rows + 1):
        y = cy - hy + sy * j / rows
        for i in range(cols + 1):
            x = cx - hx + sx * i / cols
            z = cz + hz + chest_bump(x, y)
            dzdx = (chest_bump(x + eps, y) - chest_bump(x - eps, y)) / (2 * eps)
            dzdy = (chest_bump(x, y + eps) - chest_bump(x, y - eps)) / (2 * eps)
            n = (-dzdx, -dzdy, 1.0)
            nl = math.sqrt(sum(v * v for v in n))
            pos.append((x, y, z))
            nor.append(tuple(v / nl for v in n))
    for j in range(rows):
        for i in range(cols):
            a = base + j * (cols + 1) + i
            b, c, d = a + 1, a + cols + 1, a + cols + 2
            idx += [a, b, c, b, d, c]
    return pos, nor, idx

# ---------- geometri kotak ----------
FACES = [  # (normal, indeks sudut) sudut: 0..7 = kombinasi +/- x,y,z
    ((0, 0, 1), (4, 5, 7, 6)), ((0, 0, -1), (1, 0, 2, 3)),
    ((1, 0, 0), (5, 1, 3, 7)), ((-1, 0, 0), (0, 4, 6, 2)),
    ((0, 1, 0), (6, 7, 3, 2)), ((0, -1, 0), (0, 1, 5, 4)),
]

def corners(center, size):
    cx, cy, cz = center; hx, hy, hz = (s / 2 for s in size)
    return [(cx + dx * hx, cy + dy * hy, cz + dz * hz)
            for dz in (-1, 1) for dy in (-1, 1) for dx in (-1, 1)] \
        if False else [
            (cx - hx, cy - hy, cz - hz), (cx + hx, cy - hy, cz - hz),
            (cx - hx, cy + hy, cz - hz), (cx + hx, cy + hy, cz - hz),
            (cx - hx, cy - hy, cz + hz), (cx + hx, cy - hy, cz + hz),
            (cx - hx, cy + hy, cz + hz), (cx + hx, cy + hy, cz + hz)]

def rot_z(p, deg, pivot):
    if not deg: return p
    a = math.radians(deg); px, py, pz = pivot
    x, y = p[0] - px, p[1] - py
    return (px + x * math.cos(a) - y * math.sin(a),
            py + x * math.sin(a) + y * math.cos(a), p[2])

def part_corners(part):
    _, c, s, _, deg, pivot = part
    return [rot_z(p, deg, pivot) for p in corners(c, s)]

def sphere_geometry(center, radii, lon_seg=28, lat_seg=18):
    """Ellipsoid halus: posisi, normal, indeks segitiga."""
    cx, cy, cz = center; rx, ry, rz = radii
    pos, nor, idx = [], [], []
    for j in range(lat_seg + 1):
        phi = -math.pi / 2 + math.pi * j / lat_seg
        for i in range(lon_seg + 1):
            theta = 2 * math.pi * i / lon_seg
            ux = math.cos(phi) * math.sin(theta)
            uy = math.sin(phi)
            uz = math.cos(phi) * math.cos(theta)
            pos.append((cx + rx * ux, cy + ry * uy, cz + rz * uz))
            n = (ux / rx, uy / ry, uz / rz)
            nl = math.sqrt(sum(v * v for v in n)) or 1
            nor.append(tuple(v / nl for v in n))
    for j in range(lat_seg):
        for i in range(lon_seg):
            a = j * (lon_seg + 1) + i
            b = a + 1
            c = a + lon_seg + 1
            d = c + 1
            idx += [a, c, b, b, c, d]
    return pos, nor, idx


# ---------- tato lengan kanan "@madebysyarief" (tekstur PNG tertanam) ----------
def tattoo_png_bytes():
    import io
    from PIL import ImageFont
    img = Image.new("RGBA", (640, 96), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 58)
    teks = "@madebysyarief"
    box = d.textbbox((0, 0), teks, font=font)
    d.text(((640 - (box[2] - box[0])) / 2 - box[0],
            (96 - (box[3] - box[1])) / 2 - box[1]), teks, font=font, fill=(28, 24, 30, 235))
    buf = io.BytesIO(); img.save(buf, "PNG")
    return buf.getvalue()

def tattoo_geometry():
    """Plane tipis di sisi luar lengan kanan, teks searah panjang lengan."""
    pivot = (0.40, 1.28, 0)
    center = rot_z((0.532, 0.83, 0), -7, pivot)
    up = rot_z((0.532, 1.0, 0), -7, pivot)
    up = tuple(up[i] - center[i] for i in range(3))
    ul = math.sqrt(sum(v * v for v in up)); up = tuple(v / ul for v in up)
    half_h, half_w = 0.17, 0.085
    pos, uv = [], []
    # urutan: bawah-belakang, bawah-depan, atas-depan, atas-belakang
    for sy, sz, u, v in [(-1, -1, 0, 1), (-1, 1, 0, 0), (1, 1, 1, 0), (1, -1, 1, 1)]:
        pos.append(tuple(center[i] + up[i] * half_h * sy + (0, 0, half_w * sz)[i]
                         for i in range(3)))
        uv.append((u, v))
    nor = [(math.cos(math.radians(7)), math.sin(math.radians(7)), 0)] * 4
    return pos, nor, uv, [0, 1, 2, 0, 2, 3]

# ---------- tulis GLB ----------
def srgb_to_linear(c):
    v = c / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

def build_glb():
    positions, normals, indices = [], [], []
    meshes, nodes, materials, mat_index = [], [], [], {}
    mesh_by_name = {}  # "nama#sub" = primitif tambahan di node "nama"
    accessors, buffer_views = [], []
    bin_chunks = []
    offset = 0

    def add_view(data, target):
        nonlocal offset
        pad = (-len(data)) % 4
        bin_chunks.append(data + b"\x00" * pad)
        view = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target is not None: view["target"] = target
        buffer_views.append(view)
        offset += len(data) + pad
        return len(buffer_views) - 1

    def add_mesh(name, pos, nor, idx, color):
        pos_data = b"".join(struct.pack("<3f", *p) for p in pos)
        nor_data = b"".join(struct.pack("<3f", *n) for n in nor)
        idx_data = b"".join(struct.pack("<H", i) for i in idx)
        pv = add_view(pos_data, 34962); nv = add_view(nor_data, 34962)
        iv = add_view(idx_data, 34963)
        mins = [min(p[i] for p in pos) for i in range(3)]
        maxs = [max(p[i] for p in pos) for i in range(3)]
        accessors.append({"bufferView": pv, "componentType": 5126, "count": len(pos),
                          "type": "VEC3", "min": mins, "max": maxs})
        accessors.append({"bufferView": nv, "componentType": 5126, "count": len(nor), "type": "VEC3"})
        accessors.append({"bufferView": iv, "componentType": 5123, "count": len(idx), "type": "SCALAR"})
        pa, na, ia = len(accessors) - 3, len(accessors) - 2, len(accessors) - 1
        if color not in mat_index:
            mat_index[color] = len(materials)
            materials.append({"name": f"mat_{color}", "pbrMetallicRoughness": {
                "baseColorFactor": [srgb_to_linear(c) for c in color] + [1.0],
                "metallicFactor": 0.0, "roughnessFactor": 0.9}})
        prim = {"attributes": {"POSITION": pa, "NORMAL": na},
                "indices": ia, "material": mat_index[color]}
        base = name.split("#")[0]
        if base in mesh_by_name:
            meshes[mesh_by_name[base]]["primitives"].append(prim)
        else:
            mesh_by_name[base] = len(meshes)
            meshes.append({"name": base, "primitives": [prim]})
            nodes.append({"name": base, "mesh": len(meshes) - 1})

    for name, center, size, color, deg, pivot in PARTS:
        pts = part_corners((name, center, size, color, deg, pivot))
        pos, nor, idx = [], [], []
        for normal, quad in FACES:
            base = len(pos)
            # normal ikut rotasi Z lengan
            n = rot_z((normal[0], normal[1], normal[2]), deg, (0, 0, 0)) if deg else normal
            for ci in quad:
                pos.append(pts[ci]); nor.append(n)
            idx += [base, base + 1, base + 2, base, base + 2, base + 3]
        add_mesh(name, pos, nor, idx, color)

    pos, nor, idx = torso_geometry()
    add_mesh("torso_shirt", pos, nor, idx, TORSO["color"])

    for name, center, radii, color in ELLIPSOIDS:
        pos, nor, idx = sphere_geometry(center, radii)
        add_mesh(name, pos, nor, idx, color)

    # Tato tekstur: accessor UV + image PNG tertanam di buffer yang sama
    tpos, tnor, tuv, tidx = tattoo_geometry()
    tpv = add_view(b"".join(struct.pack("<3f", *q) for q in tpos), 34962)
    tnv = add_view(b"".join(struct.pack("<3f", *q) for q in tnor), 34962)
    tuv_view = add_view(b"".join(struct.pack("<2f", *q) for q in tuv), 34962)
    tiv = add_view(b"".join(struct.pack("<H", i) for i in tidx), 34963)
    accessors.append({"bufferView": tpv, "componentType": 5126, "count": len(tpos),
                      "type": "VEC3",
                      "min": [min(q[i] for q in tpos) for i in range(3)],
                      "max": [max(q[i] for q in tpos) for i in range(3)]})
    accessors.append({"bufferView": tnv, "componentType": 5126, "count": len(tnor), "type": "VEC3"})
    accessors.append({"bufferView": tuv_view, "componentType": 5126, "count": len(tuv), "type": "VEC2"})
    accessors.append({"bufferView": tiv, "componentType": 5123, "count": len(tidx), "type": "SCALAR"})
    tpa, tna, tua, tia = (len(accessors) - 4, len(accessors) - 3,
                          len(accessors) - 2, len(accessors) - 1)
    png = tattoo_png_bytes()
    img_view = add_view(png, None)
    materials.append({"name": "mat_tattoo", "alphaMode": "BLEND", "doubleSided": True,
                      "pbrMetallicRoughness": {"baseColorTexture": {"index": 0},
                                               "metallicFactor": 0.0, "roughnessFactor": 0.9}})
    meshes.append({"name": "tattoo_madebysyarief", "primitives": [{
        "attributes": {"POSITION": tpa, "NORMAL": tna, "TEXCOORD_0": tua},
        "indices": tia, "material": len(materials) - 1}]})
    nodes.append({"name": "tattoo_madebysyarief", "mesh": len(meshes) - 1})

    gltf = {"asset": {"version": "2.0", "generator": "build_muse_default_blocky.py"},
            "scene": 0, "scenes": [{"name": "muse_default_blocky",
                                    "nodes": list(range(len(nodes)))}],
            "nodes": nodes, "meshes": meshes, "materials": materials,
            "accessors": accessors, "bufferViews": buffer_views,
            "buffers": [{"byteLength": offset}],
            "images": [{"name": "tattoo_madebysyarief", "mimeType": "image/png",
                        "bufferView": img_view}],
            "samplers": [{"magFilter": 9729, "minFilter": 9729,
                          "wrapS": 33071, "wrapT": 33071}],
            "textures": [{"source": 0, "sampler": 0}]}
    json_data = json.dumps(gltf).encode()
    json_data += b" " * ((-len(json_data)) % 4)
    bin_data = b"".join(bin_chunks)
    total = 12 + 8 + len(json_data) + 8 + len(bin_data)
    GLB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(GLB_PATH, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(json_data), b"JSON")); f.write(json_data)
        f.write(struct.pack("<I4s", len(bin_data), b"BIN\x00")); f.write(bin_data)
    return total

# ---------- render preview (proyeksi ortografik, painter) ----------
def render(angle_deg, w=560, h=700):
    img = Image.new("RGB", (w, h), (238, 242, 245))
    d = ImageDraw.Draw(img, "RGBA")
    a = math.radians(angle_deg)
    scale = h * 0.42
    cx, ground = w / 2, h * 0.90
    # bayangan tanah
    d.ellipse([cx - 0.55 * scale, ground - 0.06 * scale,
               cx + 0.55 * scale, ground + 0.07 * scale], fill=(0, 0, 0, 45))
    light = (0.45, 0.75, 0.65)
    ll = math.sqrt(sum(v * v for v in light)); light = tuple(v / ll for v in light)
    polys = []
    for part in PARTS:
        pts = part_corners(part); color = part[3]
        for normal, quad in FACES:
            n = rot_z(normal, part[4], (0, 0, 0)) if part[4] else normal
            # putar mengelilingi Y
            def ry(p):
                return (p[0] * math.cos(a) + p[2] * math.sin(a), p[1],
                        -p[0] * math.sin(a) + p[2] * math.cos(a))
            rn = ry(n)
            if rn[2] <= 0.01:  # muka menghadap menjauh
                continue
            rpts = [ry(pts[ci]) for ci in quad]
            depth = sum(p[2] for p in rpts) / 4
            if part[0].startswith(("torso_skin", "thigh_skin")):
                depth -= 0.25  # kulit di dalam baju: gambar duluan
            shade = 0.62 + 0.38 * max(0.0, sum(rn[i] * light[i] for i in range(3)))
            col = tuple(min(255, int(c * shade)) for c in color)
            screen = [(cx + p[0] * scale, ground - p[1] * scale) for p in rpts]
            polys.append((depth, screen, col, True))
    # Torso dengan dada terintegrasi dirender sebagai permukaan halus
    smooth_parts = [("torso_shirt", torso_geometry(), TORSO["color"])]
    smooth_parts += [(n, sphere_geometry(c, r), col) for n, c, r, col in ELLIPSOIDS]
    for _name, (pos, nor, idx), color in smooth_parts:
        def ry2(p):
            return (p[0] * math.cos(a) + p[2] * math.sin(a), p[1],
                    -p[0] * math.sin(a) + p[2] * math.cos(a))
        rpos = [ry2(p) for p in pos]
        rnor = [ry2(n) for n in nor]
        for t in range(0, len(idx), 3):
            tri = idx[t:t + 3]
            if sum(rnor[i][2] for i in tri) / 3 <= 0.01:
                continue
            depth = sum(rpos[i][2] for i in tri) / 3
            shade = 0.62 + 0.38 * max(0.0, sum(
                (sum(rnor[i][k] for i in tri) / 3) * light[k] for k in range(3)))
            col = tuple(min(255, int(c * shade)) for c in color)
            screen = [(cx + rpos[i][0] * scale, ground - rpos[i][1] * scale)
                      for i in tri]
            polys.append((depth, screen, col, False))
    for _, screen, col, outlined in sorted(polys, key=lambda t: t[0]):
        d.polygon(screen, fill=col, outline=tuple(int(c * 0.72) for c in col) if outlined else col, width=2 if outlined else 1)
    # Tato lengan kanan: tempel teks bila sisi luar lengan menghadap kamera
    facing = -math.sin(a)
    if facing > 0.25:
        import io
        from PIL import ImageFont
        tpos, _tn, _tuv, _ti = tattoo_geometry()
        cx3 = sum(q[0] for q in tpos) / 4; cy3 = sum(q[1] for q in tpos) / 4
        cz3 = sum(q[2] for q in tpos) / 4
        rx = cx3 * math.cos(a) + cz3 * math.sin(a)
        sx, sy = cx + rx * scale, ground - cy3 * scale
        th = int(0.34 * scale); tw = max(8, int(0.17 * scale * facing))
        timg = Image.new("RGBA", (640, 96), (0, 0, 0, 0))
        td = ImageDraw.Draw(timg)
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 58)
        td.text((8, 14), "@madebysyarief", font=font, fill=(28, 24, 30, 235))
        timg = timg.rotate(90, expand=True).resize((tw, th))
        img.paste(timg, (int(sx - tw / 2), int(sy - th / 2)), timg)
    return img

def build_sheet():
    labels = ["Depan", "Depan-kanan", "Kanan", "Belakang-kanan",
              "Belakang", "Belakang-kiri", "Kiri", "Depan-kiri"]
    sheet = Image.new("RGB", (560 * 4, 700 * 2), (238, 242, 245))
    for i, label in enumerate(labels):
        frame = render(i * 45)
        fd = ImageDraw.Draw(frame)
        fd.text((18, 14), label, fill=(60, 70, 80))
        sheet.paste(frame, ((i % 4) * 560, (i // 4) * 700))
    SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET_PATH)

def build_video():
    fps, seconds = 30, 6
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", "560x700", "-r", str(fps), "-i", "-",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
         str(VIDEO_PATH)],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for i in range(fps * seconds):
        proc.stdin.write(render(i * 360 / (fps * seconds)).tobytes())
    proc.stdin.close(); proc.wait()
    if proc.returncode != 0:
        sys.exit("ffmpeg gagal membuat turntable")

if __name__ == "__main__":
    size = build_glb(); build_sheet()
    print(f"GLB {GLB_PATH} {size} bytes")
    print(f"Sheet {SHEET_PATH} {SHEET_PATH.stat().st_size} bytes")
    if "--no-video" not in sys.argv:
        build_video()
        print(f"Video {VIDEO_PATH} {VIDEO_PATH.stat().st_size} bytes")
