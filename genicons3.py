"""
Draws every icon that was shipping as an 81-byte blank, plus the new glyphs
the tracking / suggestion / merchant-tool screens need.

37 of the app's 57 icon files were transparent 24px placeholders: the whole
bottom tab bar, the search field, the cart stepper's + and -, the rating
stars, the map pin, the call button and the rupee mark all rendered as
nothing. This regenerates them at the same 128px, same 8.4/128 stroke weight
and the same signed-distance outline method as the icons that were already
real, so the set reads as one hand.

Run from the project root:  python3 genicons3.py
"""
import os
import sys
import math

SCRATCH = '/tmp/claude-0/-home-claude/c9dbc7a0-4db3-5009-906a-65985a42529a/scratchpad'
sys.path.insert(0, SCRATCH)

from genicons import Canvas, N, Image  # noqa: E402


# ---------------------------------------------------------------- helpers
def arcstroke(c, cx, cy, r, a0, a1, w=None, steps=64):
    """A circular arc as a stroke. Degrees, 0 = east, increasing clockwise
    on screen (y grows downward). Used for anything that has to read as a
    line rather than as the edge of a filled shape."""
    pts = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return c.polystroke(pts, w)


def rect(c, x0, y0, x1, y1):
    return c.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def inner_rect(c, x0, y0, x1, y1):
    """A rectangle that draws its OWN outline rather than merging into the
    silhouette — a pocket inside a wallet, a screen inside a calculator."""
    return c.outline_of(lambda s: s.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]))


def star_points(cx, cy, ro, ri, n=5, rot=-90):
    pts = []
    for i in range(n * 2):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot + i * 180.0 / n)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# ---------------------------------------------------------------- glyphs
# ---- marks and chrome ----
def check():
    return Canvas().polystroke([(24, 66), (52, 94), (104, 34)])


def checkcircle():
    c = Canvas()
    c.ring(64, 64, 46)
    c.polystroke([(41, 65), (58, 82), (89, 45)])
    return c


def xcircle():
    c = Canvas()
    c.ring(64, 64, 46)
    c.stroke(46, 46, 82, 82)
    c.stroke(82, 46, 46, 82)
    return c


def plus():
    c = Canvas()
    c.stroke(64, 24, 64, 104)
    c.stroke(24, 64, 104, 64)
    return c


def minus():
    return Canvas().stroke(24, 64, 104, 64)


def chevright():
    return Canvas().polystroke([(50, 26), (88, 64), (50, 102)])


def chevleft():
    return Canvas().polystroke([(78, 26), (40, 64), (78, 102)])


def chevdown():
    return Canvas().polystroke([(26, 50), (64, 88), (102, 50)])


def star():
    # Filled-then-outlined so the five points close into one contour rather
    # than ten crossing strokes.
    return Canvas().poly(star_points(64, 66, 50, 21))


def sparkle():
    # Four-point star — the "suggested for you" mark. Deliberately not the
    # five-point `star`, which already means a rating everywhere else.
    return Canvas().poly([
        (64, 12), (75, 53), (116, 64), (75, 75),
        (64, 116), (53, 75), (12, 64), (53, 53),
    ])


def heart():
    c = Canvas()
    c.circle(43, 46, 27)
    c.circle(85, 46, 27)
    c.poly([(16, 52), (112, 52), (64, 114)])
    return c


def info():
    c = Canvas()
    c.ring(64, 64, 46)
    c.dot(64, 40, 5.5)
    c.stroke(64, 58, 64, 90)
    return c


def alert():
    c = Canvas()
    c.poly([(64, 14), (116, 108), (12, 108)])
    c.stroke(64, 50, 64, 78)
    c.dot(64, 92, 5.5)
    return c


def clock():
    c = Canvas()
    c.ring(64, 64, 46)
    c.polystroke([(64, 36), (64, 67), (88, 79)])
    return c


def calendar():
    c = Canvas()
    rect(c, 18, 30, 110, 112)
    c.stroke(18, 54, 110, 54)          # the header rule
    c.stroke(42, 18, 42, 38)           # hangers
    c.stroke(86, 18, 86, 38)
    for x in (44, 64, 84):
        c.dot(x, 74, 5)
    for x in (44, 64):
        c.dot(x, 94, 5)
    return c


