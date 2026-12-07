#!/usr/bin/env python3
"""Sinh hiệu ứng nét chữ "NR GLOBAL" → "Hà Giang" ở thanh đầu trang.

Đọc đường viền glyph thật từ 2 font OFL của Google Fonts. Font không được đóng gói vào site,
chỉ dùng lúc sinh:
  GreatVibes-Regular.ttf   https://github.com/google/fonts/tree/main/ofl/greatvibes
  CrimsonPro[wght].ttf     https://github.com/google/fonts/tree/main/ofl/crimsonpro

Chạy:  python3 tools/brand_morph.py <GreatVibes-Regular.ttf> <CrimsonPro[wght].ttf>
Ghi:   index.html   SVG giữa <!-- bm:svg --> … <!-- /bm:svg -->
       css/styles.css  kích thước SVG giữa /* bm:css */ … /* /bm:css */
       js/brand-morph-data.js  cặp nét (điểm nguồn, điểm đích, thứ tự) cho JS nội suy

Hệ toạ độ: 1 em cỡ chữ của .brand ("Hà Giang") = 1000 đơn vị; trục y = 0 là đường giữa ô
chữ, nơi hai dòng chữ cũ (line-height 1) cùng căn giữa.
"""
import json
import math
import re
import sys
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
EM = 1000
NAME = ('Hà Giang', 1.0, 0.0)              # chữ, cỡ (em của .brand), letter-spacing (em của chữ)
ORG = ('NR GLOBAL', 15 / 34.4, 0.42)        # .9375rem / 2.15rem, --track-wide
ORG_WGHT = 600


def kern_lookup(font):
    """Hàm (glyph trái, glyph phải) → chỉnh khoảng cách, đọc từ GPOS 'kern' (PairPos 1 và 2)."""
    subs = []
    if 'GPOS' in font:
        gpos = font['GPOS'].table
        idx = set()
        for fr in gpos.FeatureList.FeatureRecord:
            if fr.FeatureTag == 'kern':
                idx.update(fr.Feature.LookupListIndex)
        for i in sorted(idx):
            lk = gpos.LookupList.Lookup[i]
            for st in lk.SubTable:
                if lk.LookupType == 9:
                    if st.ExtensionLookupType != 2:
                        continue
                    st = st.ExtSubTable
                elif lk.LookupType != 2:
                    continue
                subs.append(st)

    def kern(a, b):
        for st in subs:
            cov = st.Coverage.glyphs
            if a not in cov:
                continue
            if st.Format == 1:
                for pvr in st.PairSet[cov.index(a)].PairValueRecord:
                    if pvr.SecondGlyph == b:
                        return getattr(pvr.Value1, 'XAdvance', 0) or 0
            elif st.Format == 2:
                c1 = st.ClassDef1.classDefs.get(a, 0)
                c2 = st.ClassDef2.classDefs.get(b, 0)
                v = st.Class1Record[c1].Class2Record[c2].Value1
                x = (getattr(v, 'XAdvance', 0) or 0) if v else 0
                if x:
                    return x
        return 0
    return kern


class Flat(BasePen):
    """Bút làm phẳng đường cong thành đa giác, đã biến đổi sang toạ độ SVG."""

    def __init__(self, glyph_set, tf):
        super().__init__(glyph_set)
        self.tf = tf
        self.contours = []
        self.cur = None

    def _moveTo(self, p):
        self.cur = [self.tf(p)]

    def _lineTo(self, p):
        self.cur.append(self.tf(p))

    def _curveToOne(self, p1, p2, p3):
        p0 = self._getCurrentPoint()
        for k in range(1, 13):
            t = k / 12
            m = 1 - t
            self.cur.append(self.tf((
                m ** 3 * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t ** 3 * p3[0],
                m ** 3 * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t ** 3 * p3[1])))

    def _qCurveToOne(self, p1, p2):
        p0 = self._getCurrentPoint()
        for k in range(1, 9):
            t = k / 8
            m = 1 - t
            self.cur.append(self.tf((
                m * m * p0[0] + 2 * m * t * p1[0] + t * t * p2[0],
                m * m * p0[1] + 2 * m * t * p1[1] + t * t * p2[1])))

    def _closePath(self):
        if self.cur and len(self.cur) > 2:
            self.contours.append(self.cur)
        self.cur = None

    _endPath = _closePath


