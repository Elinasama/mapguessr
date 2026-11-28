"""生成占位用的 equirectangular 全景，每个地点 3x3 个机位。

用法:  python tools/make_panoramas.py
输出:  assets/panoramas/<slug>/n1.jpg ... n9.jpg  (2048 x 1024, 2:1)

不是照片，而是一个程序化的“小场景”：地面纹理、地平线远山、以及按真实
方位/距离摆放的房屋、鸟居、仙人烟囱等物体。不同机位之间会产生视差，
用来验证前后左右走动是否正常。

换成真实 360 照片时，只要把 data/locations.json 里的 nodes[].panorama
指向新文件即可（需保持同一地点的照片朝向一致）。
"""

import colorsys
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 2048, 1024
GRID = {-6.0, 0.0, 6.0}
CAM_H = 1.6
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "panoramas")

_np_float = np.float32


def hexc(s):
    s = s.lstrip("#")
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], dtype=_np_float) / 255.0


def mix(a, b, t):
    return a + (b - a) * t


def mixc(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(len(a)))


def h01(x, y, seed=0.0):
    v = np.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
    return v - np.floor(v)


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- sprites

def _canvas(w, h, ss=3):
    img = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img), ss


def _finish(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def sprite_house(variant=0):
    w, h = 640, 520
    img, d, S = _canvas(w, h)
    wall_a, wall_b = (252, 249, 242), (222, 216, 203)
    dome = variant in (0, 2)
    if dome:
        r = 150 if variant == 0 else 110
        cx = 320
        top = 148 - r
        d.ellipse([(cx - r) * S, top * S, (cx + r) * S, (148 + r * 0.55) * S], fill=(38, 103, 146))
        d.arc([(cx - r) * S, top * S, (cx + r) * S, (148 + r * 0.55) * S],
              200, 300, fill=(96, 158, 196), width=3 * S)
        d.ellipse([(cx - r * 0.16) * S, (top + r * 0.10) * S,
                   (cx + r * 0.16) * S, (top + r * 0.5) * S], fill=(31, 84, 120))
    # 墙体渐变
    for i in range(24):
        t = i / 23
        y0 = 168 + 335 * t
        d.rectangle([62 * S, y0 * S, 578 * S, (y0 + 16) * S], fill=mixc(wall_a, wall_b, t))
    d.rectangle([502 * S, 168 * S, 578 * S, 503 * S], fill=(198, 192, 181))
    # 屋顶/女儿墙
    d.rectangle([50 * S, 140 * S, 590 * S, 170 * S], fill=(255, 253, 248))
    d.rectangle([50 * S, 166 * S, 590 * S, 174 * S], fill=(206, 201, 191))
    # 窗 + 蓝色百叶
    win_y = 318
    for wx in (176, 388):
        for sx in (wx - 18, wx + 74):
            d.rectangle([sx * S, win_y * S, (sx + 14) * S, (win_y + 104) * S], fill=(42, 92, 126))
        d.rectangle([wx * S, win_y * S, (wx + 56) * S, (win_y + 104) * S], fill=(248, 246, 240))
        d.ellipse([wx * S, (win_y - 28) * S, (wx + 56) * S, (win_y + 28) * S], fill=(248, 246, 240))
        d.rectangle([(wx + 7) * S, (win_y + 4) * S, (wx + 49) * S, (win_y + 100) * S], fill=(38, 82, 112))
        d.ellipse([(wx + 7) * S, (win_y - 24) * S, (wx + 49) * S, (win_y + 24) * S], fill=(38, 82, 112))
        d.polygon([((wx + 14) * S, (win_y + 94) * S), ((wx + 30) * S, (win_y + 94) * S),
                   ((wx + 44) * S, (win_y + 4) * S), ((wx + 30) * S, (win_y + 4) * S)],
                  fill=(86, 128, 154))
        d.rectangle([(wx - 6) * S, (win_y + 100) * S, (wx + 62) * S, (win_y + 108) * S],
                    fill=(224, 218, 206))
    # 门
    d.rectangle([278 * S, 372 * S, 362 * S, 503 * S], fill=(44, 82, 112))
    d.ellipse([278 * S, 330 * S, 362 * S, 414 * S], fill=(44, 82, 112))
    d.rectangle([292 * S, 440 * S, 348 * S, 503 * S], fill=(34, 64, 88))
    if variant == 1:
        d.rectangle([540 * S, 90 * S, 580 * S, 150 * S], fill=(238, 234, 226))
    return _finish(img, w, h)


def sprite_torii():
    w, h = 660, 520
    img, d, S = _canvas(w, h)
    red = (191, 58, 45)
    dark = (140, 38, 30)
    d.rectangle([34 * S, 478 * S, 626 * S, 508 * S], fill=(112, 108, 100))
    for x0 in (112, 472):
        d.polygon([((x0 + 14) * S, 496 * S), ((x0 + 60) * S, 496 * S),
                   ((x0 + 54) * S, 132 * S), ((x0 + 20) * S, 132 * S)], fill=red)
        d.polygon([((x0 + 44) * S, 496 * S), ((x0 + 60) * S, 496 * S),
                   ((x0 + 54) * S, 132 * S), ((x0 + 40) * S, 132 * S)], fill=dark)
    # 笠木
    d.polygon([(18 * S, 108 * S), (642 * S, 108 * S), (620 * S, 86 * S), (40 * S, 86 * S)],
              fill=(46, 34, 32))
    d.polygon([(40 * S, 132 * S), (620 * S, 132 * S), (642 * S, 108 * S), (18 * S, 108 * S)],
              fill=red)
    # 岛木
    d.rectangle([64 * S, 148 * S, 596 * S, 176 * S], fill=red)
    d.rectangle([64 * S, 170 * S, 596 * S, 178 * S], fill=dark)
    # 贯
    d.rectangle([92 * S, 244 * S, 568 * S, 280 * S], fill=red)
    d.rectangle([92 * S, 272 * S, 568 * S, 280 * S], fill=dark)
    # 额束
    d.rectangle([296 * S, 176 * S, 364 * S, 248 * S], fill=(242, 234, 214))
    d.rectangle([306 * S, 186 * S, 354 * S, 238 * S], fill=(40, 38, 36))
    return _finish(img, w, h)


def sprite_cedar():
    w, h = 420, 820
    img, d, S = _canvas(w, h)
    d.rectangle([186 * S, 560 * S, 234 * S, 800 * S], fill=(89, 62, 44))
    d.rectangle([212 * S, 560 * S, 234 * S, 800 * S], fill=(64, 44, 32))
    layers = [(60, 170, 260, 470), (40, 300, 380, 610), (70, 430, 350, 720)]
    for i, (x0, y0, x1, y1) in enumerate(layers):
        col = mixc((34, 74, 48), (58, 108, 66), i / 2)
        mid = (x0 + x1) / 2
        d.polygon([(mid * S, y0 * S), (x0 * S, y1 * S), (x1 * S, y1 * S)], fill=col)
        d.polygon([((mid - 8) * S, (y0 + 14) * S), ((mid - 46) * S, (y1 - 8) * S),
                   ((mid - 20) * S, (y1 - 8) * S)], fill=(58, 106, 64))
    return _finish(img, w, h)


def sprite_fairy_chimney(variant=0):
    w, h = 400, 820
    img, d, S = _canvas(w, h)
    rock_a = mixc((176, 138, 100), (160, 126, 92), variant / 2)
    rock_b = mixc((132, 100, 72), (118, 90, 66), variant / 2)
    left, right = 104, 296
    top_left, top_right = 178, 226
    d.polygon([(left * S, 800 * S), (right * S, 800 * S),
               ((top_right + 6) * S, 156 * S), ((top_left - 6) * S, 156 * S)], fill=rock_a)
    d.polygon([(238 * S, 800 * S), (right * S, 800 * S),
               ((top_right + 6) * S, 156 * S), (218 * S, 156 * S)], fill=rock_b)
    d.polygon([(120 * S, 800 * S), (152 * S, 800 * S),
               (196 * S, 156 * S), (184 * S, 156 * S)], fill=mixc(rock_a, (255, 244, 224), 0.10))
    # 侵蚀纹理
    for i in range(8):
        y = 772 - i * 78
        d.line([(116 + i * 4) * S, y * S, (284 - i * 4) * S, y * S],
               fill=mixc(rock_a, rock_b, 0.55 + i * 0.04), width=5 * S)
    for i in range(5):
        x = 140 + i * 34
        d.line([(x * S, 780 * S), ((x + 8) * S, 170 * S)],
               fill=mixc(rock_b, (90, 68, 50), 0.4), width=2 * S)
    # 岩帽（比柱体更宽的老岩层）
    d.polygon([(178 * S, 158 * S), (226 * S, 158 * S), (292 * S, 120 * S), (108 * S, 120 * S)],
              fill=(122, 98, 76))
    d.rectangle([46 * S, 62 * S, 354 * S, 124 * S], fill=(104, 84, 66))
    d.rectangle([46 * S, 62 * S, 354 * S, 76 * S], fill=(128, 105, 82))
    d.ellipse([46 * S, 34 * S, 354 * S, 112 * S], fill=(126, 102, 80))
    d.ellipse([64 * S, 44 * S, 240 * S, 86 * S], fill=(146, 120, 96))
    return _finish(img, w, h)


def sprite_glass_hall():
    w, h = 900, 640
    S = 3
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # 立面渐变
    for i in range(40):
        t = i / 39
        d.rectangle([20 * S, (110 + 520 * t) * S, 880 * S, (110 + 520 * (t + 0.03)) * S],
                    fill=mixc((118, 172, 186), (38, 84, 106), t))
    # 玻璃分格
    rng = random.Random(11)
    for col in range(14):
        x0 = 40 + col * 60
        for row in range(9):
            y0 = 126 + row * 56
            shade = rng.uniform(-16, 16)
            base = mixc((86, 148, 166), (48, 100, 124), row / 8)
            colr = tuple(int(max(0, min(255, c + shade))) for c in base)
            d.polygon([((x0 + 4) * S, (y0 + 3) * S), ((x0 + 56) * S, (y0 + 3) * S),
                       ((x0 + 52) * S, (y0 + 51) * S), ((x0 + 2) * S, (y0 + 51) * S)],
                      fill=colr)
    # 斜向反光
    for off in (-140, 120, 520):
        d.polygon([((off + 120) * S, 610 * S), ((off + 250) * S, 610 * S),
                   ((off + 470) * S, 130 * S), ((off + 360) * S, 130 * S)],
                  fill=(196, 226, 234))
    # 深色基座与入口
    d.rectangle([20 * S, 566 * S, 880 * S, 632 * S], fill=(30, 44, 52))
    d.rectangle([330 * S, 500 * S, 570 * S, 630 * S], fill=(20, 34, 42))
    # 斜屋顶
    d.polygon([(28 * S, 118 * S), (872 * S, 118 * S), (800 * S, 52 * S), (110 * S, 52 * S)],
              fill=(150, 196, 204))
    d.polygon([(28 * S, 118 * S), (872 * S, 118 * S), (872 * S, 104 * S), (28 * S, 104 * S)],
              fill=(186, 218, 222))
    # 只保留建筑轮廓内的像素
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).polygon([(20 * S, 632 * S), (880 * S, 632 * S), (872 * S, 118 * S),
                                  (800 * S, 52 * S), (110 * S, 52 * S), (28 * S, 118 * S)],
                                 fill=255)
    img.putalpha(mask)
    return _finish(img, w, h)


