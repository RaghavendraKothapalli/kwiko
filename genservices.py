"""
Kwiko home-services artwork.

The grocery and meat tiles in assets/art are plain gradients — identity there
comes from an icon the UI draws on top, which is fine for a product grid where
the photograph or the product name does the explaining. Services have neither:
"deep clean" is not a thing you can photograph off a shelf, and a 46px outline
glyph of a mop is not an advertisement. So every service category gets a real
drawn tile, and the tile IS the art.

Three grounds, not fifteen. Cleaning work sits on green, repair and care on
gold, utility and outdoor on a cool slate — the same trick the food side uses
where meat is warm and fish is cold, so a grid of fifteen tiles reads as three
groups at a glance instead of as fifteen unrelated pictures.

One motif ties the whole set together: a four-point gold sparkle appears on
every tile. It is the visual claim the entire vertical makes — this thing is
now clean, fixed, done.

    python3 genservices.py
"""

import cairosvg
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "art")
os.makedirs(OUT, exist_ok=True)

# Object palette, shared by every illustration so the set reads as one hand.
GOLD = "#E9BC55"
GOLD_LT = "#F3D488"
GOLD_DK = "#B98A22"
GREEN = "#35C077"
GREEN_DK = "#0F4E31"
STEEL = "#CBD3CE"
STEEL_DK = "#8D9994"
DARK = "#0C0F0D"
SKIN = "#C98A5E"

# Three grounds. Each is (top-left, bottom-right, corner-light).
GROUNDS = {
    "clean": ("#1B4A33", "#0B1A13", "#3E8F63"),
    "care":  ("#4A3A1C", "#18120A", "#9A7736"),
    "util":  ("#16343D", "#0A171C", "#2F6B7A"),
}


def tile(inner: str, ground: str = "clean") -> str:
    """Wrap one illustration in the standard 300x300 frame.

    The vignette at the bottom is not decoration: these tiles sit behind white
    text on the category grid and behind the price block on a service card, so
    the lower third has to be reliably dark whatever the illustration does.
    """
    a, b, light = GROUNDS[ground]
    return f"""
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="{a}"/>
      <stop offset="100%" stop-color="{b}"/>
    </linearGradient>
    <radialGradient id="lit" cx="0.78" cy="0.16" r="0.62">
      <stop offset="0%" stop-color="{light}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="{light}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vig" x1="0" y1="0" x2="0" y2="1">
      <stop offset="55%" stop-color="{b}" stop-opacity="0"/>
      <stop offset="100%" stop-color="{b}" stop-opacity="0.78"/>
    </linearGradient>
  </defs>
  <rect width="300" height="300" fill="url(#g)"/>
  <rect width="300" height="300" fill="url(#lit)"/>
  {inner}
  <rect width="300" height="300" fill="url(#vig)"/>
</svg>
"""


def sparkle(x: float, y: float, r: float, fill: str = GOLD, op: float = 0.9) -> str:
    """The motif every tile carries. Four points, not a five-point star: a star
    reads as a rating, and nothing here is being rated."""
    return (f'<path d="M{x} {y-r} Q{x+r*0.22} {y-r*0.22} {x+r} {y} '
            f'Q{x+r*0.22} {y+r*0.22} {x} {y+r} '
            f'Q{x-r*0.22} {y+r*0.22} {x-r} {y} '
            f'Q{x-r*0.22} {y-r*0.22} {x} {y-r} Z" fill="{fill}" opacity="{op}"/>')


# --------------------------------------------------------------------------
# Cleaning group — green ground
# --------------------------------------------------------------------------

