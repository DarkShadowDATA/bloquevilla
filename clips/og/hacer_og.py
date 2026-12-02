"""Imagen para compartir el link (og:image) 1200×630 con arte real del juego.
python clips/og/hacer_og.py  → public/og.jpg  (cuadros de clips/out/og/: tablero del dragón y pueblo, sacados de las tomas del anuncio)"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
F = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
W, H = 1200, 630

def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 1), int(im.height * s + 1)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def tarjeta(im, w, h, radio=34, borde=(255, 255, 255)):
    im = im.resize((w, h), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radio, fill=255)
    out = Image.new('RGBA', (w + 12, h + 12), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle((0, 0, w + 11, h + 11), radio + 6, fill=borde + (255,))
    out.paste(im, (6, 6), m)
    return out

def sombra(lienzo, pieza, x, y, rot):
    pieza = pieza.rotate(rot, resample=Image.BICUBIC, expand=True)
    sh = Image.new('RGBA', pieza.size, (0, 0, 0, 0)); sh.putalpha(pieza.split()[3].point(lambda a: int(a * 0.55)))
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    lienzo.alpha_composite(sh, (x + 10, y + 16)); lienzo.alpha_composite(pieza, (x, y))

bg = cover(Image.open(f'{R}/src/assets/img/bg_menu.webp').convert('RGB'), W, H).filter(ImageFilter.GaussianBlur(3)).convert('RGBA')
osc = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(osc)
for x in range(W):   # más oscuro a la derecha, donde va el texto
    d.line([(x, 0), (x, H)], fill=(10, 8, 40, int(70 + 140 * x / W)))
bg.alpha_composite(osc)

tab = Image.open(f'{R}/clips/out/og/dragon_23.jpg').crop((20, 120, 1060, 1350))     # tablero del dragón (nivel 60)
pue = Image.open(f'{R}/clips/out/og/pueblo_58.jpg').crop((0, 160, 1080, 1560))       # pueblo restaurado
sombra(bg, tarjeta(pue, 300, 389), 255, 150, -7)
sombra(bg, tarjeta(tab, 400, 470), 40, 70, 4)

logo = Image.open(f'{R}/src/assets/img/logo.webp').convert('RGBA')
logo = logo.resize((560, int(560 * logo.height / logo.width)), Image.LANCZOS)
bg.alpha_composite(logo, (610, 70))
d = ImageDraw.Draw(bg)
def t(x, y, s, size, col, sw=5):
    d.text((x, y), s, font=ImageFont.truetype(F, size), fill=col, anchor='mm', stroke_width=sw, stroke_fill=(20, 10, 50))
cx = 890
t(cx, 268, 'Limpia líneas, arma tu pueblo', 38, (255, 255, 255))
t(cx, 318, 'y vence al dragón', 38, (255, 217, 61))
t(cx, 382, '60 niveles · bombas · hielo · poderes', 27, (215, 210, 255), 4)
# pastilla «Juega gratis»
f = ImageFont.truetype(F, 34); txt = 'Juega gratis · sin descargar'
w = d.textlength(txt, font=f) + 70
d.rounded_rectangle((cx - w / 2, 446, cx + w / 2, 518), 36, fill=(70, 190, 90), outline=(255, 255, 255), width=5)
d.text((cx, 482), txt, font=f, fill=(255, 255, 255), anchor='mm', stroke_width=3, stroke_fill=(30, 90, 40))
t(cx, 572, 'bloquevilla.darkshadow-studios.com', 22, (190, 185, 235), 3)
out = f'{R}/public/og.jpg'
bg.convert('RGB').save(out, quality=86, optimize=True, progressive=True)
print(out, os.path.getsize(out) // 1024, 'KB')