def chart():
    c = Canvas()
    rect(c, 22, 70, 44, 108)
    rect(c, 53, 44, 75, 108)
    rect(c, 84, 22, 106, 108)
    return c


def gauge():
    c = Canvas()
    arcstroke(c, 64, 82, 44, 180, 360)
    c.stroke(64, 82, 92, 48)
    c.dot(64, 82, 8)
    return c


def power():
    c = Canvas()
    arcstroke(c, 64, 72, 38, -50, 230)
    c.stroke(64, 18, 64, 60)
    return c


def rupee():
    # ₹ is two bars, a bowl hanging off them, and a leg. An earlier version
    # dropped the bowl and the mark read as a struck-through arrow.
    c = Canvas()
    c.stroke(30, 22, 100, 22)          # top bar
    c.stroke(30, 46, 100, 46)          # second bar
    c.stroke(30, 70, 56, 70)           # the bowl's foot
    arcstroke(c, 56, 46, 24, 90, -90)  # the bowl, closing up to the top bar
    c.polystroke([(36, 70), (88, 112)])  # the leg
    return c


def refreshish():
    """Not shipped — kept out of ICONS. Left as a note that a two-headed
    circular arrow needs more care than it is worth at 20px."""
    raise NotImplementedError


# ---- navigation ----
def navhome():
    c = Canvas()
    c.poly([(64, 16), (116, 60), (116, 112), (12, 112), (12, 60)])
    c.polystroke([(50, 112), (50, 78), (78, 78), (78, 112)])
    return c


def navgrid():
    c = Canvas()
    rect(c, 18, 18, 56, 56)
    rect(c, 72, 18, 110, 56)
    rect(c, 18, 72, 56, 110)
    rect(c, 72, 72, 110, 110)
    return c


def navcart():
    c = Canvas()
    c.poly([(36, 40), (110, 40), (98, 82), (50, 82)])     # basket
    c.polystroke([(12, 20), (28, 20), (36, 40)])          # handle into it
    c.ring(56, 100, 9)
    c.ring(92, 100, 9)
    return c


def navorders():
    c = Canvas()
    for y in (36, 64, 92):
        c.dot(26, y, 6)
        c.stroke(48, y, 106, y)
    return c


def navaccount():
    c = Canvas()
    c.circle(64, 40, 22)
    c.ellipse(64, 116, 44, 32, half='top')
    return c


def user():
    return navaccount()


# ---- shopping ----
def bag():
    c = Canvas()
    c.poly([(28, 44), (100, 44), (94, 112), (34, 112)])
    arcstroke(c, 64, 44, 20, 180, 360)
    return c


def shops():
    c = Canvas()
    c.poly([(12, 30), (116, 30), (108, 56), (20, 56)])    # awning
    c.poly([(20, 56), (108, 56), (108, 112), (20, 112)])  # front
    c.polystroke([(52, 112), (52, 78), (78, 78), (78, 112)])
    return c


def tag():
    c = Canvas()
    c.poly([(58, 12), (116, 12), (116, 70), (62, 116), (12, 66)])
    c.ring(93, 35, 9)
    return c


def wallet():
    c = Canvas()
    rect(c, 12, 30, 112, 108)
    inner_rect(c, 72, 52, 118, 86)
    c.dot(90, 69, 6)
    return c


def uisearch():
    c = Canvas()
    c.ring(57, 55, 33)
    c.stroke(80, 78, 106, 104)
    return c


def uipin():
    c = Canvas()
    c.circle(64, 50, 32)
    c.poly([(37, 66), (91, 66), (64, 116)])
    c.ring(64, 48, 13)
    return c


def uiphone():
    # A handset: two lobes joined by a shaft that CURVES away from the
    # diagonal. Built straight, the same three shapes read as a dumbbell —
    # the bow is the entire difference between "call" and "bone".
    c = Canvas()
    c.arc_tube(96, 32, 62, 88, 182, 10)
    c.ellipse(34, 32, 21, 14, rot=90)
    c.ellipse(96, 94, 21, 14, rot=0)
    return c