# Bucket and mop. The one picture that says "someone is coming to clean your
# house" faster than any other object pair.
CLEANING = f"""
<g transform="translate(150,152)">
  <g transform="rotate(-18)">
    <rect x="26" y="-104" width="9" height="104" rx="4.5" fill="{GOLD_DK}"/>
    <rect x="24" y="-8" width="13" height="16" rx="4" fill="{STEEL_DK}"/>
    <path d="M12 6 h37 l-6 44 h-25 Z" fill="{STEEL}"/>
    <path d="M18 20 h25 M17 34 h27" stroke="{STEEL_DK}" stroke-width="3" stroke-linecap="round"/>
  </g>
  <path d="M-84 -18 h74 l-9 76 a10 10 0 0 1 -10 9 h-36 a10 10 0 0 1 -10 -9 Z" fill="{GOLD}"/>
  <path d="M-84 -18 h74 l-2.6 22 h-68.8 Z" fill="{GOLD_LT}"/>
  <ellipse cx="-47" cy="-18" rx="37" ry="9" fill="{GREEN}"/>
  <ellipse cx="-47" cy="-18" rx="27" ry="6" fill="#67D79A"/>
  <circle cx="-58" cy="-30" r="8" fill="#8FE5B6" opacity="0.95"/>
  <circle cx="-40" cy="-38" r="6" fill="#8FE5B6" opacity="0.8"/>
  <circle cx="-27" cy="-28" r="4.5" fill="#8FE5B6" opacity="0.7"/>
</g>
{sparkle(64, 74, 16)}
{sparkle(232, 196, 10, GOLD_LT, 0.75)}
"""

# Shower head, because a bathroom's defining object is the one water comes out
# of — a toilet brush is accurate and nobody wants it on a tile.
BATHROOM = f"""
<g transform="translate(150,120)">
  <rect x="-5" y="-72" width="10" height="40" rx="5" fill="{STEEL_DK}"/>
  <path d="M-46 -34 h92 a8 8 0 0 1 8 8 v8 a10 10 0 0 1 -10 10 h-88 a10 10 0 0 1 -10 -10 v-8 a8 8 0 0 1 8 -8 Z" fill="{STEEL}"/>
  <rect x="-44" y="-12" width="88" height="7" rx="3.5" fill="{STEEL_DK}"/>
  <g fill="{GREEN}">
    <ellipse cx="-34" cy="16" rx="4.5" ry="9"/>
    <ellipse cx="-13" cy="30" rx="4.5" ry="9"/>
    <ellipse cx="9" cy="18" rx="4.5" ry="9"/>
    <ellipse cx="30" cy="34" rx="4.5" ry="9"/>
  </g>
  <g fill="#67D79A" opacity="0.85">
    <ellipse cx="-24" cy="52" rx="4" ry="8"/>
    <ellipse cx="1" cy="58" rx="4" ry="8"/>
    <ellipse cx="21" cy="60" rx="4" ry="8"/>
  </g>
</g>
{sparkle(66, 96, 15)}
{sparkle(236, 172, 10, GOLD_LT, 0.75)}
"""

# A pan and a sponge with suds.
KITCHEN = f"""
<g transform="translate(146,158)">
  <ellipse cx="0" cy="6" rx="62" ry="20" fill="{STEEL_DK}"/>
  <path d="M-62 4 a62 20 0 0 0 124 0 v-6 a62 20 0 0 1 -124 0 Z" fill="{STEEL_DK}"/>
  <ellipse cx="0" cy="-2" rx="62" ry="20" fill="{STEEL}"/>
  <ellipse cx="0" cy="-2" rx="48" ry="14" fill="#A9B3AE"/>
  <rect x="58" y="-12" width="66" height="12" rx="6" fill="{DARK}" opacity="0.85"/>
  <g transform="translate(-20,-54) rotate(-14)">
    <rect x="-30" y="-16" width="60" height="20" rx="7" fill="{GOLD}"/>
    <rect x="-30" y="0" width="60" height="14" rx="6" fill="{GOLD_LT}"/>
  </g>
  <circle cx="-46" cy="-74" r="9" fill="#8FE5B6" opacity="0.9"/>
  <circle cx="-25" cy="-88" r="6.5" fill="#8FE5B6" opacity="0.75"/>
  <circle cx="-8" cy="-76" r="5" fill="#8FE5B6" opacity="0.6"/>
</g>
{sparkle(238, 88, 15)}
{sparkle(58, 196, 10, GOLD_LT, 0.7)}
"""