def sprite_lighthouse():
    w, h = 340, 760
    img, d, S = _canvas(w, h)
    d.polygon([(120 * S, 712 * S), (228 * S, 712 * S), (196 * S, 150 * S), (150 * S, 150 * S)],
              fill=(242, 240, 234))
    d.polygon([(202 * S, 712 * S), (228 * S, 712 * S), (196 * S, 150 * S), (186 * S, 150 * S)],
              fill=(206, 202, 194))
    for y0 in (300, 500):
        d.polygon([((120 if y0 == 500 else 132)) * S, (y0 + 76) * S, ((228 if y0 == 500 else 210)) * S, (y0 + 76) * S,
                   ((228 if y0 == 500 else 212)) * S, y0 * S, ((120 if y0 == 500 else 134)) * S, y0 * S],
                  fill=(178, 56, 48))
    d.rectangle([128 * S, 150 * S, 210 * S, 166 * S], fill=(52, 56, 60))
    d.rectangle([140 * S, 96 * S, 198 * S, 150 * S], fill=(250, 232, 150))
    d.polygon([(140 * S, 96 * S), (198 * S, 96 * S), (184 * S, 66 * S), (154 * S, 66 * S)],
              fill=(48, 52, 56))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([80 * S, 40 * S, 260 * S, 200 * S], fill=(255, 228, 140, 60))
    glow = glow.filter(ImageFilter.GaussianBlur(10 * S))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    d.rectangle([152 * S, 660 * S, 186 * S, 712 * S], fill=(70, 66, 60))
    return _finish(img, w, h)


