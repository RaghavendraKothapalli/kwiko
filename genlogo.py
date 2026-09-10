"""
Draws the Kwiko mark and every app icon that ships from it.

`assets/kwiko-logo.png` and all six launcher/splash assets were 88-byte
transparent placeholders. The in-app brand mark was rendering as a bare gold
disc (the backing colour showing through an empty image) and the launcher
icon on the handset was blank.

The mark: a geometric K in the brand's deep green on the gold field, with two
motion bars running into it from the left. The bars are the whole idea — a
plain K is a letter, a K being caught up with is a delivery brand.

Run from the project root:  python3 genlogo.py
"""
import math
from PIL import Image, ImageDraw

GOLD = (255, 199, 44, 255)      # colors.logoBacking — the file IS this colour
GREEN = (10, 58, 33, 255)       # deep enough to hold at 46px in the header
WHITE = (255, 255, 255, 255)

S = 4                           # supersample
BASE = 1024


def draw_mark(size, ink=GREEN, scale=1.0, bg=None):
    """The K, optionally on a filled field. `scale` shrinks the glyph inside
    the canvas — Android's adaptive foreground needs a 66% safe zone."""
    W = size * S
    img = Image.new('RGBA', (W, W), bg if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    c = W / 2
    u = (W / BASE) * scale      # one 1024-space unit, after scaling
    # dx nudges the whole glyph left. The K alone is centred on 512, but the
    # motion bars hang off its left, and a mark that is geometrically centred
    # with weight on one side reads as off-centre.
    dx = -26
    def p(x, y):
        return (c + (x - 512 + dx) * u, c + (y - 512) * u)

    def bar(x0, y0, x1, y1, w):
        a, b = p(x0, y0), p(x1, y1)
        d.line([a, b], fill=ink, width=int(w * u), joint='curve')
        r = w * u / 2
        for (px, py) in (a, b):
            d.ellipse([px - r, py - r, px + r, py + r], fill=ink)

    STROKE = 104

    # The stem, and the two arms meeting it just above centre so the K reads
    # as leaning forward rather than sitting square.
    bar(300, 250, 300, 774, STROKE)
    bar(330, 512, 700, 262, STROKE)
    bar(330, 512, 726, 782, STROKE)

    # Motion bars. Shorter one above, longer below, both stopping short of
    # the stem — a gap is what makes them read as speed rather than as serifs.
    bar(120, 420, 216, 420, 66)
    bar(66, 570, 216, 570, 66)

    return img.resize((size, size), Image.LANCZOS)


def circle_field(size, fill=GOLD):
    W = size * S
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse([0, 0, W - 1, W - 1], fill=fill)
    return img.resize((size, size), Image.LANCZOS)


def compose(size, field, mark):
    out = field.copy()
    out.alpha_composite(mark)
    return out


if __name__ == '__main__':
    # The in-app brand mark. BrandMark clips this to a circle itself and
    # backs it with the same gold, so a full-bleed square is correct here —
    # a pre-clipped circle would show a hairline of backing at the edge.
    # BrandMark clips this to a rounded square (radius 0.29 of the side), so
    # the glyph is inset — drawn full-bleed, the arms lost their tips in the
    # corners at every size the header uses.
    logo = Image.new('RGBA', (512, 512), GOLD)
    logo.alpha_composite(draw_mark(512, scale=0.78))
    logo.save('assets/kwiko-logo.png')

    # Launcher icon: same mark, same field, square. The platforms mask it.
    icon = Image.new('RGBA', (1024, 1024), GOLD)
    icon.alpha_composite(draw_mark(1024, scale=0.72))
    icon.save('assets/icon.png')

    # Android adaptive: a flat field and a foreground inside the safe zone.
    Image.new('RGBA', (1024, 1024), GOLD).save('assets/android-icon-background.png')
    draw_mark(1024, scale=0.62).save('assets/android-icon-foreground.png')
    # Monochrome (themed icons): the silhouette only, in white. Android tints it.
    draw_mark(1024, ink=WHITE, scale=0.62).save('assets/android-icon-monochrome.png')

    # Splash: the mark on the gold disc, so it reads on the dark splash ground.
    splash = compose(512, circle_field(512), draw_mark(512, scale=0.68))
    splash.save('assets/splash-icon.png')

    fav = Image.new('RGBA', (64, 64), GOLD)
    fav.alpha_composite(draw_mark(64, scale=0.74))
    fav.save('assets/favicon.png')

    # Contact sheet for eyeballing before shipping.
    sheet = Image.new('RGBA', (512 * 3, 512), (12, 15, 13, 255))
    sheet.alpha_composite(logo, (0, 0))
    sheet.alpha_composite(splash, (512, 0))
    sheet.alpha_composite(draw_mark(512, ink=WHITE, scale=0.62), (1024, 0))
    sheet.convert('RGB').save('/tmp/logosheet.png')
    print('wrote logo + 6 app icons')