# Sofa, three-quarter on, with the clean-sparkle rising off the cushion.
SOFA = f"""
<g transform="translate(150,164)">
  <rect x="-96" y="-46" width="192" height="56" rx="20" fill="{GOLD_DK}"/>
  <rect x="-96" y="-10" width="192" height="46" rx="16" fill="{GOLD}"/>
  <rect x="-96" y="-24" width="40" height="52" rx="16" fill="{GOLD_LT}"/>
  <rect x="56" y="-24" width="40" height="52" rx="16" fill="{GOLD_LT}"/>
  <rect x="-48" y="-38" width="46" height="30" rx="10" fill="#D8A93F"/>
  <rect x="2" y="-38" width="46" height="30" rx="10" fill="#D8A93F"/>
  <rect x="-78" y="36" width="14" height="18" rx="5" fill="{DARK}" opacity="0.7"/>
  <rect x="64" y="36" width="14" height="18" rx="5" fill="{DARK}" opacity="0.7"/>
</g>
{sparkle(96, 76, 17, GREEN)}
{sparkle(210, 104, 11, "#8FE5B6", 0.8)}
{sparkle(152, 60, 8, GOLD_LT, 0.7)}
"""

# --------------------------------------------------------------------------
# Care and repair group — gold ground
# --------------------------------------------------------------------------

# The shoe. Asked for by name, so it gets the most careful drawing in the set:
# a proper derby profile with a welt, laces and a brush laid across the toe.
SHOECARE = f"""
<g transform="translate(150,158)">
  <path d="M-84 26 h168 a10 10 0 0 1 0 20 h-168 a10 10 0 0 1 0 -20 Z" fill="{DARK}" opacity="0.45"/>
  <path d="M-76 26 c-6 -30 -2 -52 4 -66 c5 -12 18 -16 28 -10 c10 6 14 18 30 26
           c16 8 44 10 60 18 c14 7 20 18 20 32 Z" fill="#7A4A2A"/>
  <path d="M-76 26 c-6 -30 -2 -52 4 -66 c5 -12 18 -16 28 -10 c6 4 10 10 15 16
           c-18 10 -30 32 -30 60 Z" fill="#8E5A34"/>
  <path d="M-78 20 h144 a12 12 0 0 1 0 12 h-144 Z" fill="{DARK}" opacity="0.75"/>
  <path d="M-40 -44 c14 8 18 20 34 28" stroke="#5E3720" stroke-width="4" fill="none" stroke-linecap="round"/>
  <g stroke="{GOLD_LT}" stroke-width="3.4" stroke-linecap="round">
    <path d="M-46 -40 l20 8"/>
    <path d="M-42 -28 l20 8"/>
    <path d="M-37 -16 l20 8"/>
  </g>
  <g transform="translate(44,-56) rotate(12)">
    <path d="M-42 -16 h72 a12 12 0 0 1 12 12 v6 a12 12 0 0 1 -12 12 h-72
             a10 10 0 0 1 0 -30 Z" fill="{GOLD}"/>
    <path d="M-40 -14 h66 a9 9 0 0 1 0 18 h-66 Z" fill="{GOLD_LT}" opacity="0.5"/>
    <g stroke="{DARK}" stroke-width="4" stroke-linecap="round" opacity="0.85">
      <path d="M-34 14 v12"/><path d="M-24 14 v13"/><path d="M-14 14 v12"/>
      <path d="M-4 14 v13"/><path d="M6 14 v12"/><path d="M16 14 v13"/>
      <path d="M26 14 v12"/>
    </g>
  </g>
</g>
{sparkle(62, 82, 16)}
{sparkle(240, 190, 10, GOLD_LT, 0.75)}
"""