def sprite_person(variant=0):
    w, h = 190, 400
    img, d, S = _canvas(w, h)
    jackets = [(46, 64, 84), (122, 62, 54), (60, 78, 62)]
    jack = jackets[variant % 3]
    d.rectangle([74 * S, 310 * S, 92 * S, 372 * S], fill=(52, 52, 56))
    d.rectangle([104 * S, 310 * S, 122 * S, 372 * S], fill=(44, 44, 48))
    d.rectangle([94 * S, 226 * S, 102 * S, 318 * S], fill=(30, 30, 34))
    d.rounded_rectangle([66 * S, 150 * S, 128 * S, 320 * S], radius=16 * S, fill=jack)
    d.rectangle([66 * S, 150 * S, 128 * S, 168 * S], fill=mixc(jack, (255, 255, 255), 0.12))
    d.rectangle([126 * S, 176 * S, 144 * S, 268 * S], fill=mixc(jack, (0, 0, 0), 0.12))
    d.ellipse([76 * S, 96 * S, 116 * S, 140 * S], fill=(214, 176, 146))
    d.pieslice([72 * S, 90 * S, 120 * S, 134 * S], 180, 360, fill=(52, 42, 38))
    return _finish(img, w, h)


def sprite_balloon():
    w, h = 400, 540
    img, d, S = _canvas(w, h)
    cols = [(198, 68, 56), (232, 168, 64), (58, 110, 150), (226, 214, 190)]
    d.ellipse([36 * S, 14 * S, 364 * S, 400 * S], fill=cols[0])
    for i in range(6):
        x0 = 60 + i * 52
        d.polygon([((200 + (x0 - 200) * 0.15) * S, 20 * S),
                   ((200 + (x0 - 200) * 0.9) * S, 392 * S),
                   ((200 + (x0 - 200) * 0.9 + 26) * S, 392 * S),
                   ((200 + (x0 - 200) * 0.15 + 12) * S, 18 * S)],
                  fill=cols[1 + i % 3])
    d.ellipse([76 * S, 24 * S, 168 * S, 130 * S], fill=(255, 236, 234))
    d.polygon([(140 * S, 388 * S), (260 * S, 388 * S), (236 * S, 486 * S), (164 * S, 486 * S)],
              fill=(96, 70, 44))
    d.rectangle([150 * S, 474 * S, 250 * S, 500 * S], fill=(74, 54, 36))
    for x in (158, 242):
        d.line([(x * S, 392 * S), ((200 + (x - 200) * 0.35) * S, 486 * S)],
               fill=(46, 36, 28), width=2 * S)
    return _finish(img, w, h)


