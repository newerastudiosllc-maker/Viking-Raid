#!/usr/bin/env python3
"""Genesis art pass — converts the runtime raster art into 16-bit pixel art.

Each source painting is downscaled to a chunky pixel grid, quantised to the
Sega Mega Drive / Genesis 9-bit RGB palette (512 colours: 3 bits per channel)
with ordered dithering, and saved as a lossless WebP. The untouched paintings
live in git history (HEAD:assets/...), so the pass is repeatable.

Usage:
  python3 scripts/genesis-art.py [--preview DIR]

Requires Pillow (pip install pillow). Painted sources are read from git commit
SOURCE_REF (the last commit before the Genesis restyle), then git HEAD, then
the working-tree file as a fallback.
"""
import os
import subprocess
import sys
from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
# Commit holding the untouched painted originals (pre-Genesis restyle).
SOURCE_REF = "f888bd7"

# Mega Drive VDP colour: 3 bits per channel. CRAM 0..7 -> 8-bit levels.
MD_LEVELS = [0, 36, 73, 109, 146, 182, 219, 255]


def md_channel(v):
    # nearest 3-bit level
    return min(MD_LEVELS, key=lambda lv: abs(lv - v))


_qcache = {}


def md_colour(r, g, b):
    key = (r, g, b)
    hit = _qcache.get(key)
    if hit is not None:
        return hit
    c = (md_channel(r), md_channel(g), md_channel(b))
    _qcache[key] = c
    return c


# 4x4 ordered dither thresholds (Bayer) for the banded 16-bit gradients.
BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def genesisify(src_path, dst_path, size, spread=0, contrast=1.10, color=1.22, brightness=1.06):
    im = Image.open(src_path)
    has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    if has_alpha:
        im = im.convert("RGBA")
        alpha = im.getchannel("A")
    else:
        im = im.convert("RGB")
    im = im.resize(size, Image.Resampling.LANCZOS)
    rgb = im.convert("RGB")
    if brightness != 1.0:
        rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
    rgb = ImageEnhance.Color(rgb).enhance(color)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    if has_alpha:
        alpha = alpha.resize(size, Image.Resampling.LANCZOS)
    px = rgb.load()
    out = Image.new("RGBA" if has_alpha else "RGB", size)
    op = out.load()
    ap = alpha.load() if has_alpha else None
    w, h = size
    for y in range(h):
        drow = BAYER4[y & 3]
        for x in range(w):
            if ap is not None and ap[x, y] < 96:
                op[x, y] = (0, 0, 0, 0)
                continue
            r, g, b = px[x, y]
            if spread:
                bias = (drow[x & 3] / 16.0 - 0.5) * spread
                r = max(0, min(255, int(r + bias)))
                g = max(0, min(255, int(g + bias)))
                b = max(0, min(255, int(b + bias)))
            c = md_colour(r, g, b)
            op[x, y] = (c[0], c[1], c[2], 255) if has_alpha else c
    os.makedirs(os.path.dirname(os.path.abspath(dst_path)), exist_ok=True)
    out.save(dst_path, "WEBP", lossless=True, quality=100, method=6)


JOBS = [
    # (path relative to assets/, output pixel size, dither spread, saturation, contrast, brightness)
    ("scene_village.webp", (160, 287), 9, 1.32, 1.10, 1.08),
    ("scene_forest.webp", (160, 287), 9, 1.30, 1.10, 1.08),
    ("scene_fortress.webp", (160, 287), 9, 1.30, 1.10, 1.08),
    ("scene_frozen_shore.webp", (160, 287), 9, 1.34, 1.10, 1.10),
    ("scene_fjords.webp", (160, 287), 9, 1.34, 1.10, 1.10),
    ("scene_marches.webp", (160, 287), 9, 1.30, 1.10, 1.08),
    ("scene_cliffs.webp", (160, 287), 9, 1.30, 1.10, 1.08),
    ("scene_bosslair.webp", (160, 287), 9, 1.32, 1.10, 1.06),
    ("map_chart.webp", (160, 287), 8, 1.30, 1.08, 1.08),
    ("hero_chieftain.webp", (72, 128), 6, 1.28, 1.10, 1.06),
    ("logo.webp", (144, 78), 5, 1.24, 1.10, 1.08),
    ("icons/ab_berserk.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/ab_shield.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/ab_horn.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/ab_valkyrie.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/ab_ragnarok.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/unit_berserker.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/unit_archer.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/unit_shieldmaiden.webp", (32, 32), 0, 1.24, 1.08, 1.05),
    ("icons/route_calm.webp", (56, 56), 0, 1.24, 1.08, 1.05),
    ("icons/route_storm.webp", (56, 56), 0, 1.24, 1.08, 1.05),
    ("icons/route_cursed.webp", (56, 56), 0, 1.24, 1.08, 1.05),
    ("icons/tab_raid.webp", (24, 24), 0, 1.24, 1.10, 1.06),
    ("icons/tab_forge.webp", (24, 24), 0, 1.24, 1.10, 1.06),
    ("icons/tab_hero.webp", (24, 24), 0, 1.24, 1.10, 1.06),
    ("icons/tab_loot.webp", (24, 24), 0, 1.24, 1.10, 1.06),
    ("icons/tab_saga.webp", (24, 24), 0, 1.24, 1.10, 1.06),
]