# Iron on a folded shirt.
LAUNDRY = f"""
<g transform="translate(150,166)">
  <rect x="-92" y="6" width="184" height="22" rx="8" fill="{STEEL_DK}" opacity="0.6"/>
  <rect x="-86" y="-16" width="172" height="26" rx="8" fill="{STEEL}"/>
  <rect x="-80" y="-36" width="160" height="24" rx="8" fill="#E4E9E6"/>
  <g transform="translate(16,-72)">
    <path d="M-56 26 h112 a8 8 0 0 0 8 -8 c0 -26 -22 -44 -52 -44 h-38
             a30 30 0 0 0 -30 30 v14 a8 8 0 0 0 8 8 Z" fill="{GOLD}"/>
    <path d="M-56 26 h112 a8 8 0 0 0 8 -8 c0 -8 -2 -15 -6 -21 h-122 Z" fill="{GOLD_DK}"/>
    <path d="M-20 -26 c0 -16 14 -22 30 -22 c14 0 22 6 22 16" stroke="{DARK}"
          stroke-width="9" fill="none" stroke-linecap="round" opacity="0.8"/>
  </g>
  <g fill="#8FE5B6" opacity="0.8">
    <circle cx="-72" cy="-70" r="6"/>
    <circle cx="-56" cy="-88" r="4.5"/>
  </g>
</g>
{sparkle(240, 92, 15)}
{sparkle(56, 200, 10, GOLD_LT, 0.7)}
"""

# A gooseneck tap, dripping, with an open-end spanner leaning behind it.
#
# The first attempt put a small rotated spanner beside a straight pipe and the
# pair read as a fork next to a pole. Two fixes: the tap got its curve back —
# the arc is the whole silhouette of a tap, a vertical pipe is just a pipe —
# and the spanner got big enough that the notch between its jaws is legible at
# the 46dp this tile is actually seen at.
PLUMBING = f"""
<g transform="translate(150,150)">
  <g transform="translate(-58,6) rotate(-26)">
    <rect x="-11" y="-30" width="22" height="112" rx="11" fill="{GOLD}"/>
    <path d="M-26 -92 h15 v22 h22 v-22 h15 v44 a26 26 0 0 1 -52 0 Z" fill="{GOLD_LT}"/>
    <rect x="-9" y="70" width="18" height="14" rx="6" fill="{GOLD_DK}"/>
  </g>

  <g transform="translate(16,0)">
    <path d="M-30 46 h60 a10 10 0 0 1 10 10 v8 h-80 v-8 a10 10 0 0 1 10 -10 Z" fill="{STEEL_DK}"/>
    <rect x="-13" y="-18" width="26" height="66" rx="6" fill="{STEEL}"/>
    <path d="M0 -18 C0 -60 26 -72 48 -72 C64 -72 70 -60 70 -46 L70 -18"
          stroke="{STEEL}" stroke-width="21" fill="none" stroke-linecap="round"/>
    <path d="M0 -22 C0 -56 26 -66 48 -66 C60 -66 64 -58 64 -48"
          stroke="#E4E9E6" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.55"/>
    <rect x="-30" y="-34" width="60" height="15" rx="7.5" fill="{STEEL_DK}"/>
    <rect x="-9" y="-52" width="18" height="22" rx="8" fill="{GOLD}"/>
    <g fill="{GREEN}">
      <ellipse cx="70" cy="4" rx="7" ry="12"/>
      <ellipse cx="70" cy="32" rx="5" ry="9" opacity="0.7"/>
      <ellipse cx="70" cy="54" rx="3.5" ry="6" opacity="0.45"/>
    </g>
  </g>
</g>
{sparkle(240, 78, 14)}
{sparkle(62, 212, 10, GOLD_LT, 0.7)}
"""

# Bulb, lit, with a switch plate behind it.
ELECTRICAL = f"""
<g transform="translate(150,150)">
  <rect x="42" y="-66" width="62" height="84" rx="12" fill="{STEEL}" opacity="0.35"/>
  <rect x="60" y="-48" width="26" height="30" rx="6" fill="{STEEL_DK}" opacity="0.6"/>
  <rect x="60" y="-8" width="26" height="8" rx="4" fill="{STEEL_DK}" opacity="0.6"/>
  <g transform="translate(-16,0)">
    <circle cx="0" cy="-28" r="48" fill="{GOLD}"/>
    <circle cx="0" cy="-28" r="48" fill="{GOLD_LT}" opacity="0.45"/>
    <path d="M-18 14 h36 v10 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" fill="{STEEL_DK}"/>
    <rect x="-15" y="30" width="30" height="7" rx="3.5" fill="{STEEL}"/>
    <rect x="-15" y="40" width="30" height="7" rx="3.5" fill="{STEEL}"/>
    <path d="M4 -56 l-16 26 h12 l-8 24 20 -30 h-12 Z" fill="{DARK}" opacity="0.7"/>
  </g>
  <g stroke="{GOLD_LT}" stroke-width="5" stroke-linecap="round" opacity="0.75">
    <path d="M-92 -52 l-18 -10"/>
    <path d="M-86 -14 l-22 2"/>
    <path d="M-80 -90 l-12 -20"/>
  </g>
</g>
{sparkle(72, 208, 13)}
{sparkle(244, 196, 9, GOLD_LT, 0.7)}
"""