def sprite_bush():
    w, h = 400, 300
    img, d, S = _canvas(w, h)
    rng = random.Random(3)
    for i in range(9):
        cx = rng.uniform(90, 320)
        cy = rng.uniform(90, 200)
        r = rng.uniform(40, 80)
        d.ellipse([(cx - r) * S, (cy - r * 0.8) * S, (cx + r) * S, (cy + r * 0.8) * S],
                  fill=(28, 62, 40, 235))
    for i in range(14):
        cx = rng.uniform(80, 330)
        cy = rng.uniform(60, 170)
        r = rng.uniform(10, 26)
        d.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S],
                  fill=rng.choice([(196, 58, 130), (214, 82, 148), (176, 46, 112)]))
    return _finish(img, w, h)


def sprite_rock(variant=0):
    """近景石块，用来给走动提供明显的视差参照。"""
    w, h = 460, 300
    img, d, S = _canvas(w, h)
    palettes = [
        ((172, 134, 98), (128, 96, 68), (196, 162, 122)),   # 砂岩
        ((112, 118, 122), (74, 80, 86), (146, 152, 156)),   # 玄武岩
        ((206, 198, 182), (156, 148, 132), (232, 226, 212)),  # 石灰岩
    ]
    main, shade, light = palettes[variant % 3]
    rng = random.Random(17 + variant)
    pts = []
    cx, cy = 230, 190
    for i in range(9):
        a = -math.pi + i / 8 * math.pi
        r = rng.uniform(0.82, 1.0)
        pts.append(((cx + math.cos(a) * 168 * r) * S, (cy + math.sin(a) * 96 * r) * S))
    d.polygon(pts, fill=main)
    d.polygon([((cx + 10) * S, 96 * S), ((cx + 176) * S, 190 * S),
               ((cx + 40) * S, 288 * S)], fill=shade)
    d.polygon([((cx - 120) * S, 138 * S), ((cx - 40) * S, 100 * S),
               ((cx + 30) * S, 154 * S), ((cx - 70) * S, 182 * S)], fill=light)
    for _ in range(7):
        x = rng.uniform(90, 370)
        y = rng.uniform(140, 270)
        d.ellipse([x * S, y * S, (x + rng.uniform(8, 22)) * S, (y + rng.uniform(5, 12)) * S],
                  fill=shade)
    return _finish(img, w, h)


def sprite_lamp():
    w, h = 150, 560
    img, d, S = _canvas(w, h)
    d.rectangle([66 * S, 120 * S, 84 * S, 540 * S], fill=(58, 62, 66))
    d.rectangle([78 * S, 120 * S, 84 * S, 540 * S], fill=(40, 44, 48))
    d.rectangle([46 * S, 96 * S, 104 * S, 126 * S], fill=(48, 52, 56))
    d.ellipse([52 * S, 66 * S, 98 * S, 108 * S], fill=(255, 228, 158))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([10 * S, 36 * S, 140 * S, 150 * S], fill=(255, 220, 150, 45))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(8 * S)))
    return _finish(img, w, h)


def sprite_cloud(seed=1):
    w, h = 640, 300
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = random.Random(seed)
    for _ in range(10):
        cx = rng.uniform(150, 490)
        cy = rng.uniform(130, 200)
        rx = rng.uniform(70, 150)
        ry = rx * rng.uniform(0.3, 0.5)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(255, 255, 255, rng.randint(150, 210)))
    return img.filter(ImageFilter.GaussianBlur(13))


_SPRITE_CACHE = {}


def get_sprite(kind, variant=0):
    key = (kind, variant)
    if key not in _SPRITE_CACHE:
        if kind == "house":
            _SPRITE_CACHE[key] = sprite_house(variant)
        elif kind == "torii":
            _SPRITE_CACHE[key] = sprite_torii()
        elif kind == "cedar":
            _SPRITE_CACHE[key] = sprite_cedar()
        elif kind == "chimney":
            _SPRITE_CACHE[key] = sprite_fairy_chimney(variant)
        elif kind == "glass":
            _SPRITE_CACHE[key] = sprite_glass_hall()
        elif kind == "lighthouse":
            _SPRITE_CACHE[key] = sprite_lighthouse()
        elif kind == "person":
            _SPRITE_CACHE[key] = sprite_person(variant)
        elif kind == "balloon":
            _SPRITE_CACHE[key] = sprite_balloon()
        elif kind == "bush":
            _SPRITE_CACHE[key] = sprite_bush()
        elif kind == "rock":
            _SPRITE_CACHE[key] = sprite_rock(variant)
        elif kind == "lamp":
            _SPRITE_CACHE[key] = sprite_lamp()
        elif kind == "cloud":
            _SPRITE_CACHE[key] = sprite_cloud(variant)
        else:
            raise KeyError(kind)
    return _SPRITE_CACHE[key]


# ---------------------------------------------------------------- 场景定义

