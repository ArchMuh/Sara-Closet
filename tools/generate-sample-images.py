"""Generates the flat illustrations used by the SAMPLE wardrobe (assets/sample/*.png).

These are deliberately simple drawings, not photos, so nobody mistakes them for real garments.
Run: python3 tools/generate-sample-images.py   (needs Pillow)
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

W, H = 600, 750
SS = 2  # supersampling
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sample')


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(rgb, f):
    return tuple(max(0, min(255, int(c * f))) for c in rgb)


def canvas():
    return Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0))


def P(pts):
    return [(x * SS, y * SS) for x, y in pts]


def finish(img, name):
    img = img.resize((W, H), Image.LANCZOS)
    # soft drop shadow
    alpha = img.split()[3]
    shadow = Image.new('RGBA', img.size, (60, 40, 30, 0))
    shadow.putalpha(alpha.point(lambda a: int(a * 0.22)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    base = Image.new('RGBA', img.size, (0, 0, 0, 0))
    base.alpha_composite(shadow, (6, 10))
    base.alpha_composite(img)
    base.save(os.path.join(OUT, name + '.png'), optimize=True)


def fill_pattern(img, mask_pts, base, pattern=None, accent=None):
    """Fill polygon(s) with base colour and an optional pattern clipped to the shape."""
    mask = Image.new('L', img.size, 0)
    md = ImageDraw.Draw(mask)
    for pts in mask_pts:
        md.polygon(P(pts), fill=255)
    layer = Image.new('RGBA', img.size, base + (255,))
    ld = ImageDraw.Draw(layer)
    if pattern == 'stripes':
        for y in range(0, H * SS, 34 * SS):
            ld.rectangle([0, y, W * SS, y + 12 * SS], fill=accent + (255,))
    elif pattern == 'floral':
        rnd = random.Random(7)
        for _ in range(140):
            cx, cy = rnd.randint(0, W) * SS, rnd.randint(0, H) * SS
            r = rnd.randint(7, 13) * SS
            col = accent if rnd.random() < 0.7 else (250, 246, 238)
            for k in range(5):
                a = k * 2 * math.pi / 5
                ld.ellipse([cx + math.cos(a) * r - r * 0.6, cy + math.sin(a) * r - r * 0.6,
                            cx + math.cos(a) * r + r * 0.6, cy + math.sin(a) * r + r * 0.6], fill=col + (255,))
            ld.ellipse([cx - r * 0.4, cy - r * 0.4, cx + r * 0.4, cy + r * 0.4], fill=(214, 170, 60, 255))
            ld.ellipse([cx + r * 1.6, cy - r * 0.3, cx + r * 2.6, cy + r * 0.3], fill=(110, 140, 90, 255))
    elif pattern == 'rib':
        for x in range(0, W * SS, 10 * SS):
            ld.line([x, 0, x, H * SS], fill=shade(base, 0.92) + (255,), width=2 * SS)
    img.paste(layer, (0, 0), mask)


def outline(img, pts, col, width=2):
    d = ImageDraw.Draw(img)
    d.line(P(pts + [pts[0]]), fill=col + (255,), width=width * SS, joint='curve')


def top(name, color, sleeves='short', pattern=None, accent=None, collar=False, hem_rib=False, buttons=False, open_front=False, length=560):
    img = canvas()
    c = hexrgb(color)
    body = [(185, 150), (250, 120), (350, 120), (415, 150), (420, length), (180, length)]
    if sleeves == 'short':
        sl = [(185, 150), (110, 250), (165, 285), (195, 230)]
        sr = [(415, 150), (490, 250), (435, 285), (405, 230)]
    elif sleeves == 'long':
        sl = [(185, 150), (120, 330), (110, 560), (160, 565), (185, 340), (195, 260)]
        sr = [(415, 150), (480, 330), (490, 560), (440, 565), (415, 340), (405, 260)]
    else:
        sl = sr = None
        body = [(205, 150), (255, 120), (275, 120), (300, 160), (325, 120), (345, 120), (395, 150), (410, 260), (420, length), (180, length), (190, 260)]
    shapes = [body] + ([sl, sr] if sl else [])
    fill_pattern(img, shapes, c, pattern, hexrgb(accent) if accent else None)
    d = ImageDraw.Draw(img)
    edge = shade(c, 0.78)
    for s in shapes:
        outline(img, s, edge)
    if sleeves != 'none':
        d.arc(P([(255, 95), (345, 165)])[0] + P([(255, 95), (345, 165)])[1], 20, 160, fill=shade(c, 0.7) + (255,), width=4 * SS)
    if collar:
        d.polygon(P([(255, 120), (300, 175), (285, 120)]), fill=shade(c, 1.05) + (255,), outline=edge + (255,))
        d.polygon(P([(345, 120), (300, 175), (315, 120)]), fill=shade(c, 1.05) + (255,), outline=edge + (255,))
    if hem_rib:
        for x in range(185, 420, 9):
            d.line(P([(x, length - 40), (x, length)]), fill=shade(c, 0.85) + (255,), width=2 * SS)
    if buttons:
        for y in range(190, length - 20, 60):
            d.ellipse(P([(294, y), (306, y + 12)]), fill=shade(c, 0.6) + (255,))
    if open_front:
        d.line(P([(300, 125), (300, length)]), fill=edge + (255,), width=3 * SS)
        d.polygon(P([(258, 120), (300, 300), (270, 300), (240, 160)]), fill=shade(c, 0.9) + (255,), outline=edge + (255,))
        d.polygon(P([(342, 120), (300, 300), (330, 300), (360, 160)]), fill=shade(c, 0.9) + (255,), outline=edge + (255,))
    finish(img, name)


def trousers(name, color, wide=False, pattern=None):
    img = canvas()
    c = hexrgb(color)
    flare = 40 if wide else 0
    shape = [(200, 90), (400, 90), (420, 690 if True else 0), (420 + flare, 690), (318, 690), (300, 300), (282, 690), (180 - flare, 690), (180, 690)]
    shape = [(200, 90), (400, 90), (425 + flare, 690), (318, 690), (300, 300), (282, 690), (175 - flare, 690)]
    fill_pattern(img, [shape], c, pattern)
    outline(img, shape, shade(c, 0.75))
    d = ImageDraw.Draw(img)
    d.line(P([(200, 125), (400, 125)]), fill=shade(c, 0.75) + (255,), width=2 * SS)
    if name == 'jeans':
        d.line(P([(230, 125), (250, 210)]), fill=(214, 170, 90, 255), width=2 * SS)
        d.line(P([(370, 125), (350, 210)]), fill=(214, 170, 90, 255), width=2 * SS)
        d.ellipse(P([(294, 104), (306, 116)]), fill=(190, 160, 100, 255))
    finish(img, name)


def skirt(name, color):
    img = canvas()
    c = hexrgb(color)
    shape = [(220, 140), (380, 140), (470, 620), (130, 620)]
    fill_pattern(img, [shape], c)
    outline(img, shape, shade(c, 0.8))
    d = ImageDraw.Draw(img)
    d.rectangle(P([(220, 140), (380, 175)]), fill=shade(c, 0.93) + (255,))
    for i in range(1, 8):
        x0 = 220 + i * 20
        x1 = 130 + i * 42.5
        d.line(P([(x0, 175), (x1, 620)]), fill=shade(c, 0.82) + (255,), width=2 * SS)
    finish(img, name)


def dress(name, color, pattern=None, accent=None, maxi=False, sleeves='short'):
    img = canvas()
    c = hexrgb(color)
    hem = 715 if maxi else 640
    body = [(230, 110), (270, 95), (330, 95), (370, 110), (375, 330), (470 if not maxi else 450, hem), (130 if not maxi else 150, hem), (225, 330)]
    shapes = [body]
    if sleeves == 'short':
        shapes += [[(230, 110), (165, 200), (205, 230), (228, 185)], [(370, 110), (435, 200), (395, 230), (372, 185)]]
    elif sleeves == 'long':
        shapes += [[(230, 110), (175, 300), (160, 470), (200, 475), (222, 310)], [(370, 110), (425, 300), (440, 470), (400, 475), (378, 310)]]
    fill_pattern(img, shapes, c, pattern, hexrgb(accent) if accent else None)
    for s in shapes:
        outline(img, s, shade(c, 0.78))
    d = ImageDraw.Draw(img)
    d.line(P([(225, 330), (375, 330)]), fill=shade(c, 0.75) + (255,), width=3 * SS)
    finish(img, name)


def coat(name, color, belt=True, length=700):
    img = canvas()
    c = hexrgb(color)
    body = [(190, 120), (255, 90), (345, 90), (410, 120), (430, length), (170, length)]
    sl = [(190, 120), (125, 330), (115, 600), (165, 605), (190, 340)]
    sr = [(410, 120), (475, 330), (485, 600), (435, 605), (410, 340)]
    fill_pattern(img, [body, sl, sr], c)
    for s in (body, sl, sr):
        outline(img, s, shade(c, 0.78))
    d = ImageDraw.Draw(img)
    d.polygon(P([(255, 90), (300, 330), (262, 330), (225, 140)]), fill=shade(c, 0.9) + (255,), outline=shade(c, 0.7) + (255,))
    d.polygon(P([(345, 90), (300, 330), (338, 330), (375, 140)]), fill=shade(c, 0.9) + (255,), outline=shade(c, 0.7) + (255,))
    d.line(P([(300, 330), (300, length)]), fill=shade(c, 0.7) + (255,), width=3 * SS)
    if belt:
        d.rectangle(P([(172, 400), (428, 425)]), fill=shade(c, 0.85) + (255,))
    for y in (360, 470, 580):
        if y < length - 20:
            d.ellipse(P([(318, y), (332, y + 14)]), fill=shade(c, 0.55) + (255,))
    finish(img, name)


def shoe(name, color, kind):
    img = canvas()
    c = hexrgb(color)
    d = ImageDraw.Draw(img)
    if kind == 'sneakers':
        upper = [(110, 470), (230, 380), (330, 390), (420, 430), (500, 470), (505, 520), (105, 520)]
        fill_pattern(img, [upper], c)
        d.rectangle(P([(100, 520), (510, 560)]), fill=(225, 220, 210, 255))
        outline(img, upper, (190, 185, 175))
        for i in range(4):
            d.line(P([(250 + i * 25, 395 + i * 5), (275 + i * 25, 440)]), fill=(180, 175, 165, 255), width=3 * SS)
    elif kind == 'loafers':
        upper = [(110, 480), (180, 420), (380, 410), (480, 450), (500, 520), (105, 520)]
        fill_pattern(img, [upper], c)
        outline(img, upper, shade(c, 0.7))
        d.rectangle(P([(100, 520), (505, 545)]), fill=shade(c, 0.55) + (255,))
        d.line(P([(330, 425), (450, 455)]), fill=shade(c, 0.6) + (255,), width=4 * SS)
    elif kind == 'heels':
        shape = [(110, 330), (170, 330), (260, 480), (500, 520), (500, 545), (240, 545), (180, 430), (150, 430), (150, 600), (125, 600), (125, 430)]
        fill_pattern(img, [shape], c)
        outline(img, shape, shade(c, 1.6))
    elif kind == 'boots':
        shape = [(170, 150), (320, 150), (330, 420), (480, 470), (500, 540), (160, 540)]
        fill_pattern(img, [shape], c)
        outline(img, shape, shade(c, 1.7))
        d.rectangle(P([(155, 540), (505, 575)]), fill=shade(c, 0.6) + (255,))
        d.rectangle(P([(160, 540), (230, 600)]), fill=shade(c, 0.6) + (255,))
    finish(img, name)


def bag(name, color):
    img = canvas()
    c = hexrgb(color)
    d = ImageDraw.Draw(img)
    d.arc(P([(210, 150), (390, 400)])[0] + P([(210, 150), (390, 400)])[1], 180, 360, fill=shade(c, 0.7) + (255,), width=14 * SS)
    shape = [(150, 280), (450, 280), (480, 620), (120, 620)]
    fill_pattern(img, [shape], c)
    outline(img, shape, shade(c, 0.7))
    d.line(P([(150, 330), (450, 330)]), fill=shade(c, 0.8) + (255,), width=3 * SS)
    finish(img, name)


def scarf(name, color, accent):
    img = canvas()
    c = hexrgb(color)
    shape = [(230, 90), (370, 90), (390, 680), (330, 690), (300, 300), (270, 690), (210, 680)]
    fill_pattern(img, [shape], c, 'stripes', hexrgb(accent))
    outline(img, shape, shade(c, 0.7))
    d = ImageDraw.Draw(img)
    for x in range(212, 270, 9):
        d.line(P([(x, 680), (x, 712)]), fill=c + (255,), width=3 * SS)
    for x in range(332, 390, 9):
        d.line(P([(x, 690), (x, 722)]), fill=c + (255,), width=3 * SS)
    finish(img, name)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    top('white-tee', '#F5F4F0', 'short')
    top('blush-blouse', '#E8C4C0', 'long', collar=False)
    top('striped-shirt', '#F4F2EC', 'long', pattern='stripes', accent='#1F2A44', collar=True, buttons=True)
    top('camel-sweater', '#B5885A', 'long', pattern='rib', hem_rib=True)
    top('sage-tank', '#A3B49A', 'none')
    trousers('jeans', '#4A6A8C')
    trousers('black-trousers', '#1E1E1E', wide=True)
    skirt('beige-skirt', '#D8C3A5')
    dress('floral-dress', '#E58FA8', pattern='floral', accent='#F3E7DA')
    dress('navy-maxi-dress', '#1F2A44', maxi=True, sleeves='long')
    coat('charcoal-blazer', '#3F4144', belt=False, length=480)
    coat('trench-coat', '#D2B48C', belt=True)
    top('grey-cardigan', '#8E8E8E', 'long', buttons=True, length=520)
    shoe('white-sneakers', '#F2F0EA', 'sneakers')
    shoe('brown-loafers', '#6B4A2F', 'loafers')
    shoe('black-heels', '#1C1C1C', 'heels')
    shoe('black-boots', '#1C1C1C', 'boots')
    bag('camel-tote', '#B5885A')
    scarf('burgundy-scarf', '#6D1F2E', '#C9A54A')
    print('done')