# Washing machine with a screwdriver — the appliance people actually call about.
APPLIANCE = f"""
<g transform="translate(144,150)">
  <rect x="-72" y="-82" width="144" height="164" rx="18" fill="{STEEL}"/>
  <rect x="-72" y="-82" width="144" height="40" rx="18" fill="{STEEL_DK}"/>
  <rect x="-72" y="-64" width="144" height="22" fill="{STEEL_DK}"/>
  <circle cx="42" cy="-62" r="9" fill="{GOLD}"/>
  <rect x="-56" y="-70" width="46" height="14" rx="7" fill="#A9B3AE"/>
  <circle cx="0" cy="24" r="52" fill="#A9B3AE"/>
  <circle cx="0" cy="24" r="42" fill="{GREEN_DK}"/>
  <circle cx="0" cy="24" r="42" fill="{GREEN}" opacity="0.35"/>
  <g fill="#8FE5B6" opacity="0.85">
    <circle cx="-16" cy="14" r="9"/>
    <circle cx="10" cy="32" r="7"/>
    <circle cx="16" cy="6" r="5"/>
  </g>
  <g transform="translate(78,66) rotate(34)">
    <rect x="-7" y="-66" width="14" height="46" rx="6" fill="{GOLD}"/>
    <rect x="-4" y="-24" width="8" height="46" rx="3" fill="{STEEL_DK}"/>
    <rect x="-7" y="20" width="14" height="8" rx="2" fill="{STEEL}"/>
  </g>
</g>
{sparkle(56, 74, 15)}
"""

# Roller mid-stroke, leaving a band of fresh colour.
PAINTING = f"""
<g transform="translate(150,150)">
  <path d="M-96 -96 h58 v208 h-58 Z" fill="{GOLD}" opacity="0.28"/>
  <path d="M-96 -96 h58 v208 h-58 Z" fill="none"/>
  <rect x="-38" y="-58" width="120" height="34" rx="8" fill="{GOLD}"/>
  <rect x="-38" y="-58" width="120" height="12" rx="6" fill="{GOLD_LT}"/>
  <rect x="-44" y="-62" width="12" height="42" rx="5" fill="{STEEL_DK}"/>
  <path d="M82 -41 h26 v-46 a10 10 0 0 1 10 -10 h6" stroke="{STEEL}"
        stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="112" y="-104" width="16" height="52" rx="7" fill="{DARK}" opacity="0.75"/>
  <g fill="{GOLD}" opacity="0.85">
    <circle cx="-60" cy="30" r="8"/>
    <circle cx="-76" cy="62" r="6"/>
    <circle cx="-52" cy="86" r="5"/>
  </g>
</g>
{sparkle(226, 86, 15)}
{sparkle(214, 210, 10, GOLD_LT, 0.7)}
"""

# --------------------------------------------------------------------------
# Utility and outdoor group — cool ground
# --------------------------------------------------------------------------