SCENES = [
    {
        "slug": "santorini",
        "sky": ("#2b6ea6", "#dfe7e2"),
        "sun": (58, 26, "#fff1d2", 1.0),
        "fog": "#dde4e0",
        "ridge": (2.8, "#6f8b98", 0.6),
        "peaks": [(152, 1.4, 26)],
        "ground": "paving",
        "pal": {"a": "#efe9db", "b": "#e4ddcc", "grout": "#cfc6b2"},
        "sea": (24, "#2f6d88", "#1d4a63"),
        "clouds": [(-120, 22, 40), (-70, 15, 26), (95, 18, 34), (160, 12, 22), (20, 30, 18)],
        "objects": [
            ("house", 0, -13, 12, 8.0, 5.0), ("house", 1, -4, 16, 7.0, 4.4),
            ("house", 2, 5, 13, 9.0, 5.6), ("house", 0, 13, 17, 7.5, 4.8),
            ("house", 1, 19, 7, 8.0, 5.2), ("house", 2, -19, 6, 7.0, 4.6),
            ("house", 0, 14, -6, 8.5, 4.8), ("house", 1, -10, 22, 9.0, 5.8),
            ("house", 2, 3, 24, 8.0, 5.0), ("house", 0, -20, -2, 9.0, 5.4),
            ("house", 1, -10.5, 8.5, 7.5, 5.2), ("house", 2, 10.5, 9, 7.0, 4.9),
            ("bush", 0, -7, 9, 2.6, 1.6), ("bush", 0, 10, 10, 2.2, 1.4),
            ("bush", 0, 15, 13, 2.4, 1.5), ("person", 0, 3.5, 10.5, 0.6, 1.75),
            ("cedar", 0, -15, 14, 2.4, 6.5), ("person", 1, -8.5, 5, 0.6, 1.7),
            ("bush", 0, -1.9, 6.9, 1.7, 1.05), ("bush", 0, 3.4, 6.2, 1.5, 0.95),
        ],
    },
    {
        "slug": "kyoto",
        "sky": ("#8fb6c8", "#ece6d6"),
        "sun": (-42, 20, "#fff3d8", 0.85),
        "fog": "#e6e2d4",
        "ridge": (7.0, "#425c49", 0.9),
        "peaks": [(30, 3.0, 45)],
        "ground": "stone",
        "pal": {"stone_a": "#9a968c", "stone_b": "#8b877d", "joint": "#6d6a62",
                "moss_a": "#46552f", "moss_b": "#71824f", "path": "#3f4a35"},
        "sea": None,
        "clouds": [(-140, 26, 30), (-80, 18, 24), (120, 20, 26)],
        "objects": [
            ("torii", 0, 0, 7.5, 5.2, 4.8), ("torii", 0, -7, 15, 4.8, 4.4),
            ("torii", 0, 7, 16, 4.8, 4.4), ("torii", 0, 0, 24, 4.4, 4.0),
            ("torii", 0, -10, 28, 4.0, 3.6), ("torii", 0, 10, 30, 4.0, 3.6),
            ("torii", 0, 0, -12, 5.0, 4.6), ("torii", 0, 0, -20, 4.4, 4.0),
            ("cedar", 0, -6, 8, 2.6, 7.0), ("cedar", 0, -8, 17, 2.4, 6.5),
            ("cedar", 0, 6, 9, 2.6, 7.2), ("cedar", 0, 8, 19, 2.2, 6.0),
            ("cedar", 0, -11, 25, 2.8, 7.4), ("cedar", 0, 11, 26, 2.6, 6.8),
            ("cedar", 0, -6, 34, 3.0, 7.8), ("cedar", 0, 7, 36, 2.8, 7.2),
            ("cedar", 0, -9, -14, 2.8, 7.4), ("cedar", 0, 9, -13, 2.6, 7.0),
            ("cedar", 0, -5.6, 5.6, 2.5, 6.8), ("cedar", 0, 5.4, 6.2, 2.4, 6.6),
            ("lamp", 0, -2.2, 13, 0.6, 1.9), ("lamp", 0, 2.2, 21, 0.6, 1.9),
            ("lamp", 0, -2.2, 29, 0.6, 1.9), ("lamp", 0, 2.05, 6.2, 0.6, 1.9),
            ("lamp", 0, -2.05, -8, 0.6, 1.9),
            ("person", 1, -3.2, 7.5, 0.6, 1.75),
            ("bush", 0, -4.4, 23, 1.8, 1.1), ("bush", 0, 4.6, 32, 1.8, 1.1),
            ("bush", 0, 4.2, 12, 1.6, 1.0), ("bush", 0, -4.6, -9, 1.7, 1.05),
            ("rock", 2, 3.1, 9.4, 1.5, 0.9), ("rock", 2, -3.4, 12.6, 1.2, 0.8),
        ],
    },
    {
        "slug": "cappadocia",
        "sky": ("#c9a877", "#f4e0c4"),
        "sun": (118, 16, "#ffe6b0", 1.05),
        "fog": "#ead7b8",
        "ridge": (4.2, "#8d735c", 0.7),
        "peaks": [(112, 7.0, 30)],
        "ground": "dirt",
        "pal": {"a": "#b3865a", "b": "#d3ac7c", "stone": "#8a7259"},
        "sea": None,
        "clouds": [(-100, 24, 30), (-30, 30, 22), (80, 20, 26), (150, 28, 20)],
        "objects": [
            ("chimney", 0, -13, 14, 7.2, 11.5), ("chimney", 1, -5, 19, 6.6, 10.0),
            ("chimney", 0, 4, 15, 7.6, 12.5), ("chimney", 1, 12, 20, 6.8, 10.5),
            ("chimney", 0, -20, 5, 6.6, 11.0), ("chimney", 1, 20, 6, 6.4, 9.0),
            ("chimney", 0, -9, 29, 7.4, 13.5), ("chimney", 1, 8, 31, 7.0, 12.5),
            ("chimney", 0, 22, 15, 6.8, 10.0), ("chimney", 1, -25, 18, 7.2, 12.0),
            ("chimney", 0, 0, 26, 7.8, 14.0), ("chimney", 1, -15, 35, 8.0, 13.5),
            ("chimney", 0, -9.5, 11, 7.0, 10.5), ("chimney", 1, 9.5, 12, 6.8, 10.0),
            ("rock", 0, -3.6, 6.4, 1.9, 1.1), ("rock", 0, 4.4, 6.8, 1.6, 0.95),
            ("rock", 0, 2.2, 9.6, 2.4, 1.3),
            ("person", 2, 4, 12, 0.6, 1.75),
            ("balloon", 0, -40, 22, 11.5, 15.0), ("balloon", 0, 12, 40, 12.5, 16.5),
            ("balloon", 0, 42, 14, 10.5, 13.5), ("balloon", 0, -50, 46, 10.0, 13.0),
            ("balloon", 0, 66, 36, 9.5, 12.5),
        ],
    },
    {
        "slug": "reykjavik",
        "sky": ("#93aabd", "#e5eaec"),
        "sun": (-108, 10, "#fff0d6", 0.8),
        "fog": "#e1e7e9",
        "ridge": (6.0, "#7a8b96", 0.7),
        "peaks": [(-24, 4.0, 36)],
        "ground": "basalt",
        "pal": {"a": "#5d6870", "b": "#6a757d", "joint": "#454e56"},
        "sea": (26, "#31596c", "#1f3f50"),
        "clouds": [(-150, 24, 34), (-90, 16, 24), (60, 22, 28), (130, 14, 22)],
        "objects": [
            ("glass", 0, 9, 13, 18.0, 9.5), ("lighthouse", 0, -16, 10, 3.6, 9.0),
            ("lamp", 0, -8, 10, 0.6, 4.6), ("lamp", 0, 10, 8, 0.6, 4.6),
            ("lamp", 0, -2.6, 6.2, 0.6, 4.6), ("lamp", 0, 2.7, 6.6, 0.6, 4.6),
            ("person", 2, 2, 11, 0.6, 1.8),
            ("bush", 0, -13, 5, 1.8, 1.1), ("person", 0, -6, 14, 0.6, 1.75),
            ("rock", 1, -4.5, 5.8, 1.9, 1.0), ("rock", 1, 4.3, 7.2, 1.6, 0.9),
            ("rock", 1, -1.4, 9.8, 2.2, 1.15), ("bush", 0, 3.6, 12, 1.7, 1.05),
        ],
    },
]


