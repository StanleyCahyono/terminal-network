# Builds every browser and home-screen icon from the red flame logo, assets/logo.png (scaled, never redrawn).
# Run after changing the logo:   python3 tools/build-icons.py   (needs Pillow)
#   favicon.ico                    16, 32 and 48 px, transparent (browser tabs on every page)
#   app/icons/favicon-64.png       64 px, transparent
#   app/icons/apple-touch-icon.png 180 px on white, no transparency (iOS home screen masks the corners itself)
#   app/icons/icon-192.png, -512   installed app ("any"): white rounded tile
#   app/icons/maskable-192, -512   installed app ("maskable"): full-bleed white, flame inside the 80% safe circle
# White, not the app's black: the logo's white cut between the flame and its base is transparent in the file,
# so on black that cut disappears and the mark reads as one red blob.
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
LOGO = Image.open(ROOT / 'assets/logo.png').convert('RGBA')
WHITE = (255, 255, 255, 255)


def flame(width):
    h = round(width * LOGO.height / LOGO.width)
    return LOGO.resize((width, h), Image.LANCZOS)


def canvas(size, frac, bg=None, radius=0.0):
    """the logo at frac of the icon's width, centred, on bg (None: transparent), with optional rounded corners"""
    c = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    if bg:
        tile = Image.new('RGBA', (size, size), bg)
        if radius:
            m = Image.new('L', (size * 4, size * 4), 0)
            ImageDraw.Draw(m).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=round(size * 4 * radius), fill=255)
            c.paste(tile, (0, 0), m.resize((size, size), Image.LANCZOS))
        else:
            c = tile
    f = flame(round(size * frac))
    c.alpha_composite(f, ((size - f.width) // 2, (size - f.height) // 2))
    return c


def opaque(im):
    out = Image.new('RGB', im.size, WHITE[:3])
    out.paste(im, (0, 0), im)
    return out


icons = ROOT / 'app/icons'
# tabs: the flame fills the square, transparent so it sits on any tab colour
ico_frames = {s: canvas(s, 1.0) for s in (16, 32, 48)}
ico_frames[48].save(ROOT / 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)], append_images=[ico_frames[16], ico_frames[32]])
canvas(64, 1.0).save(icons / 'favicon-64.png', optimize=True)
# iOS: opaque square, the system rounds the corners
opaque(canvas(180, 0.68, WHITE)).save(icons / 'apple-touch-icon.png', optimize=True)
# installed app, "any": a white rounded tile so the flame keeps its white cut on dark docks and launchers
for s in (192, 512):
    canvas(s, 0.66, WHITE, radius=0.2237).save(icons / f'icon-{s}.png', optimize=True)
# installed app, "maskable": the launcher crops to any shape inside the central 80% circle; the flame's corners stay inside it
for s in (192, 512):
    opaque(canvas(s, 0.56, WHITE)).save(icons / f'maskable-{s}.png', optimize=True)
print('Icons built from assets/logo.png')