# A shield with a beetle silhouette: protection, not a picture of an infestation.
PEST = f"""
<g transform="translate(150,148)">
  <path d="M0 -92 c26 16 52 22 74 22 v56 c0 48 -32 80 -74 100
           c-42 -20 -74 -52 -74 -100 v-56 c22 0 48 -6 74 -22 Z" fill="{GREEN_DK}"/>
  <path d="M0 -78 c22 14 44 19 62 19 v48 c0 41 -27 68 -62 85
           c-35 -17 -62 -44 -62 -85 v-48 c18 0 40 -5 62 -19 Z" fill="{GREEN}" opacity="0.22"/>
  <g fill="{GOLD}">
    <ellipse cx="0" cy="10" rx="23" ry="31"/>
    <ellipse cx="0" cy="-22" rx="15" ry="13"/>
    <rect x="-2.6" y="-18" width="5.2" height="56" rx="2.6" fill="{DARK}" opacity="0.55"/>
  </g>
  <g stroke="{GOLD}" stroke-width="5.5" stroke-linecap="round">
    <path d="M-22 -6 l-26 -14"/><path d="M-24 12 l-28 6"/><path d="M-22 30 l-24 20"/>
    <path d="M22 -6 l26 -14"/><path d="M24 12 l28 6"/><path d="M22 30 l24 20"/>
    <path d="M-8 -32 l-12 -18"/><path d="M8 -32 l12 -18"/>
  </g>
</g>
{sparkle(64, 84, 15)}
{sparkle(240, 200, 10, GOLD_LT, 0.7)}
"""

# Handsaw through a plank.
CARPENTRY = f"""
<g transform="translate(150,154)">
  <rect x="-104" y="18" width="208" height="46" rx="8" fill="#8E5A34"/>
  <rect x="-104" y="18" width="208" height="14" rx="7" fill="#A56C40"/>
  <g stroke="#6B4327" stroke-width="3" opacity="0.7">
    <path d="M-70 26 h48"/><path d="M-10 42 h60"/><path d="M40 30 h44"/>
  </g>
  <g transform="rotate(-24)">
    <path d="M-88 -36 h150 l12 22 h-162 Z" fill="{STEEL}"/>
    <path d="M-88 -14 h162 l-6 10 h-156 Z" fill="{STEEL_DK}"/>
    <path d="M-88 -4 l10 10 10 -10 10 10 10 -10 10 10 10 -10 10 10 10 -10 10 10 10 -10
             10 10 10 -10 10 10 10 -10 10 10 10 -10" fill="{STEEL}" opacity="0.9"/>
    <path d="M62 -46 h30 a20 20 0 0 1 20 20 v20 a20 20 0 0 1 -20 20 h-30 Z" fill="{GOLD}"/>
    <path d="M74 -32 h20 v26 h-20 Z" fill="{GREEN_DK}" opacity="0.5"/>
  </g>
</g>
{sparkle(60, 76, 15)}
"""

# Overhead tank on its frame — every roof in Kovvur has one.
WATERTANK = f"""
<g transform="translate(150,138)">
  <path d="M-58 -52 h116 v96 a16 16 0 0 1 -16 16 h-84 a16 16 0 0 1 -16 -16 Z" fill="{DARK}" opacity="0.35"/>
  <path d="M-58 -52 h116 v96 a16 16 0 0 1 -16 16 h-84 a16 16 0 0 1 -16 -16 Z" fill="{GREEN_DK}"/>
  <path d="M-58 -52 h116 v34 h-116 Z" fill="{GREEN}" opacity="0.4"/>
  <ellipse cx="0" cy="-52" rx="58" ry="15" fill="{GREEN}"/>
  <ellipse cx="0" cy="-52" rx="40" ry="9" fill="#67D79A"/>
  <rect x="-13" y="-72" width="26" height="14" rx="6" fill="{STEEL_DK}"/>
  <g stroke="{STEEL}" stroke-width="9" stroke-linecap="round">
    <path d="M-44 62 l-14 56"/><path d="M44 62 l14 56"/>
    <path d="M-50 96 h100"/>
  </g>
  <g fill="{GREEN}" opacity="0.85">
    <ellipse cx="72" cy="-6" rx="6" ry="11"/>
    <ellipse cx="84" cy="24" rx="4.5" ry="8"/>
  </g>
</g>
{sparkle(66, 74, 15)}
{sparkle(232, 188, 10, GOLD_LT, 0.7)}
"""