# ---------------------------------------------------------------- 渲染

def sky_layer(scene, yaw, pitch):
    zen = hexc(scene["sky"][0])
    hor = hexc(scene["sky"][1])
    y2 = yaw[None, :]
    p2 = pitch[:, None]
    t = np.clip(p2 / 90.0, 0, 1) ** 0.62
    sky = mix(hor, zen, t[..., None])

    sy, sp, color, strength = scene["sun"]
    yr = np.radians(y2)
    pr = np.radians(p2)
    dy = np.cos(pr) * np.sin(yr)
    dz = np.cos(pr) * np.cos(yr)
    dyv = np.sin(pr)
    sun_y = math.radians(sy)
    sun_p = math.radians(sp)
    sdir = (math.cos(sun_p) * math.sin(sun_y), math.sin(sun_p), math.cos(sun_p) * math.cos(sun_y))
    cosang = np.clip(dy * sdir[0] + dyv * sdir[1] + dz * sdir[2], -1, 1)
    ang = np.degrees(np.arccos(cosang))
    glow = np.exp(-(ang / 5.0) ** 2) * 0.9 + np.exp(-(ang / 16.0) ** 2) * 0.32
    s = hexc(color)
    sky = sky + (s - sky) * np.clip(glow * strength, 0, 1)[..., None]
    return np.clip(sky, 0, 1)


def mountain_layer(scene, img, yaw, pitch):
    base, color, amp = scene["ridge"]
    if base <= 0:
        return img
    col = hexc(color)
    ridge = base + amp * (2.2 * np.sin(np.radians(yaw * 2.1 + 40))
                          + 1.1 * np.sin(np.radians(yaw * 5.3 + 150))
                          + 0.5 * np.sin(np.radians(yaw * 11.0 + 300)))
    for az, height, width in scene.get("peaks", []):
        delta = ((yaw - az + 180.0) % 360.0) - 180.0
        ridge = ridge + height * np.exp(-(delta / width) ** 2)
    ridge = np.clip(ridge, 0.4, None)[None, :]
    p2 = pitch[:, None]
    mask = (p2 >= 0) & (p2 < ridge)
    height_t = np.clip(p2 / np.maximum(ridge, 0.1), 0, 1)
    mcol = mix(col * 0.92, hexc(scene["fog"]), 0.18 + 0.55 * height_t[..., None])
    texture = 0.95 + 0.08 * np.sin(np.radians(yaw * 37.0))[None, :]
    return np.where(mask[..., None], np.clip(mcol * texture[..., None], 0, 1), img)