def original_bytes(rel):
    """The painted source lives in git (SOURCE_REF first); fall back to HEAD, then disk."""
    rel_posix = rel.replace(os.sep, "/")
    for ref in (os.environ.get("GENESIS_SRC_REF"), SOURCE_REF, "HEAD"):
        if not ref:
            continue
        try:
            data = subprocess.check_output(
                ["git", "-C", ROOT, "show", ref + ":assets/" + rel_posix],
                stderr=subprocess.DEVNULL,
            )
            if data:
                return data
        except Exception:
            pass
    with open(os.path.join(ASSETS, rel), "rb") as f:
        return f.read()


def source_image(rel):
    import io
    return Image.open(io.BytesIO(original_bytes(rel)))


def run_job(rel, dst, size, spread, color, contrast, brightness):
    im = source_image(rel)
    tmp = dst + ".src.png"
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    # keep alpha channel when the source has one
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        im.convert("RGBA").save(tmp, "PNG")
    else:
        im.convert("RGB").save(tmp, "PNG")
    try:
        genesisify(tmp, dst, size, spread=spread, contrast=contrast, color=color, brightness=brightness)
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


# 12x12 pixel glyphs used in the HUD (black border, Mega Drive colours).
ICON_COLORS = {
    "K": (0, 0, 0), "W": (255, 255, 255), "G": (182, 182, 182), "D": (109, 109, 109),
    "Y": (255, 219, 36), "O": (219, 146, 0), "R": (219, 36, 0), "N": (146, 0, 0),
    "T": (255, 182, 146), "C": (36, 219, 255), "B": (0, 36, 146), "S": (146, 219, 255),
    "H": (255, 255, 255), "L": (36, 146, 255), "b": (0, 36, 146),
    "P": (255, 219, 146), "p": (182, 109, 73),
}
UI_ICON_MAPS = {
    "ui_coin": [
        "...KKKKKK...",
        "..KYYYYYYK..",
        ".KWWYYYYYYK.",
        ".KWYYYYYOK..",
        "KWWYYYYYYOK.",
        "KWYYYYYYYOK.",
        "KYYYYYYYYOK.",
        "KYYYYYYOOOK.",
        ".KYYYYOOOK..",
        ".KYOOOOOOK..",
        "..KOOOOOOK..",
        "...KKKKKK...",
    ],
    "ui_gem": [
        "....KKKK....",
        "...KCCCCK...",
        "..KCSSCCBK..",
        ".KCSSCCCCBK.",
        "KCSSCCCCBBBK",
        "KCCCCCCCBBbK",
        ".KCCCCCBbK..",
        "..KCCCBbK...",
        "...KCCbK....",
        "....KCbK....",
        ".....KK.....",
        "............",
    ],
    "ui_sword": [
        "..........KK",
        ".........KGW",
        "........KHWK",
        ".......KGWK.",
        "......KGWK..",
        "..KK.KGWK...",
        "..KYKGWK....",
        "...KYYK.....",
        "...KNYK.....",
        "..KNK.......",
        ".KNK........",
        ".KK.........",
    ],
    "ui_axe": [
        ".....KKKK...",
        "....KGGGGK..",
        "...KGWWGGK..",
        "...KHWWGGK..",
        "....KGGGK...",
        ".....KNK....",
        ".....KNK....",
        ".....KNK....",
        ".....KNK....",
        ".....KNK....",
        ".....KNK....",
        ".....KK.....",
    ],
    "ui_map": [
        "KKKKKKKKKKKK",
        "KPPPPPPPPPPK",
        "KPPPPPPPPPPK",
        "KPPPPPPRPRPK",
        "KPPPPPPPRPPK",
        "KPPPPPPRPRPK",
        "KPPPPPPPPPPK",
        "KPPPPPPPPPPK",
        "KPYPPYPPPPPK",
        "KPPYPPYPPPPK",
        "KppppppppppK",
        "KKKKKKKKKKKK",
    ],
    "ui_path": [
        ".........KRR",
        ".........KRR",
        ".........Y..",
        ".........Y..",
        "......YY.Y..",
        "......YY.Y..",
        ".........Y..",
        "....YY...Y..",
        "....YY...Y..",
        ".YY......Y..",
        ".YY......O..",
        "............",
    ],
    "ui_scroll": [
        "KKKKKKKKKKKK",
        "KYYYYYYYYYYK",
        "KYKKKKKKKKYK",
        "KYKWWWWWWKYK",
        "KYKKKKKKKKYK",
        "KYYYYYYYYYYK",
        "KYKKKKKKKKYK",
        "KYKWWWWWWKYK",
        "KYKKKKKKKKYK",
        "KYYYYYYYYYYK",
        "KKKKKKKKKKKK",
        "............",
    ],
    "ui_gear": [
        "....KKKK....",
        "..KKDGGDKK..",
        ".KDGKKKKGDK.",
        ".KGKDDDDKGK.",
        "KKGKDDDDKGKK",
        "KDGKDDDDKGDK",
        "KDGKDDDDKGDK",
        "KKGKDDDDKGKK",
        ".KGKKKKKKGK.",
        ".KDGKKKKGDK.",
        "..KKDGGDKK..",
        "....KKKK....",
    ],
    "ui_anchor": [
        ".....KK.....",
        "....KSSK....",
        "....KSSK....",
        ".....KK.....",
        "....KSSK....",
        "..KKKSSKKK..",
        ".KSSSSSSSSK.",
        ".KSSKSSKSSK.",
        ".KSSKSSKSSK.",
        ".KSSSSSSSSK.",
        "..KSK..KSK..",
        "...K....K...",
    ],
}