def edit():
    c = Canvas()
    c.capsule(48, 84, 98, 34, 13)      # the barrel
    c.poly([(20, 108), (44, 100), (32, 88)])   # the tip
    c.stroke(60, 96, 86, 70)           # the ferrule band
    return c


def trash():
    c = Canvas()
    c.poly([(34, 40), (94, 40), (88, 112), (40, 112)])
    c.stroke(22, 34, 106, 34)
    c.polystroke([(50, 34), (50, 20), (78, 20), (78, 34)])
    c.stroke(53, 56, 53, 96)
    c.stroke(75, 56, 75, 96)
    return c


def clipboard():
    c = Canvas()
    c.poly([(24, 26), (104, 26), (104, 114), (24, 114)])
    c.poly([(48, 12), (80, 12), (80, 36), (48, 36)])
    c.stroke(42, 60, 86, 60)
    c.stroke(42, 80, 86, 80)
    c.stroke(42, 100, 70, 100)
    return c


def box2():
    """Unused — `box` already ships as real artwork."""
    raise NotImplementedError


# ---- catalogue categories that were blank ----
def staples():
    # A grain sack: folded top, rounded body, three grains.
    c = Canvas()
    c.poly([(32, 44), (96, 44), (102, 112), (26, 112)])
    c.stroke(32, 44, 52, 26)
    c.stroke(96, 44, 76, 26)
    c.dot(54, 74, 5)
    c.dot(72, 86, 5)
    c.dot(58, 96, 5)
    return c


def oil():
    c = Canvas()
    c.poly([(54, 14), (74, 14), (74, 34), (54, 34)])       # neck
    c.poly([(40, 34), (88, 34), (94, 112), (34, 112)])     # body
    c.outline_of(lambda s: (s.circle(64, 82, 15),
                            s.poly([(49, 82), (79, 82), (64, 58)])))
    return c


def dairy():
    # A milk bottle. The first attempt was a gable-top carton, which at 20px
    # was a pentagon on a box — indistinguishable from `navhome`.
    c = Canvas()
    c.poly([(54, 10), (74, 10), (74, 26), (54, 26)])        # cap
    c.poly([(56, 26), (72, 26), (72, 42), (90, 60), (90, 114),
            (38, 114), (38, 60), (56, 42)])                 # neck and body
    c.stroke(38, 78, 90, 78)                                # the fill line
    return c


def snacks():
    # A sealed packet — pinched at both ends, which is the whole read.
    c = Canvas()
    c.poly([(22, 18), (106, 18), (94, 44), (94, 84), (106, 110),
            (22, 110), (34, 84), (34, 44)])
    c.stroke(48, 56, 80, 56)
    c.stroke(48, 74, 80, 74)
    return c


def homecare():
    # A spray bottle. The nozzle has to OVERLAP the neck, not merely touch
    # it — at a one-pixel join the outline closed around both and the head
    # read as a flag tied to the bottle.
    c = Canvas()
    c.poly([(40, 56), (90, 56), (90, 114), (40, 114)])     # bottle
    c.poly([(52, 36), (74, 36), (74, 58), (52, 58)])       # neck
    c.poly([(28, 30), (60, 30), (60, 46), (28, 46)])       # nozzle head
    c.stroke(40, 78, 90, 78)                               # label band
    c.dot(18, 20, 4.5)                                     # spray
    c.dot(12, 34, 4.5)
    c.dot(18, 48, 4.5)
    return c


def medicine():
    c = Canvas()
    c.capsule(40, 88, 88, 40, 23)
    c.stroke(46, 46, 82, 82)           # the seam between the halves
    return c


# ---- new glyphs for this build ----
def copy():
    # Two full rectangles, each outlined in its own right — overlapping them
    # into one silhouette would fuse them into an L.
    c = Canvas()
    inner_rect(c, 16, 16, 78, 78)
    inner_rect(c, 46, 46, 112, 112)
    return c


def bell():
    c = Canvas()
    c.circle(64, 54, 30)
    c.poly([(34, 54), (94, 54), (94, 88), (34, 88)])
    c.poly([(20, 88), (108, 88), (108, 98), (20, 98)])
    c.outline_of(lambda s: s.circle(64, 110, 11))
    return c