def value_noise(x, z, scale, seed=0.0):
    xf = x / scale
    zf = z / scale
    xi = np.floor(xf)
    zi = np.floor(zf)
    tx = xf - xi
    tz = zf - zi
    tx = tx * tx * (3 - 2 * tx)
    tz = tz * tz * (3 - 2 * tz)
    a = h01(xi, zi, seed)
    b = h01(xi + 1, zi, seed)
    c = h01(xi, zi + 1, seed)
    d = h01(xi + 1, zi + 1, seed)
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz


def ground_layer(scene, yaw, pitch, cx, cz):
    y2 = yaw[None, :]
    p2 = pitch[:, None]
    d = CAM_H / np.tan(np.radians(np.maximum(-p2, 0.02)))
    d = np.minimum(d, 320.0)
    yr = np.radians(y2)
    gx = cx + np.sin(yr) * d
    gz = cz + np.cos(yr) * d

    pal = {k: hexc(v) for k, v in scene["pal"].items()}
    kind = scene["ground"]
    far = np.clip(d / 26.0, 0, 1)
    # 让花纹与机位错开，避免站在接缝正上方时出现贯穿画面的竖线
    gxo = gx + 0.19
    gzo = gz + 0.37
    # 近处用细噪声，远处过渡到大块噪声，避免高频细节在远处变成噪点
    n_fine = value_noise(gxo, gzo, 0.33, 2.1)
    n_mid = value_noise(gxo, gzo, 1.25, 5.7)
    n_big = value_noise(gxo, gzo, 4.5, 8.3)
    n = mix(n_fine, n_mid, far) * 0.72 + n_big * 0.28 * far

    if kind == "paving":
        cell = 0.72
        half = 0.013
        tile_v = h01(np.floor(gxo / cell), np.floor(gzo / cell), 4.4)
        grid = (np.mod(gxo, cell) < half) | (np.mod(gzo, cell) < half)
        grid_str = np.clip(1.15 - d / 45.0, 0, 1)
        col = mix(pal["a"], pal["b"], n[..., None])
        col = col * (0.92 + 0.14 * tile_v[..., None])
        col = col * (0.94 + 0.10 * n_mid[..., None])
        col = mix(col, pal["grout"], (grid[..., None] * grid_str[..., None]))
    elif kind == "stone":
        path = np.abs(gxo) < 1.15
        joint = np.mod(gzo + 200, 0.9) < 0.02
        joint = joint | (np.mod(gxo + 200, 0.62) < 0.018)
        joint = joint & path
        joint_str = np.clip(1.1 - d / 50.0, 0, 1) * 0.75
        stone = mix(pal["stone_a"], pal["stone_b"], n[..., None])
        stone = mix(stone, pal["joint"], joint[..., None] * joint_str[..., None])
        clump = smoothstep((value_noise(gxo, gzo, 1.9, 6.2) - 0.5) * 3.0)
        moss = mix(pal["moss_a"], pal["moss_b"], n[..., None]) * (0.9 + 0.15 * n_mid[..., None])
        moss = mix(moss, pal["moss_a"] * 0.8, (clump * 0.45)[..., None])
        edge = smoothstep((1.2 - np.abs(gxo)) / 0.18)
        col = mix(moss, stone, edge[..., None])
    elif kind == "dirt":
        col = mix(pal["a"], pal["b"], n[..., None])
        lumps = smoothstep((value_noise(gxo, gzo, 1.7, 3.3) - 0.55) * 4.0)
        col = mix(col, pal["stone"], (lumps * 0.35)[..., None])
        col = col * (0.94 + 0.10 * n_mid[..., None])
        track = smoothstep((1.15 - np.abs(gxo)) / 0.55)
        col = col * (1.0 - 0.09 * track[..., None])
        rut = smoothstep((0.12 - np.abs(np.abs(gxo) - 0.6)) / 0.12)
        col = col * (1.0 - 0.07 * rut[..., None])
    else:  # basalt
        cell = 1.2
        half = 0.018
        grid = (np.mod(gxo, cell) < half) | (np.mod(gzo, cell) < half)
        grid_str = np.clip(0.95 - d / 32.0, 0, 1) * 0.7
        col = mix(pal["a"], pal["b"], n[..., None]) * (0.93 + 0.12 * n_mid[..., None])
        col = mix(col, pal["joint"], grid[..., None] * grid_str[..., None])
        wet = smoothstep((value_noise(gxo, gzo, 3.0, 5.1) - 0.6) * 5.0)
        col = col * (1.0 + 0.12 * wet[..., None])

    if scene["sea"]:
        sea_d, shallow, deep = scene["sea"]
        water = d > sea_d
        wt = np.clip((d - sea_d) / 150.0, 0, 1)[..., None]
        wave = 0.9 + 0.1 * np.sin(gx * 1.3 + gz * 0.7) * np.sin(gz * 1.9 - gx * 0.5)
        wcol = mix(hexc(shallow), hexc(deep), wt) * wave[..., None]
        shore = (d > sea_d) & (d < sea_d + 1.4)
        wcol = np.where(shore[..., None], wcol * 1.25, wcol)
        col = np.where(water[..., None], wcol, col)

    fogt = smoothstep((d - 18.0) / 130.0)[..., None]
    col = mix(col, hexc(scene["fog"]), fogt * 0.88)
    return np.clip(col, 0, 1)


