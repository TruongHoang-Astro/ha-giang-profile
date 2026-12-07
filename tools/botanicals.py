#!/usr/bin/env python3
"""Vẽ bộ hoa lá SVG cho hồ sơ Hà Giang và chèn vào index.html.

Chạy lại sau khi chỉnh:  python3 tools/botanicals.py
Mỗi hình nằm giữa cặp marker <!-- bot:ten --> … <!-- /bot:ten --> trong index.html.
Không dùng thuộc tính style (CSP chặn style inline): màu là thuộc tính fill/stroke của SVG,
nhịp nở hoa do class g1…g9 (theo cây) và f1…f12 (theo bông) quyết định trong styles.css.
"""
import math
import pathlib
import random
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Bảng màu hoa: dịu, ngả bột như bình hoa trong ảnh mẫu; đỏ đô vẫn chỉ dành cho chữ
C = dict(
    lilac='#B9A6D2', lilac2='#9C86BD', lilac3='#D6CBE6', blue='#A9B5D8',
    blush='#E9C4C8', blush2='#D7A0A9', apricot='#EBAA80', apricot2='#D4835A',
    cream='#FBF7F1', creamline='#D9CAB7', ochre='#CC9E4E', center='#F4EEE5',
    sage='#9AA683', sage2='#75835F', leaf='#5F6E4E', leaf2='#4C5A3E', stem='#7F8B68',
    lotus='#EDB7C0', lotus2='#D88D9C',
)


def n(v):
    s = f"{v:.1f}"
    if s.endswith('.0'):
        s = s[:-2]
    return '0' if s in ('-0', '') else s


def tf(x, y, r=0.0):
    t = f"translate({n(x)} {n(y)})"
    if abs(r) > .05:
        t += f" rotate({n(r)})"
    return t