def chat():
    c = Canvas()
    c.poly([(14, 22), (114, 22), (114, 86), (14, 86)])
    c.poly([(34, 86), (66, 86), (36, 114)])
    for x in (42, 64, 86):
        c.dot(x, 54, 5.5)
    return c


def mic():
    # The "add delivery instructions" affordance, same as the reference app.
    c = Canvas()
    c.capsule(64, 24, 64, 56, 17)
    arcstroke(c, 64, 56, 30, 0, 180)
    c.stroke(64, 86, 64, 106)
    c.stroke(42, 106, 86, 106)
    return c


def shield():
    c = Canvas()
    c.poly([(64, 12), (110, 30), (110, 66), (64, 116), (18, 66), (18, 30)])
    c.polystroke([(45, 62), (59, 77), (87, 44)])
    return c


def gift():
    c = Canvas()
    c.poly([(18, 52), (110, 52), (110, 114), (18, 114)])   # box
    c.poly([(12, 34), (116, 34), (116, 54), (12, 54)])     # lid
    c.stroke(64, 36, 64, 112)                              # ribbon
    c.outline_of(lambda s: (s.circle(46, 24, 14), s.circle(82, 24, 14)))
    return c


def route():
    c = Canvas()
    c.circle(32, 30, 15)
    c.poly([(19, 39), (45, 39), (32, 60)])
    c.circle(98, 84, 15)
    c.poly([(85, 93), (111, 93), (98, 114)])
    for x, y in ((50, 60), (64, 70), (80, 76)):
        c.dot(x, y, 4.5)
    return c


def calculator():
    c = Canvas()
    rect(c, 24, 10, 104, 118)
    inner_rect(c, 38, 24, 90, 48)
    for y in (66, 84, 102):
        for x in (42, 64, 86):
            c.dot(x, y, 5)
    return c


def backspace():
    c = Canvas()
    c.poly([(44, 26), (116, 26), (116, 102), (44, 102)])
    c.poly([(44, 26), (44, 102), (8, 64)])
    c.stroke(64, 50, 92, 78)
    c.stroke(92, 50, 64, 78)
    return c


ICONS = {
    # were blank
    'check': check, 'checkcircle': checkcircle, 'xcircle': xcircle,
    'plus': plus, 'minus': minus, 'chevright': chevright, 'star': star,
    'info': info, 'alert': alert, 'clock': clock, 'calendar': calendar,
    'chart': chart, 'gauge': gauge, 'power': power, 'rupee': rupee,
    'navhome': navhome, 'navgrid': navgrid, 'navcart': navcart,
    'navorders': navorders, 'navaccount': navaccount, 'user': user,
    'bag': bag, 'shops': shops, 'tag': tag, 'wallet': wallet,
    'uisearch': uisearch, 'uipin': uipin, 'uiphone': uiphone,
    'edit': edit, 'trash': trash, 'clipboard': clipboard,
    'staples': staples, 'oil': oil, 'dairy': dairy, 'snacks': snacks,
    'homecare': homecare, 'medicine': medicine,
    # new
    'chevleft': chevleft, 'chevdown': chevdown, 'sparkle': sparkle,
    'heart': heart, 'copy': copy, 'bell': bell, 'chat': chat, 'mic': mic,
    'shield': shield, 'gift': gift, 'route': route,
    'calculator': calculator, 'backspace': backspace,
}


if __name__ == '__main__':
    out = os.environ.get('OUT', 'assets/icons')
    os.makedirs(out, exist_ok=True)

    names = sorted(ICONS)
    cols = 8
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new('RGBA', (N * cols, N * rows), (12, 15, 13, 255))

    for i, name in enumerate(names):
        img = ICONS[name]().render()
        img.save(os.path.join(out, f'{name}.png'))
        vis = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        vis.paste((240, 241, 238, 255), (0, 0, N, N), img.split()[-1])
        sheet.alpha_composite(vis, ((i % cols) * N, (i // cols) * N))

    sheet.convert('RGB').save(os.environ.get('SHEET', '/tmp/iconsheet3.png'))
    print(f'wrote {len(names)} icons to {out}')
