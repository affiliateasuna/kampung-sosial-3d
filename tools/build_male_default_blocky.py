#!/usr/bin/env python3
"""
Karakter cowok default blocky (kotak-kotak gaya Minecraft) untuk Kampung Sosial 3D.
Spek Haru 18 Des 2026: baju biru lengan pendek polos, celana pendek biru navy,
sepatu putih, rambut botak, kulit sawo matang, wajah pixel sederhana.
Output: GLB statis (origin di tanah tengah kaki, tinggi 1.8 unit),
preview contact sheet 8 sudut, dan turntable 360 MP4.
Ubah warna/ukuran di bagian PARTS lalu jalankan ulang script ini.
"""
import json, math, struct, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path.home() / "workspace/kampung-sosial-3d"
GLB_PATH = ROOT / "assets/characters/male_default_blocky.glb"
SHEET_PATH = ROOT / "preview/male_default_blocky.png"
VIDEO_PATH = ROOT / "preview/male_default_blocky_360.mp4"

# Warna (sRGB 0-255)
SKIN = (176, 118, 72)      # sawo matang
SKIN_DARK = (150, 98, 58)
SHIRT = (37, 99, 235)      # biru polos
SHIRT_DARK = (29, 78, 216) # kerah/hem/manset baju
NAVY = (27, 42, 82)        # biru navy
NAVY_DARK = (18, 29, 58)   # tepi bawah celana
WHITE = (245, 245, 245)
DARK = (34, 28, 26)        # mata/mulut
MOUTH = (122, 62, 48)