def area(poly):
    return 0.5 * sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(len(poly)))


def perimeter(poly):
    return sum(math.dist(poly[i], poly[i - 1]) for i in range(len(poly)))


def resample(poly, n):
    pts = poly + [poly[0]]
    seg = [math.dist(pts[i], pts[i + 1]) for i in range(len(poly))]
    total = sum(seg)
    out, i, acc = [], 0, 0.0
    for k in range(n):
        want = total * k / n
        while i < len(seg) - 1 and acc + seg[i] < want:
            acc += seg[i]
            i += 1
        t = (want - acc) / seg[i] if seg[i] else 0
        out.append((pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
                    pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t))
    return out


def baseline(font, size):
    """Đường chân chữ, khi dòng chữ line-height 1 căn giữa ô (y = 0)."""
    o = font['OS/2']
    upm = font['head'].unitsPerEm
    if o.fsSelection & 128:
        asc, desc = o.sTypoAscender, o.sTypoDescender
    else:
        asc, desc = font['hhea'].ascent, font['hhea'].descent
    s = size / upm
    return -size / 2 + (size - (asc - desc) * s) / 2 + asc * s


def set_text(font, text, size, track):
    """Đặt chữ: trả về (danh sách contour kèm glyph, path SVG sạch, bề rộng)."""
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font['head'].unitsPerEm
    s = size / upm
    base = baseline(font, size)
    kern = kern_lookup(font)
    svg = SVGPathPen(gs, ntos=lambda v: str(round(v)))
    contours, x, prev = [], 0.0, None
    for gi, ch in enumerate(text):
        g = cmap[ord(ch)]
        if prev:
            x += kern(prev, g) * s
        x0 = x

        def tf(p, x0=x0):
            return (x0 + p[0] * s, base - p[1] * s)
        flat = Flat(gs, tf)
        gs[g].draw(flat)
        gs[g].draw(TransformPen(svg, (s, 0, 0, -s, x0, base)))
        polys = [c for c in flat.contours if abs(area(c)) > 4]
        if polys:
            big = max(polys, key=lambda c: abs(area(c)))
            for c in polys:
                contours.append({'pts': c, 'g': gi, 'hole': (area(c) > 0) != (area(big) > 0)})
        x += gs[g].width * s + track * size
        prev = g
    return contours, svg.getCommands(), x


def features(contours):
    xs = [p[0] for c in contours for p in c['pts']]
    lo, hi = min(xs), max(xs)
    for c in contours:
        n = len(c['pts'])
        c['cx'] = sum(p[0] for p in c['pts']) / n
        c['cy'] = sum(p[1] for p in c['pts']) / n
        c['nx'] = (c['cx'] - lo) / (hi - lo)
        c['size'] = math.sqrt(abs(area(c['pts']))) + 1


def cost(a, b):
    return abs(a['nx'] - b['nx']) + (0.35 if a['hole'] != b['hole'] else 0) \
        + 0.08 * abs(math.log(a['size'] / b['size']))


def align(a, b):
    """Xoay vòng (và đảo chiều nếu cần) các điểm của b cho khớp hình với a, tránh nét bị xoắn."""
    def norm(pts):
        n = len(pts)
        cx = sum(p[0] for p in pts) / n
        cy = sum(p[1] for p in pts) / n
        w = max(p[0] for p in pts) - min(p[0] for p in pts)
        h = max(p[1] for p in pts) - min(p[1] for p in pts)
        k = max(w, h, 1)
        return [((p[0] - cx) / k, (p[1] - cy) / k) for p in pts]
    na = norm(a)
    best = None
    for rev, cand in ((0, b), (1, b[::-1])):
        nb = norm(cand)
        n = len(na)
        for k in range(n):
            d = sum((na[i][0] - nb[(i + k) % n][0]) ** 2 + (na[i][1] - nb[(i + k) % n][1]) ** 2
                    for i in range(0, n, 2))
            if best is None or d < best[0]:
                best = (d, cand[k:] + cand[:k], rev)
    return best[1], best[2]