def render_base(scene, cx, cz):
    yaw = ((np.arange(W) + 0.5) / W - 0.5) * 360.0
    pitch = (0.5 - (np.arange(H) + 0.5) / H) * 180.0
    img = sky_layer(scene, yaw, pitch)
    img = mountain_layer(scene, img, yaw, pitch)
    ground = ground_layer(scene, yaw, pitch, cx, cz)
    ground_mask = (pitch[:, None] < 0.05)
    img = np.where(ground_mask[..., None], ground, img)
    # 轻微抖动，减轻 JPEG 天空条带
    img = np.clip(img + np.random.default_rng(7).normal(0, 0.0035, img.shape).astype(_np_float), 0, 1)
    return Image.fromarray((img * 255).astype(np.uint8), "RGB")


def paste_sky_sprite(base, sprite, yaw_deg, pitch_deg, size_deg):
    sw, sh = sprite.size
    wpx = max(4, int(round(size_deg / 360.0 * W)))
    hpx = max(4, int(round(wpx * sh / sw)))
    spr = sprite.resize((wpx, hpx), Image.LANCZOS)
    u = (yaw_deg / 360.0 + 0.5) * W
    v = (0.5 - pitch_deg / 180.0) * H
    x = int(round(u - wpx / 2))
    y = int(round(v - hpx / 2))
    for ox in (-W, 0, W):
        base.paste(spr, (x + ox, y), spr)


def paste_billboard(base, sprite, cam, obj, dist):
    ox, oy, w, h, base_h, variant = obj
    sw, sh = sprite.size
    ang = math.degrees(math.atan2(ox - cam[0], oy - cam[1]))
    if dist < 1.5:
        return
    p_base = math.degrees(math.atan2(base_h - CAM_H, dist))
    p_top = math.degrees(math.atan2(base_h + h - CAM_H, dist))
    v_base = (0.5 - p_base / 180.0) * H
    v_top = (0.5 - p_top / 180.0) * H
    hpx = v_base - v_top
    wpx = (w / dist) * (W / (2 * math.pi))
    if hpx < 2 or wpx < 2:
        return
    wpx = min(wpx, W * 1.5)
    hpx = min(hpx, H * 1.5)
    spr = sprite.resize((max(2, int(round(wpx))), max(2, int(round(hpx)))), Image.LANCZOS)
    u = (ang / 360.0 + 0.5) * W
    x = int(round(u - spr.size[0] / 2))
    y = int(round(v_top))
    if base_h <= 0.01:
        rw = max(4.0, wpx * 0.36)
        rh = max(2.0, wpx * 0.055)
        sh = Image.new("RGBA", (max(2, int(rw * 2)), max(2, int(rh * 2))), (0, 0, 0, 0))
        ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, sh.height - 1], fill=(24, 20, 15, 80))
        for off in (-W, 0, W):
            base.paste(sh, (int(u - rw) + off, int(v_base - rh)), sh)
    for off in (-W, 0, W):
        base.paste(spr, (x + off, y), spr)


def render_scene(scene, cx, cz):
    img = render_base(scene, cx, cz).convert("RGBA")
    for yaw_deg, pitch_deg, size in scene["clouds"]:
        cloud = get_sprite("cloud", int(abs(yaw_deg)) % 5)
        paste_sky_sprite(img, cloud, yaw_deg, pitch_deg, size)

    items = []
    for kind, variant, x, y, w, h in scene["objects"]:
        dist = math.hypot(x - cx, y - cz)
        base_h = 0.0
        if kind == "balloon":
            base_h = 10.0 + (abs(x) + abs(y)) * 0.12
        items.append((dist, kind, variant, x, y, w, h, base_h))
    items.sort(key=lambda it: -it[0])
    for dist, kind, variant, x, y, w, h, base_h in items:
        spr = get_sprite(kind, variant)
        paste_billboard(img, spr, (cx, cz), (x, y, w, h, base_h, variant), dist)

    return img.convert("RGB")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    positions = []
    i = 1
    for y in (6.0, 0.0, -6.0):
        for x in (-6.0, 0.0, 6.0):
            positions.append((i, x, y))
            i += 1
    for scene in SCENES:
        folder = os.path.join(OUT_DIR, scene["slug"])
        os.makedirs(folder, exist_ok=True)
        for idx, x, y in positions:
            np.random.seed(20261128 + idx)
            im = render_scene(scene, x, y)
            path = os.path.join(folder, f"n{idx}.jpg")
            im.save(path, quality=84, optimize=True, progressive=True)
            print(f"written {scene['slug']}/n{idx}.jpg  "
                  f"{os.path.getsize(path) / 1024:.0f} KB  cam=({x:g},{y:g})")


if __name__ == "__main__":
    main()
