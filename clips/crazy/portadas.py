"""Portadas para CrazyGames (3 obligatorias, mismo estilo): 1920×1080, 800×1200 y 800×800.
Reglas de CrazyGames: solo el nombre del juego como texto (nada de «Juega», «Nuevo»…), sin íconos de tiendas, sin borde, nítidas.
python3 clips/crazy/portadas.py → clips/crazy/out/portada_*.jpg (usa cuadros de clips/out/og/, los mismos de la imagen og)"""
import os
from PIL import Image, ImageDraw, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)

def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 1), int(im.height * s + 1)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def tarjeta(im, w, h, radio=34):
    im = im.resize((w, h), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radio, fill=255)
    out = Image.new('RGBA', (w + 14, h + 14), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle((0, 0, w + 13, h + 13), radio + 7, fill=(255, 255, 255, 255))
    out.paste(im, (7, 7), m)
    return out

def pega(lienzo, pieza, cx, cy, rot=0, sh=0.55):
    pieza = pieza.rotate(rot, resample=Image.BICUBIC, expand=True)
    x, y = int(cx - pieza.width / 2), int(cy - pieza.height / 2)
    s = Image.new('RGBA', pieza.size, (0, 0, 0, 0)); s.putalpha(pieza.split()[3].point(lambda a: int(a * sh)))
    s = s.filter(ImageFilter.GaussianBlur(16))
    lienzo.alpha_composite(s, (x + 10, y + 18)); lienzo.alpha_composite(pieza, (x, y))

def escala(im, w):
    return im.resize((int(w), int(w * im.height / im.width)), Image.LANCZOS)

BG = Image.open(f'{R}/src/assets/img/bg_menu.webp').convert('RGB')
TAB = Image.open(f'{R}/clips/out/og/dragon_23.jpg').crop((76, 398, 1004, 1326))   # solo la cuadrícula (sin textos del juego)
DRA = Image.open(f'{R}/src/assets/img/jefe_dragon.webp').convert('RGBA')
LOGO = Image.open(f'{R}/src/assets/img/logo.webp').convert('RGBA')

def fondo(w, h):
    bg = cover(BG, w, h).filter(ImageFilter.GaussianBlur(4)).convert('RGBA')
    v = Image.new('RGBA', (w, h), (12, 10, 45, 90)); bg.alpha_composite(v)
    return bg

def hacer(nombre, w, h, L):
    bg = fondo(w, h)
    pega(bg, tarjeta(TAB, *L['tab'][:2]), *L['tab'][2:])
    d = escala(DRA, L['dra'][0]); pega(bg, d.transpose(Image.FLIP_LEFT_RIGHT) if L['dra'][3] else d, L['dra'][1], L['dra'][2], 0, 0.45)
    pega(bg, escala(LOGO, L['logo'][0]), L['logo'][1], L['logo'][2], 0, 0.6)
    p = f'{OUT}/portada_{nombre}.jpg'
    bg.convert('RGB').save(p, quality=90, optimize=True)
    print(p, f'{w}x{h}', os.path.getsize(p) // 1024, 'KB')

# tablero: (ancho, alto, centro x, centro y, giro) · dragón: (ancho, x, y, espejo) · logo: (ancho, x, y)
hacer('1920x1080', 1920, 1080, {'tab': (640, 640, 820, 650, -4), 'dra': (520, 1420, 660, True), 'logo': (1000, 960, 165)})
hacer('800x1200', 800, 1200, {'tab': (560, 560, 400, 690, -4), 'dra': (340, 630, 1020, True), 'logo': (720, 400, 170)})
hacer('800x800', 800, 800, {'tab': (420, 420, 330, 500, -4), 'dra': (320, 620, 560, True), 'logo': (680, 400, 115)})