def pairs_for(src, dst):
    # Thứ tự bay nghiêng về vị trí chữ đích: mọi nét của một chữ đích đáp gần như cùng lúc
    gx = {}
    for c in dst:
        gx.setdefault(c['g'], []).append(c['nx'])
    gx = {g: sum(v) / len(v) for g, v in gx.items()}
    used = set()
    out = []
    for i, a in enumerate(src):
        j = min(range(len(dst)), key=lambda j: cost(a, dst[j]))
        used.add(j)
        out.append((i, j))
    for j, b in enumerate(dst):
        if j not in used:
            out.append((min(range(len(src)), key=lambda i: cost(src[i], b)), j))
    data = []
    for i, j in out:
        a, b = src[i], dst[j]
        n = max(40, min(120, round(max(perimeter(a['pts']), perimeter(b['pts'])) / 28)))
        pa = resample(a['pts'], n)
        pb, rev = align(pa, resample(b['pts'], n))
        data.append({
            's': round(0.3 * a['nx'] + 0.7 * gx[b['g']], 3),
            'ai': i,
            'bi': j,
            'ga': a['g'],
            'gb': b['g'],
            'r': rev,
            'a': [round(v) for p in pa for v in p],
            'b': [round(v) for p in pb for v in p],
        })
    data.sort(key=lambda d: d['s'])
    return data


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    vibes = TTFont(sys.argv[1])
    crimson = instantiateVariableFont(TTFont(sys.argv[2]), {'wght': ORG_WGHT})

    org, org_d, org_w = set_text(crimson, ORG[0], ORG[1] * EM, ORG[2])
    name, name_d, name_w = set_text(vibes, NAME[0], NAME[1] * EM, NAME[2])
    features(org)
    features(name)
    pairs = pairs_for(org, name)

    pts = [p for c in org + name for p in c['pts']]
    pad = 60
    x0 = math.floor(min(p[0] for p in pts)) - pad
    x1 = math.ceil(max(p[0] for p in pts)) + pad
    half = math.ceil(max(abs(p[1]) for p in pts)) + pad
    vb = [x0, -half, x1 - x0, 2 * half]

    svg = (f'<svg class="brand-morph" viewBox="{" ".join(map(str, vb))}" aria-hidden="true" focusable="false">'
           f'<path class="bm-from" d="{org_d}"/><path class="bm-to" d="{name_d}"/>'
           f'<path class="bm-rest-a" d=""/><path class="bm-rest-b" d=""/><path class="bm-flow" d=""/></svg>')
    html_p = ROOT / 'index.html'
    html = html_p.read_text(encoding='utf-8')
    html, n = re.subn(r'<!-- bm:svg -->.*?<!-- /bm:svg -->', lambda m: f'<!-- bm:svg -->{svg}<!-- /bm:svg -->', html, flags=re.S)
    assert n == 1, 'thiếu mốc <!-- bm:svg --> trong index.html'
    html_p.write_text(html, encoding='utf-8')

    css = (f'/* bm:css */\n.brand-morph {{ left: {vb[0] / EM:.3f}em; width: {vb[2] / EM:.3f}em; '
           f'height: {vb[3] / EM:.3f}em; }}\n/* /bm:css */')
    css_p = ROOT / 'css' / 'styles.css'
    text = css_p.read_text(encoding='utf-8')
    text, n = re.subn(r'/\* bm:css \*/.*?/\* /bm:css \*/', lambda m: css, text, flags=re.S)
    assert n == 1, 'thiếu mốc /* bm:css */ trong css/styles.css'
    css_p.write_text(text, encoding='utf-8')

    js = ('// Sinh bởi tools/brand_morph.py — không sửa tay.\n'
          '// Mỗi cặp: a = điểm nét của "NR GLOBAL" (contour ai), b = điểm nét tương ứng của "Hà Giang" (contour bi,\n'
          '// r = 1 nếu b đã bị đảo chiều để khớp a), ga/gb = chữ chứa nét, s = thứ tự bay (0 trái → 1 phải).\n'
          f'window.HG_BRAND_MORPH = {json.dumps({"vb": vb, "pairs": pairs}, separators=(",", ":"))};\n')
    (ROOT / 'js' / 'brand-morph-data.js').write_text(js, encoding='utf-8')
    print(f'NR GLOBAL: {len(org)} nét · Hà Giang: {len(name)} nét · {len(pairs)} cặp · '
          f'{sum(len(p["a"]) // 2 for p in pairs)} điểm · bề rộng {org_w:.0f} / {name_w:.0f}')


if __name__ == '__main__':
    main()