# Car under foam, hose curling in.
VEHICLE = f"""
<g transform="translate(150,158)">
  <path d="M-104 30 h208 a12 12 0 0 1 0 24 h-208 a12 12 0 0 1 0 -24 Z" fill="{DARK}" opacity="0.4"/>
  <path d="M-96 26 c0 -26 8 -40 20 -44 l14 -30 a18 18 0 0 1 16 -10 h92
           a18 18 0 0 1 16 10 l14 30 c12 4 20 18 20 44 Z" fill="{GOLD}"/>
  <path d="M-50 -44 h44 v34 h-62 Z" fill="{GREEN_DK}" opacity="0.7"/>
  <path d="M2 -44 h44 l18 34 h-62 Z" fill="{GREEN_DK}" opacity="0.7"/>
  <circle cx="-56" cy="26" r="20" fill="{DARK}"/>
  <circle cx="-56" cy="26" r="9" fill="{STEEL_DK}"/>
  <circle cx="58" cy="26" r="20" fill="{DARK}"/>
  <circle cx="58" cy="26" r="9" fill="{STEEL_DK}"/>
  <g fill="#8FE5B6" opacity="0.9">
    <circle cx="-84" cy="-56" r="13"/>
    <circle cx="-58" cy="-74" r="10"/>
    <circle cx="-32" cy="-62" r="8"/>
    <circle cx="62" cy="-70" r="11"/>
    <circle cx="86" cy="-54" r="8"/>
  </g>
</g>
{sparkle(238, 92, 14)}
{sparkle(54, 196, 10, GOLD_LT, 0.7)}
"""

# The "all services" tile: a house, cleaned.
ALLSERVICES = f"""
<g transform="translate(150,150)">
  <path d="M0 -88 l96 76 h-22 v78 a12 12 0 0 1 -12 12 h-124 a12 12 0 0 1 -12 -12 v-78 h-22 Z"
        fill="{GOLD}"/>
  <path d="M0 -88 l96 76 h-22 v78 a12 12 0 0 1 -12 12 h-62 v-166 Z" fill="{GOLD_LT}" opacity="0.35"/>
  <rect x="-22" y="16" width="44" height="62" rx="6" fill="{GREEN_DK}"/>
  <circle cx="12" cy="48" r="4" fill="{GOLD_LT}"/>
  <rect x="-64" y="-6" width="30" height="30" rx="5" fill="{GREEN_DK}"/>
  <rect x="34" y="-6" width="30" height="30" rx="5" fill="{GREEN_DK}"/>
</g>
{sparkle(74, 72, 18, GREEN)}
{sparkle(228, 96, 12, "#8FE5B6", 0.85)}
{sparkle(244, 202, 9, GOLD_LT, 0.7)}
"""