# (nama, pusat xyz, ukuran xyz, warna, rotasi Z derajat, pivot xyz atau None)
# Sumbu: Y ke atas, Z ke depan (wajah menghadap +Z), origin di tanah.
PARTS = [
    # Kepala kubus botak
    ("head", (0, 1.54, 0), (0.52, 0.52, 0.52), SKIN, 0, None),
    ("ear_left", (-0.28, 1.52, 0), (0.05, 0.14, 0.12), SKIN_DARK, 0, None),
    ("ear_right", (0.28, 1.52, 0), (0.05, 0.14, 0.12), SKIN_DARK, 0, None),
    # Wajah pixel sederhana (kotak tipis di muka depan)
    ("eye_left", (-0.13, 1.58, 0.265), (0.08, 0.11, 0.02), DARK, 0, None),
    ("eye_right", (0.13, 1.58, 0.265), (0.08, 0.11, 0.02), DARK, 0, None),
    ("eye_glint_left", (-0.145, 1.605, 0.278), (0.03, 0.04, 0.01), WHITE, 0, None),
    ("eye_glint_right", (0.115, 1.605, 0.278), (0.03, 0.04, 0.01), WHITE, 0, None),
    ("nose", (0, 1.485, 0.27), (0.07, 0.09, 0.03), SKIN_DARK, 0, None),
    ("mouth", (0, 1.40, 0.265), (0.17, 0.045, 0.02), MOUTH, 0, None),
    # Badan berlapis: torso kulit lebih kecil di dalam, baju biru
    # menonjol +-0.04 tiap sisi, kulit terlihat di leher/dada atas.
    ("neck", (0, 1.27, 0), (0.20, 0.14, 0.18), SKIN, 0, None),
    ("torso_skin", (0, 0.98, 0), (0.54, 0.60, 0.27), SKIN, 0, None),
    ("torso_shirt", (0, 0.945, 0), (0.62, 0.53, 0.34), SHIRT, 0, None),
    # Kerah baju: rangka 4 strip mengelilingi leher (ikut node torso_shirt)
    ("torso_shirt#collar_front", (0, 1.225, 0.135), (0.44, 0.07, 0.07), SHIRT_DARK, 0, None),
    ("torso_shirt#collar_back", (0, 1.225, -0.135), (0.44, 0.07, 0.07), SHIRT_DARK, 0, None),
    ("torso_shirt#collar_left", (-0.185, 1.225, 0), (0.07, 0.07, 0.20), SHIRT_DARK, 0, None),
    ("torso_shirt#collar_right", (0.185, 1.225, 0), (0.07, 0.07, 0.20), SHIRT_DARK, 0, None),
    # Tepi bawah baju melebar, menimpa ban pinggang celana
    ("torso_shirt#hem", (0, 0.695, 0), (0.67, 0.10, 0.39), SHIRT_DARK, 0, None),
    # Lengan kiri: lengan pendek biru di atas, kulit di bawah (sedikit miring keluar)
    ("sleeve_left", (-0.43, 1.165, 0), (0.27, 0.27, 0.31), SHIRT, 7, (-0.42, 1.28, 0)),
    ("sleeve_left#cuff", (-0.448, 1.05, 0), (0.29, 0.08, 0.33), SHIRT_DARK, 7, (-0.42, 1.28, 0)),
    ("arm_left", (-0.475, 0.83, 0), (0.20, 0.42, 0.24), SKIN, 7, (-0.42, 1.28, 0)),
    # Lengan kanan
    ("sleeve_right", (0.43, 1.165, 0), (0.27, 0.27, 0.31), SHIRT, -7, (0.42, 1.28, 0)),
    ("sleeve_right#cuff", (0.448, 1.05, 0), (0.29, 0.08, 0.33), SHIRT_DARK, -7, (0.42, 1.28, 0)),
    ("arm_right", (0.475, 0.83, 0), (0.20, 0.42, 0.24), SKIN, -7, (0.42, 1.28, 0)),
    # Pinggang celana navy
    ("shorts_waist", (0, 0.63, 0), (0.62, 0.10, 0.37), NAVY, 0, None),
    # Kaki kiri: paha celana navy, betis kulit, sepatu putih
    ("shorts_left", (-0.155, 0.465, 0), (0.29, 0.27, 0.33), NAVY, 0, None),
    ("shorts_left#hem", (-0.155, 0.355, 0), (0.31, 0.07, 0.35), NAVY_DARK, 0, None),
    ("calf_left#thigh", (-0.155, 0.47, 0), (0.23, 0.26, 0.27), SKIN, 0, None),
    ("calf_left", (-0.155, 0.24, 0), (0.22, 0.24, 0.25), SKIN, 0, None),
    ("shoe_left", (-0.155, 0.06, 0.035), (0.27, 0.12, 0.40), WHITE, 0, None),
    # Kaki kanan
    ("shorts_right", (0.155, 0.465, 0), (0.29, 0.27, 0.33), NAVY, 0, None),
    ("shorts_right#hem", (0.155, 0.355, 0), (0.31, 0.07, 0.35), NAVY_DARK, 0, None),
    ("calf_right#thigh", (0.155, 0.47, 0), (0.23, 0.26, 0.27), SKIN, 0, None),
    ("calf_right", (0.155, 0.24, 0), (0.22, 0.24, 0.25), SKIN, 0, None),
    ("shoe_right", (0.155, 0.06, 0.035), (0.27, 0.12, 0.40), WHITE, 0, None),
]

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
        buffer_views.append({"buffer": 0, "byteOffset": offset,
                             "byteLength": len(data), "target": target})
        offset += len(data) + pad
        return len(buffer_views) - 1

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

    gltf = {"asset": {"version": "2.0", "generator": "build_male_default_blocky.py"},
            "scene": 0, "scenes": [{"name": "male_default_blocky",
                                    "nodes": list(range(len(nodes)))}],
            "nodes": nodes, "meshes": meshes, "materials": materials,
            "accessors": accessors, "bufferViews": buffer_views,
            "buffers": [{"byteLength": offset}]}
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
            polys.append((depth, screen, col))
    for _, screen, col in sorted(polys, key=lambda t: t[0]):
        d.polygon(screen, fill=col, outline=tuple(int(c * 0.72) for c in col), width=2)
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