def make_ui_icons(outdir):
    d = os.path.join(outdir, "icons")
    os.makedirs(d, exist_ok=True)
    for name, rows in UI_ICON_MAPS.items():
        assert all(len(r) == 12 for r in rows) and len(rows) == 12, name
        im = Image.new("RGBA", (12, 12), (0, 0, 0, 0))
        px = im.load()
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch in ICON_COLORS:
                    px[x, y] = ICON_COLORS[ch] + (255,)
        im.save(os.path.join(d, name + ".webp"), "WEBP", lossless=True, quality=100, method=6)


def preview(outdir):
    os.makedirs(outdir, exist_ok=True)
    for rel, size, spread, color, contrast, brightness in JOBS:
        run_job(rel, os.path.join(outdir, rel), size, spread, color, contrast, brightness)
    files = ["hero_chieftain.webp", "logo.webp", "scene_village.webp", "scene_bosslair.webp",
             "icons/ab_berserk.webp", "icons/tab_raid.webp", "icons/route_calm.webp", "map_chart.webp"]
    sheet = Image.new("RGB", (4 * 290, 2 * 290), (24, 24, 40))
    for i, f in enumerate(files):
        im = Image.open(os.path.join(outdir, f)).convert("RGBA")
        bg = Image.new("RGBA", im.size, (24, 24, 40, 255))
        bg.alpha_composite(im)
        im = bg.convert("RGB")
        if f.startswith("scene") or f in ("map_chart.webp", "hero_chieftain.webp"):
            im.thumbnail((270, 260), Image.Resampling.NEAREST)
            if im.width < 60:
                im = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
        elif f == "logo.webp":
            im = im.resize((276, 150), Image.Resampling.NEAREST)
        else:
            im = im.resize((160, 160), Image.Resampling.NEAREST)
        x = (i % 4) * 290 + (290 - im.width) // 2
        y = (i // 4) * 290 + (290 - im.height) // 2
        sheet.paste(im, (x, y))
    sheet.save(os.path.join(outdir, "sheet.png"))


def main():
    if "--preview" in sys.argv:
        out = sys.argv[sys.argv.index("--preview") + 1]
        preview(out)
        make_ui_icons(out)
        print("GENESIS preview:", out)
        return
    for rel, size, spread, color, contrast, brightness in JOBS:
        run_job(rel, os.path.join(ASSETS, rel), size, spread, color, contrast, brightness)
        print("GENESIS:", rel, size)
    make_ui_icons(ASSETS)
    print("GENESIS: 9 HUD pixel icons")


if __name__ == "__main__":
    main()