def bez(p, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = p
    u = 1 - t
    return (u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
            u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3)


def dbez(p, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = p
    u = 1 - t
    return (3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2),
            3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (y3 - y2))


def heading(p, t):
    """Góc (độ) để một hình vẽ hướng lên (0,-1) xoay theo tiếp tuyến."""
    dx, dy = dbez(p, t)
    return math.degrees(math.atan2(dx, -dy))


def normal(p, t):
    dx, dy = dbez(p, t)
    l = math.hypot(dx, dy) or 1
    return (-dy / l, dx / l)


def petal(L, W):
    """Cánh hoa giọt nước, gốc ở (0,0), chóp hướng lên."""
    return (f"M0 0C{n(W)} {n(-L * .25)} {n(W * .85)} {n(-L * .85)} 0 {n(-L)}"
            f"C{n(-W * .85)} {n(-L * .85)} {n(-W)} {n(-L * .25)} 0 0Z")


def leaf_d(L, W, bend=0.0):
    return (f"M0 0C{n(W)} {n(-L * .3)} {n(W * .55 + bend)} {n(-L * .8)} {n(bend)} {n(-L)}"
            f"C{n(-W * .55 + bend)} {n(-L * .8)} {n(-W)} {n(-L * .3)} 0 0Z")


class Art:
    def __init__(self, seed):
        self.r = random.Random(seed)
        self.k = 0

    def fk(self):
        self.k = self.k % 12 + 1
        return f"f{self.k}"

    def bloom(self, x, y, rot, inner, kind='fl'):
        return f'<g transform="{tf(x, y, rot)}"><g class="{kind} {self.fk()}">{inner}</g></g>'

    @staticmethod
    def stem(p, col, w=1.6):
        (x0, y0), (x1, y1), (x2, y2), (x3, y3) = p
        d = f"M{n(x0)} {n(y0)}C{n(x1)} {n(y1)} {n(x2)} {n(y2)} {n(x3)} {n(y3)}"
        return (f'<path class="st" pathLength="1" d="{d}" fill="none" stroke="{col}" '
                f'stroke-width="{n(w)}" stroke-linecap="round"/>')


def plant(g, *parts):
    return f'<g class="pl g{g}">' + ''.join(parts) + '</g>'


# ---------- Bộ phận ----------

def floret(s, col, center=C['center'], rot0=0.0):
    d = petal(s, s * .62)
    ps = ''.join(f'<path d="{d}" transform="rotate({n(rot0 + i * 72)})"/>' for i in range(5))
    return f'<g fill="{col}" fill-opacity=".92">{ps}</g><circle r="{n(s * .2)}" fill="{center}"/>'


def small_leaf(L, W, col):
    return f'<path d="{leaf_d(L, W)}" fill="{col}"/>'


def big_leaf(L, W, col, vein, bend=0.0):
    return (f'<path d="{leaf_d(L, W, bend)}" fill="{col}"/>'
            f'<path d="M0 -2Q{n(bend * .4 + W * .08)} {n(-L * .5)} {n(bend)} {n(-L + 4)}" '
            f'fill="none" stroke="{vein}" stroke-width="1"/>')


def orchid(s, col, lip):
    parts = [
        f'<path d="{petal(s, s * .34)}"/>',
        f'<path d="{petal(s * .9, s * .32)}" transform="rotate(128)"/>',
        f'<path d="{petal(s * .9, s * .32)}" transform="rotate(-128)"/>',
        f'<path d="{petal(s * .92, s * .74)}" transform="rotate(66)"/>',
        f'<path d="{petal(s * .92, s * .74)}" transform="rotate(-66)"/>',
    ]
    return (f'<g fill="{col}" fill-opacity=".93">' + ''.join(parts) + '</g>'
            f'<path d="{petal(s * .5, s * .3)}" transform="rotate(180)" fill="{lip}"/>'
            f'<circle r="{n(s * .13)}" fill="#F7E9D9"/>')


def white_bloom(R):
    a = petal(R, R * .78)
    b = petal(R * .68, R * .6)
    ring1 = ''.join(f'<path d="{a}" transform="rotate({i * 60})"/>' for i in range(6))
    ring2 = ''.join(f'<path d="{b}" transform="rotate({i * 72 + 30})"/>' for i in range(5))
    return (f'<g fill="{C["cream"]}" stroke="{C["creamline"]}" stroke-width=".7">{ring1}{ring2}</g>'
            f'<circle r="{n(R * .18)}" fill="#E7D8BE"/>')


def daisy(R):
    d = petal(R, R * .3)
    ps = ''.join(f'<path d="{d}" transform="rotate({n(i * 32.7)})"/>' for i in range(11))
    return (f'<g fill="{C["cream"]}" stroke="{C["creamline"]}" stroke-width=".5">{ps}</g>'
            f'<circle r="{n(R * .32)}" fill="{C["ochre"]}"/>')


# ---------- Cây ----------

def delphinium(a, g, bx, by, H, lean, cols, n_fl=9, s0=13.0, leaves=True):
    P = [(bx, by), (bx + lean * .15, by - H * .38), (bx + lean * .55, by - H * .72), (bx + lean, by - H)]
    out = [a.stem(P, C['stem'], 1.7)]
    if leaves:
        for t, side in ((.1, 1), (.18, -1), (.27, 1)):
            x, y = bez(P, t)
            out.append(a.bloom(x, y, heading(P, t) + side * 52, small_leaf(H * .15, H * .03, C['sage']), 'lf'))
    fl = []
    for i in range(n_fl):
        t = .4 + .5 * i / max(1, n_fl - 1)
        s = s0 * (1 - .5 * i / max(1, n_fl - 1))
        x, y = bez(P, t)
        nx, ny = normal(P, t)
        side = 1 if i % 2 else -1
        ox = x + nx * side * s * .55 + a.r.uniform(-1.2, 1.2)
        oy = y + ny * side * s * .55
        fl.append(a.bloom(ox, oy, a.r.uniform(0, 72), floret(s, cols[i % len(cols)])))
    for j in range(4):
        t = .92 + .025 * j
        x, y = bez(P, t)
        nx, ny = normal(P, t)
        side = 1 if j % 2 else -1
        fl.append(a.bloom(x + nx * side * 2, y + ny * side * 2, heading(P, t) + side * 20,
                          f'<ellipse rx="{n(s0 * .17)}" ry="{n(s0 * .3)}" cy="{n(-s0 * .25)}" fill="{C["lilac3"]}"/>'))
    out += reversed(fl)
    return plant(g, *out)


def spike(a, g, bx, by, H, lean, col, rows=10):
    """Oải hương / veronica: đầu bông nhỏ dày."""
    P = [(bx, by), (bx + lean * .2, by - H * .4), (bx + lean * .6, by - H * .75), (bx + lean, by - H)]
    out = [a.stem(P, C['stem'], 1.2)]
    for i in range(rows):
        t = .55 + .45 * i / (rows - 1)
        x, y = bez(P, t)
        sz = 1 - .45 * i / (rows - 1)
        rx, ry = 2.4 * sz, 3.8 * sz
        inner = (f'<ellipse cx="{n(-2.6 * sz)}" rx="{n(rx)}" ry="{n(ry)}" transform="rotate(-24)" fill="{col}"/>'
                 f'<ellipse cx="{n(2.6 * sz)}" rx="{n(rx)}" ry="{n(ry)}" transform="rotate(24)" fill="{col}"/>')
        out.append(a.bloom(x, y, heading(P, t), inner))
    return plant(g, *out)


def orchid_spray(a, g, P, n_fl, s0, col=C['apricot'], lip=C['apricot2']):
    out = [a.stem(P, C['sage2'], 1.5)]
    fl = []
    for i in range(n_fl):
        t = .32 + .62 * i / max(1, n_fl - 1)
        s = s0 * (1 - .45 * i / max(1, n_fl - 1))
        x, y = bez(P, t)
        nx, ny = normal(P, t)
        x, y = x + nx * s * .35, y + ny * s * .35
        if i >= n_fl - 2:
            fl.append(a.bloom(x, y, heading(P, t),
                              f'<ellipse rx="{n(s * .32)}" ry="{n(s * .45)}" fill="{col}" fill-opacity=".9"/>'))
        else:
            fl.append(a.bloom(x, y, a.r.uniform(-25, 25), orchid(s, col, lip)))
    out += fl
    return plant(g, *out)


def puff(a, g, cx, cy, R, cols, count=13):
    out = []
    d = petal(R * .27, R * .23)
    for _ in range(count):
        ang = a.r.uniform(0, math.tau)
        rr = R * math.sqrt(a.r.uniform(0, 1)) * .82
        x, y = cx + rr * math.cos(ang), cy + rr * math.sin(ang) * .85
        col = a.r.choice(cols)
        ps = ''.join(f'<path d="{d}" transform="rotate({i * 90})"/>' for i in range(4))
        out.append(a.bloom(x, y, a.r.uniform(0, 90),
                           f'<g fill="{col}" fill-opacity=".92">{ps}</g><circle r="{n(R * .05)}" fill="{C["center"]}"/>'))
    return plant(g, *out)


def fern(a, g, P, pairs, L0, col=C['sage']):
    out = [a.stem(P, C['sage2'], 1.1)]
    for i in range(pairs):
        t = .1 + .86 * i / pairs
        L = L0 * (1 - .72 * i / pairs)
        x, y = bez(P, t)
        h = heading(P, t)
        out.append(a.bloom(x, y, h + 60, small_leaf(L, L * .2, col), 'lf'))
        out.append(a.bloom(x, y, h - 60, small_leaf(L, L * .2, col), 'lf'))
    return plant(g, *out)


def grass(a, x, by, H, bend, w, col):
    d = (f"M{n(-w)} 0Q{n(-w + bend * .45)} {n(-H * .5)} {n(bend)} {n(-H)}"
         f"Q{n(w * .4 + bend * .5)} {n(-H * .5)} {n(w)} 0Z")
    return a.bloom(x, by, 0, f'<path d="{d}" fill="{col}"/>', 'lf')


def grass_tuft(a, g, x0, x1, by, count, hmin, hmax):
    blades = []
    for _ in range(count):
        x = a.r.uniform(x0, x1)
        H = a.r.uniform(hmin, hmax)
        blades.append(grass(a, x, by, H, a.r.uniform(-H * .28, H * .28), a.r.uniform(1.6, 3),
                            a.r.choice([C['sage'], C['sage2'], C['stem'], C['leaf']])))
    return plant(g, *blades)


def daisy_stem(a, g, bx, by, H, lean, R):
    P = [(bx, by), (bx + lean * .3, by - H * .4), (bx + lean * .7, by - H * .8), (bx + lean, by - H)]
    x, y = bez(P, 1)
    return plant(g, a.stem(P, C['stem'], 1.1), a.bloom(x, y, a.r.uniform(-15, 15), daisy(R)))


def vase(cx, by, h, w, gid):
    bw, nw = w * .6, w * .5

    def side(sg):
        return [(cx + sg * w * .5, by - h * .45), (cx + sg * w * .31, by - h * .82), (cx + sg * nw * .5, by - h * .93)]

    L, R = side(-1), side(1)
    d = (f"M{n(cx - bw / 2)} {n(by)}"
         f"C{n(cx - w * .52)} {n(by - h * .12)} {n(L[0][0])} {n(by - h * .3)} {n(L[0][0])} {n(L[0][1])}"
         f"C{n(L[0][0])} {n(by - h * .65)} {n(L[1][0])} {n(L[1][1])} {n(L[2][0])} {n(L[2][1])}"
         f"L{n(cx - w * .29)} {n(by - h)}L{n(cx + w * .29)} {n(by - h)}L{n(R[2][0])} {n(R[2][1])}"
         f"C{n(R[1][0])} {n(R[1][1])} {n(R[0][0])} {n(by - h * .65)} {n(R[0][0])} {n(R[0][1])}"
         f"C{n(R[0][0])} {n(by - h * .3)} {n(cx + w * .52)} {n(by - h * .12)} {n(cx + bw / 2)} {n(by)}Z")
    rnd = random.Random(gid)
    dots = ''.join(
        f'<circle cx="{n(cx + rnd.uniform(-w * .38, w * .38))}" cy="{n(by - rnd.uniform(h * .08, h * .85))}" '
        f'r="{n(rnd.uniform(.5, 1.1))}"/>' for _ in range(26))
    return (f'<defs><linearGradient id="{gid}" x1="0" x2="1" y1="0" y2="0">'
            f'<stop offset="0" stop-color="#FDFAF5"/><stop offset=".55" stop-color="#F1E9DE"/>'
            f'<stop offset="1" stop-color="#D9CCBB"/></linearGradient></defs>'
            f'<g class="vz">'
            f'<ellipse cx="{n(cx + 10)}" cy="{n(by + 1)}" rx="{n(w * .78)}" ry="7" fill="#3B2A21" fill-opacity=".13"/>'
            f'<path d="{d}" fill="url(#{gid})" stroke="#CDBFAD" stroke-width=".8"/>'
            f'<g fill="#CBBCA8" fill-opacity=".8">{dots}</g>'
            f'<path d="M{n(cx - w * .29)} {n(by - h)}h{n(w * .58)}" stroke="#BBAA95" stroke-width="1.4"/>'
            f'</g>')


def svg(cls, vb, body, label=''):
    return (f'<svg class="botan {cls}" viewBox="{vb}" aria-hidden="true" focusable="false">'
            f'{body}</svg>')


# ---------- Bố cục ----------

def corner_rise(seed, tall=1.0):
    """Khóm hoa mọc lên từ góc dưới bên phải trang (lật ngang bằng CSS cho góc trái)."""
    a = Art(seed)
    W, B = 320, 440
    k = tall
    parts = [
        grass_tuft(a, 1, 60, 320, B, 14, 70 * k, 190 * k),
        fern(a, 1, [(300, B), (250, B - 120 * k), (180, B - 200 * k), (120, B - 220 * k)], 13, 24),
        delphinium(a, 2, 250, B, 380 * k, -40, [C['lilac'], C['lilac2'], C['lilac']], n_fl=12, s0=16),
        delphinium(a, 3, 290, B, 300 * k, -70, [C['blush'], C['lilac3'], C['blush2']], n_fl=10, s0=14),
        spike(a, 3, 205, B, 250 * k, -30, C['lilac2'], 12),
        orchid_spray(a, 4, [(300, B - 10), (240, B - 110 * k), (160, B - 150 * k), (110, B - 120 * k)], 6, 18),
        puff(a, 5, 270, B - 40, 34, [C['blush'], C['blush2'], C['lilac3']], 14),
        plant(6, a.bloom(225, B - 56, 8, white_bloom(20)), a.bloom(300, B - 92, -12, white_bloom(16))),
        daisy_stem(a, 6, 150, B, 110 * k, -12, 11),
        grass_tuft(a, 7, 120, 320, B, 12, 40, 100 * k),
    ]
    return ''.join(parts), f'0 0 {W} {B}'


def corner_hero():
    body, vb = corner_rise(61, 1.0)
    return svg('corner corner--hero sway', vb, body)


def corner_duan():
    body, vb = corner_rise(67, .82)
    return svg('corner corner--duan sway', vb, body)


def hanging():
    """Chùm hoa tím rủ xuống từ mép trên (như rủ từ mép bàn gỗ) ở góc trên bên phải."""
    a = Art(71)
    W, T = 360, 0
    parts = [
        plant(1,
              a.bloom(250, T, 150, big_leaf(120, 30, C['leaf'], C['sage2'], -8), 'lf'),
              a.bloom(320, T, -160, big_leaf(100, 26, C['leaf2'], C['sage2'], 6), 'lf'),
              a.bloom(190, T, 120, big_leaf(90, 22, C['leaf2'], C['sage2'], 6), 'lf')),
        fern(a, 1, [(300, T), (250, T + 70), (170, T + 110), (100, T + 104)], 12, 20),
        fern(a, 2, [(340, T), (350, T + 90), (330, T + 170), (300, T + 210)], 11, 18),
        delphinium(a, 2, 280, T, -250, -20, [C['lilac'], C['lilac2'], C['lilac']], n_fl=11, s0=14, leaves=False),
        delphinium(a, 3, 230, T, -190, -36, [C['lilac3'], C['lilac'], C['lilac3']], n_fl=9, s0=12, leaves=False),
        delphinium(a, 4, 326, T, -170, 6, [C['blush'], C['lilac3'], C['blush2']], n_fl=8, s0=11, leaves=False),
        puff(a, 5, 300, T + 30, 30, [C['blush'], C['lilac3'], C['blush2']], 12),
        plant(6, a.bloom(255, T + 40, 170, white_bloom(18))),
    ]
    return svg('corner corner--hang hang sway', f'0 0 {W} 280', ''.join(parts))


def bouquet():
    """Bình hoa trong cột trống của mục Năng lực, như bình hoa trên bàn ở ảnh mẫu."""
    a = Art(11)
    cx, base = 190, 548
    mouth = base - 170
    parts = [
        plant(1,
              a.bloom(cx + 14, mouth + 6, 58, big_leaf(170, 40, C['leaf'], C['sage2'], 10), 'lf'),
              a.bloom(cx - 12, mouth + 4, -60, big_leaf(120, 30, C['leaf2'], C['sage2'], -8), 'lf')),
        fern(a, 1, [(cx - 6, mouth), (cx - 60, mouth - 70), (cx - 130, mouth - 100), (cx - 170, mouth - 86)], 12, 22),
        fern(a, 2, [(cx + 8, mouth), (cx + 70, mouth - 90), (cx + 140, mouth - 140), (cx + 176, mouth - 128)], 12, 21),
        delphinium(a, 2, cx - 6, mouth, 330, -28, [C['lilac'], C['lilac2'], C['lilac']], n_fl=11, s0=15, leaves=False),
        delphinium(a, 3, cx + 10, mouth, 300, 34, [C['lilac2'], C['lilac'], C['lilac3']], n_fl=10, s0=14, leaves=False),
        delphinium(a, 4, cx + 22, mouth, 238, 92, [C['blush'], C['lilac3'], C['blush2']], n_fl=8, s0=12, leaves=False),
        spike(a, 4, cx - 16, mouth, 250, -96, C['lilac2'], 11),
        spike(a, 5, cx + 4, mouth, 280, 8, C['lilac3'], 11),
        puff(a, 5, cx + 40, mouth - 18, 34, [C['blue'], C['lilac3'], C['blue']], 14),
        puff(a, 6, cx - 34, mouth - 40, 30, [C['blush'], C['blush2'], C['blush']], 13),
        puff(a, 6, cx + 8, mouth - 92, 24, [C['blush'], C['lilac3']], 10),
        plant(7,
              a.bloom(cx - 4, mouth - 30, 10, white_bloom(21)),
              a.bloom(cx + 50, mouth - 62, -12, white_bloom(17))),
        orchid_spray(a, 7, [(cx - 20, mouth + 2), (cx - 70, mouth + 10), (cx - 120, mouth + 50), (cx - 150, mouth + 118)], 6, 17),
        orchid_spray(a, 8, [(cx - 8, mouth), (cx - 30, mouth + 20), (cx - 60, mouth + 60), (cx - 74, mouth + 98)], 4, 14),
        vase(cx, base, 170, 118, 'vaseg'),
    ]
    return svg('bouquet sway', '0 0 380 560', ''.join(parts))


def vine():
    """Dây leo chạy dọc đường kẻ của Quy trình: nụ → hé nở → nở trọn ở ba bước."""
    a = Art(23)
    W, Y = 1200, 60
    segs = [(0, Y), (130, Y - 22), (270, Y + 18), (414, Y), (560, Y - 20), (690, Y + 18),
            (829, Y), (960, Y - 18), (1090, Y + 14), (1196, Y - 6)]
    d = f"M{n(segs[0][0])} {n(segs[0][1])}"
    for i in range(1, len(segs)):
        x0, y0 = segs[i - 1]
        x1, y1 = segs[i]
        d += f"C{n(x0 + (x1 - x0) * .5)} {n(y0)} {n(x0 + (x1 - x0) * .5)} {n(y1)} {n(x1)} {n(y1)}"
    out = [f'<path class="st" pathLength="1" d="{d}" fill="none" stroke="{C["sage2"]}" stroke-width="1.4" stroke-linecap="round"/>']
    leaves = []
    for i in range(1, len(segs)):
        x0, y0 = segs[i - 1]
        x1, y1 = segs[i]
        for t in (.3, .7):
            P = [(x0, y0), (x0 + (x1 - x0) * .5, y0), (x0 + (x1 - x0) * .5, y1), (x1, y1)]
            x, y = bez(P, t)
            h = heading(P, t)
            side = 1 if (i + (t > .5)) % 2 else -1
            L = a.r.uniform(14, 22)
            leaves.append(a.bloom(x, y, h + side * 58, small_leaf(L, L * .32, a.r.choice([C['sage'], C['sage2']])), 'lf'))
    out.append(plant(1, *leaves))
    # ba mốc: nụ, hé nở, nở trọn
    bud = (f'<path d="{petal(20, 8)}" fill="{C["blush2"]}"/>'
           f'<path d="{petal(14, 6)}" transform="rotate(-24)" fill="{C["sage"]}"/>'
           f'<path d="{petal(14, 6)}" transform="rotate(24)" fill="{C["sage"]}"/>')
    half = (f'<path d="{petal(20, 11)}" transform="rotate(-30)" fill="{C["blush"]}"/>'
            f'<path d="{petal(20, 11)}" transform="rotate(30)" fill="{C["blush"]}"/>'
            f'<path d="{petal(22, 9)}" fill="{C["blush2"]}"/>'
            f'<path d="{petal(12, 6)}" transform="rotate(180)" fill="{C["sage"]}"/>')
    full = floret(19, C['blush'], C['ochre']) + f'<g transform="rotate(36)">{floret(11, C["blush2"], C["ochre"])}</g>'
    out.append(f'<g transform="{tf(6, Y - 8)}"><g class="fl node n1">{bud}</g></g>')
    out.append(f'<g transform="{tf(414, Y - 10)}"><g class="fl node n2">{half}</g></g>')
    out.append(f'<g transform="{tf(829, Y - 2)}"><g class="fl node n3">{full}</g></g>')
    return svg('vine', f'0 0 {W} 120', ''.join(out))


def specimen(kind):
    """Tiêu bản hoa ép cho từng dự án, có mẩu băng dính giấy."""
    a = Art({'hotel': 31, 'spa': 37, 'travel': 41}[kind])
    tape = '<rect x="-22" y="-7" width="44" height="14" fill="#EADFCF" fill-opacity=".85" transform="{t}"/>'
    if kind == 'hotel':
        body = delphinium(a, 1, 52, 172, 160, 24, [C['lilac'], C['lilac2']], n_fl=7, s0=11)
        tp = tape.format(t=tf(58, 140, -18))
    elif kind == 'spa':
        body = (plant(1, a.bloom(62, 170, 34, big_leaf(80, 18, C['leaf'], C['sage2'], 4), 'lf'))
                + orchid_spray(a, 2, [(40, 172), (50, 110), (80, 60), (118, 40)], 5, 18))
        tp = tape.format(t=tf(48, 138, 12))
    else:
        bud = (f'<path d="{petal(44, 14)}" transform="rotate(-13)" fill="{C["lotus2"]}"/>'
               f'<path d="{petal(44, 14)}" transform="rotate(13)" fill="{C["lotus2"]}"/>'
               f'<path d="{petal(50, 15)}" fill="{C["lotus"]}"/>')
        P = [(70, 176), (66, 140), (60, 100), (64, 70)]
        leaf = (f'<ellipse rx="34" ry="13" fill="{C["sage"]}"/>'
                + ''.join(f'<path d="M0 0L{n(30 * math.cos(math.radians(k)))} {n(11 * math.sin(math.radians(k)))}" '
                          f'stroke="{C["sage2"]}" stroke-width=".8"/>' for k in range(0, 360, 40)))
        body = plant(1, a.stem(P, C['stem'], 1.8),
                     a.bloom(98, 138, 0, leaf, 'lf'),
                     a.bloom(64, 72, 4, bud))
        tp = tape.format(t=tf(68, 150, -8))
    return svg(f'specimen specimen--{kind}', '0 0 140 180', body + tp)


def spray():
    """Bụi hoa cỏ ở góc dưới mục Kết nối, khép lại trang."""
    a = Art(53)
    B = 320
    parts = [
        grass_tuft(a, 1, 0, 400, B, 16, 60, 170),
        fern(a, 2, [(40, B), (60, B - 90), (110, B - 160), (150, B - 180)], 12, 20),
        delphinium(a, 3, 96, B, 290, 30, [C['lilac'], C['lilac2']], n_fl=10, s0=13),
        delphinium(a, 4, 200, B, 220, 40, [C['blush'], C['lilac3'], C['blush2']], n_fl=8, s0=11),
        spike(a, 4, 150, B, 230, 18, C['lilac2']),
        orchid_spray(a, 5, [(250, B), (270, B - 80), (320, B - 120), (370, B - 112)], 5, 15),
        daisy_stem(a, 5, 30, B, 120, 6, 10),
        daisy_stem(a, 6, 300, B, 96, 10, 9),
        grass_tuft(a, 7, 0, 420, B, 14, 30, 80),
    ]
    return svg('spray sway', f'0 0 420 {B}', ''.join(parts))


def petals():
    cols = [C['blush'], C['lilac'], C['apricot'], C['blush2'], C['lilac3'], C['blush'], C['apricot'], C['lilac2'], C['blush']]
    d = petal(24, 9)
    items = ''.join(
        f'<svg class="petal p{i + 1}" viewBox="-10 -26 20 28" focusable="false"><path d="{d}" fill="{c}"/></svg>'
        for i, c in enumerate(cols))
    return f'<div class="petals" aria-hidden="true">{items}</div>'


PARTS = {
    'corner-hero': corner_hero, 'corner-hang': hanging, 'corner-duan': corner_duan,
    'bouquet': bouquet, 'vine': vine, 'spray': spray, 'petals': petals,
    'spec-hotel': lambda: specimen('hotel'), 'spec-spa': lambda: specimen('spa'),
    'spec-travel': lambda: specimen('travel'),
}


def main():
    path = ROOT / 'index.html'
    html = path.read_text(encoding='utf-8')
    for name, fn in PARTS.items():
        pat = re.compile(rf'(<!-- bot:{re.escape(name)} -->)(.*?)(<!-- /bot:{re.escape(name)} -->)', re.S)
        if not pat.search(html):
            raise SystemExit(f'Thiếu marker bot:{name} trong index.html')
        html = pat.sub(lambda m: m.group(1) + fn() + m.group(3), html, count=1)
    path.write_text(html, encoding='utf-8')
    print('Đã vẽ:', ', '.join(PARTS))


if __name__ == '__main__':
    main()