# --------------------------------------------------------------------------
# Wide banner for the services rail on Home.
# --------------------------------------------------------------------------
BANNER = f"""
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 224" width="560" height="224">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1B4A33"/>
      <stop offset="100%" stop-color="#0B1A13"/>
    </linearGradient>
    <radialGradient id="lit" cx="0.82" cy="0.2" r="0.7">
      <stop offset="0%" stop-color="#3E8F63" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#3E8F63" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0B1A13" stop-opacity="0.9"/>
      <stop offset="62%" stop-color="#0B1A13" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="fr"><rect width="560" height="224" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#fr)">
    <rect width="560" height="224" fill="url(#bg)"/>
    <rect width="560" height="224" fill="url(#lit)"/>

    <!-- The worker, right of centre so copy sits clear on the left. -->
    <g transform="translate(392,44)">
      <path d="M22 96 h16 v46 h-16 Z" fill="{GREEN_DK}"/>
      <path d="M46 96 h16 v46 h-16 Z" fill="#12603C"/>
      <rect x="16" y="140" width="26" height="9" rx="4.5" fill="{DARK}"/>
      <rect x="44" y="140" width="26" height="9" rx="4.5" fill="{DARK}"/>
      <path d="M14 44 c0 -10 10 -16 28 -16 c18 0 28 6 28 16 l4 54 h-64 Z" fill="{GREEN}"/>
      <path d="M42 28 l0 70" stroke="{GREEN_DK}" stroke-width="2" opacity="0.5"/>
      <path d="M36 29 l6 9 6 -9 -4 -2 -2 4 -2 -4 Z" fill="#8FE5B6"/>
      <path d="M70 46 c11 5 15 16 13 30 l-11 -2 c1 -10 -1 -16 -6 -19 Z" fill="{GREEN}"/>
      <path d="M14 46 c-11 5 -15 16 -13 30 l11 -2 c-1 -10 1 -16 6 -19 Z" fill="{GREEN}"/>
      <circle cx="0" cy="80" r="7" fill="{SKIN}"/>
      <circle cx="84" cy="80" r="7" fill="{SKIN}"/>
      <path d="M32 6 h20 v16 c0 5 -20 5 -20 0 Z" fill="#A96E46"/>
      <ellipse cx="42" cy="2" rx="21" ry="22" fill="{SKIN}"/>
      <path d="M22 0 c0 -13 9 -20 20 -20 c11 0 20 7 20 20 c0 -6 -8 -10 -20 -10 c-12 0 -20 4 -20 10 Z" fill="#241812"/>
      <path d="M20 -6 c0 -15 10 -22 22 -22 c12 0 22 7 22 22 Z" fill="{GOLD}"/>
      <rect x="19" y="-9" width="46" height="7" rx="3.5" fill="{GOLD_DK}"/>
      <ellipse cx="35" cy="2" rx="2.5" ry="3" fill="#241812"/>
      <ellipse cx="49" cy="2" rx="2.5" ry="3" fill="#241812"/>
      <path d="M36 12 q6 4 12 0" stroke="#A96E46" stroke-width="2" fill="none" stroke-linecap="round"/>

      <!-- Bucket at his feet -->
      <g transform="translate(-72,104)">
        <path d="M0 0 h50 l-6 40 a8 8 0 0 1 -8 7 h-22 a8 8 0 0 1 -8 -7 Z" fill="{GOLD}"/>
        <ellipse cx="25" cy="0" rx="25" ry="6" fill="#67D79A"/>
        <circle cx="16" cy="-10" r="6" fill="#8FE5B6" opacity="0.9"/>
        <circle cx="31" cy="-16" r="4.5" fill="#8FE5B6" opacity="0.7"/>
      </g>
    </g>

    <rect width="560" height="224" fill="url(#fade)"/>
    {sparkle(300, 40, 14)}
    {sparkle(516, 150, 10, GOLD_LT, 0.7)}
  </g>
</svg>
"""


TILES = [
    ("cat-cleaning.png",  CLEANING,    "clean"),
    ("cat-bathroom.png",  BATHROOM,    "clean"),
    ("cat-kitchen.png",   KITCHEN,     "clean"),
    ("cat-sofa.png",      SOFA,        "clean"),
    ("cat-shoecare.png",  SHOECARE,    "care"),
    ("cat-laundry.png",   LAUNDRY,     "care"),
    ("cat-plumbing.png",  PLUMBING,    "care"),
    ("cat-electrical.png",ELECTRICAL,  "care"),
    ("cat-appliance.png", APPLIANCE,   "care"),
    ("cat-painting.png",  PAINTING,    "care"),
    ("cat-pest.png",      PEST,        "util"),
    ("cat-carpentry.png", CARPENTRY,   "util"),
    ("cat-watertank.png", WATERTANK,   "util"),
    ("cat-vehicle.png",   VEHICLE,     "util"),
    ("cat-services.png",  ALLSERVICES, "clean"),
]


def render(svg: str, name: str, w: int, h: int, scale: int = 2) -> None:
    path = os.path.join(OUT, name)
    cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=path,
                     output_width=w * scale, output_height=h * scale)
    print(f"  {name:22s} {w*scale}x{h*scale}  {os.path.getsize(path)//1024} KB")


if __name__ == "__main__":
    print("service tiles:")
    for name, inner, ground in TILES:
        render(tile(inner, ground), name, 300, 300)
    print("banner:")
    render(BANNER, "banner-services.png", 560, 224)
