"""
Illustrated category tiles for the grocery, meat and food verticals.

WHY THIS REPLACES WHAT WAS THERE.

The originals were plain gradients, one hue picked per category, with the
app drawing a thin outline icon on top at runtime. On a screenshot of the
Home grid that reads as eight tiles in eight unrelated colours — green,
brown, orange, blue, red, purple, teal, olive — each with a small white
outline floating in an empty field. Nothing ties them together, so the grid
reads as eight separate things rather than as one shop.

Two changes fix it, and they are the same two that made the services grid
work:

  ONE FAMILY PER VERTICAL.  Every grocery tile is a green; every food tile
  an amber. Meat splits warm for land and cool for water, which is a real
  distinction a fish buyer makes and a useful one to encode in colour. A
  customer then knows which tab they are in from the corner of their eye,
  without reading a single label.

  A DRAWN SUBJECT.  A tomato, a fish, a burger. The tile does the
  explaining, which is what lets the label underneath shrink back to being a
  label. The runtime icon still draws on top for the chips and the product
  cards; these are what sits behind it.

The frame, the vignette and the sparkle-free composition are shared with
genservices.py deliberately — 39 tiles, one hand.

    python3 gencattiles.py
"""

import cairosvg
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "art")
os.makedirs(OUT, exist_ok=True)

# Shared object palette. Deliberately small: the tiles are meant to look
# related, and a drawing that reaches for a new hue every time is how the
# original set ended up looking like a paint chart.
GOLD = "#E9BC55"
GOLD_LT = "#F3D488"
GOLD_DK = "#B98A22"
GREEN = "#35C077"
GREEN_LT = "#67D79A"
GREEN_DK = "#0F4E31"
LEAF = "#4FA86A"
RED = "#D9604E"
RED_DK = "#A03F30"
PINK = "#E8907E"
CREAM = "#F0E6D2"
BROWN = "#8E5A34"
BROWN_DK = "#5E3720"
STEEL = "#CBD3CE"
STEEL_DK = "#8D9994"
DARK = "#0C0F0D"

# Ground families. Each is (top-left, bottom-right, corner-light).
GROUNDS = {
    # Grocery — one green, walked slightly across the eight tiles so they are
    # a family rather than eight copies.
    "g1": ("#1B4A33", "#0B1A13", "#3E8F63"),
    "g2": ("#204A2B", "#0D1A10", "#498F4E"),
    "g3": ("#16452F", "#0A1911", "#39885F"),
    # Meat — warm for things that walked. Pitched brighter than the first
    # attempt, which sat so close to neutral brown that the whole vertical
    # read as mud next to the grocery green.
    "m1": ("#5E2C24", "#1E0E0B", "#B85846"),
    "m2": ("#58331F", "#1B1008", "#B06A40"),
    # Seafood — cool for things that swam.
    "s1": ("#16343D", "#0A171C", "#2F6B7A"),
    "s2": ("#123845", "#081A20", "#2A7285"),
    # Food — amber, the colour of everything that comes out of a kitchen.
    # Same correction as meat: saturation up, so a kitchen tile reads as warm
    # rather than as a dirty grey.
    "f1": ("#5A4116", "#1C1408", "#C08E30"),
    "f2": ("#583516", "#1B1006", "#BE7A2C"),
}


def tile(inner: str, ground: str) -> str:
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


# ==========================================================================
# GROCERY
# ==========================================================================

# Tomato and a leaf. The most legible "fresh produce" pair there is.
VEG = f"""
<g transform="translate(150,158)">
  <ellipse cx="34" cy="30" rx="40" ry="37" fill="{LEAF}"/>
  <ellipse cx="34" cy="30" rx="40" ry="37" fill="{GREEN}" opacity="0.25"/>
  <circle cx="-28" cy="10" r="58" fill="{RED}"/>
  <circle cx="-28" cy="10" r="58" fill="{PINK}" opacity="0.22"/>
  <path d="M-48 -44 q20 -10 40 0 q-8 6 -20 6 q-12 0 -20 -6 Z" fill="{GREEN_DK}"/>
  <g fill="{LEAF}">
    <path d="M-28 -46 l-26 -12 q12 20 26 18 Z"/>
    <path d="M-28 -46 l26 -12 q-12 20 -26 18 Z"/>
    <path d="M-28 -50 l-4 -22 8 0 Z"/>
  </g>
  <ellipse cx="-48" cy="-12" rx="14" ry="20" fill="#F09A88" opacity="0.45"
           transform="rotate(-24 -48 -12)"/>
</g>
"""

# A jute sack with the top rolled open and grain spilling.
STAPLES = f"""
<g transform="translate(150,156)">
  <path d="M-62 -34 h124 v78 a18 18 0 0 1 -18 18 h-88 a18 18 0 0 1 -18 -18 Z" fill="{CREAM}"/>
  <path d="M-62 -34 h124 v78 a18 18 0 0 1 -18 18 h-40 v-96 Z" fill="#DCCFB4"/>
  <path d="M-70 -46 q70 -22 140 0 q-10 18 -70 18 q-60 0 -70 -18 Z" fill="#E4D8BE"/>
  <rect x="-34" y="4" width="68" height="34" rx="6" fill="{GOLD_DK}" opacity="0.55"/>
  <g fill="{GOLD_LT}">
    <ellipse cx="-78" cy="54" rx="8" ry="5" transform="rotate(-20 -78 54)"/>
    <ellipse cx="-60" cy="64" rx="8" ry="5" transform="rotate(12 -60 64)"/>
    <ellipse cx="-88" cy="70" rx="7" ry="4.5" transform="rotate(40 -88 70)"/>
    <ellipse cx="76" cy="58" rx="8" ry="5" transform="rotate(24 76 58)"/>
    <ellipse cx="90" cy="72" rx="7" ry="4.5" transform="rotate(-16 90 72)"/>
  </g>
</g>
"""

# An oil bottle beside a bowl of masala.
OIL = f"""
<g transform="translate(150,154)">
  <g transform="translate(-34,0)">
    <rect x="-10" y="-96" width="20" height="26" rx="6" fill="{GOLD_DK}"/>
    <path d="M-10 -72 h20 l14 26 v76 a14 14 0 0 1 -14 14 h-34 a14 14 0 0 1 -14 -14 v-76 Z" fill="{GOLD}"/>
    <path d="M-10 -72 h20 l14 26 v76 a14 14 0 0 1 -14 14 h-6 v-116 Z" fill="{GOLD_LT}" opacity="0.4"/>
    <rect x="-26" y="-12" width="48" height="34" rx="5" fill="{CREAM}" opacity="0.85"/>
  </g>
  <!-- A bowl needs a body, not just a rim. The first pass drew the ellipse
       and stopped, which rendered as a flat red coin on the ground. -->
  <g transform="translate(64,22)">
    <path d="M-46 0 a46 40 0 0 0 92 0 Z" fill="{CREAM}"/>
    <path d="M-46 0 a46 40 0 0 0 46 40 v-40 Z" fill="#DCCFB4"/>
    <ellipse cx="0" cy="0" rx="46" ry="14" fill="#B8483A"/>
    <ellipse cx="0" cy="-3" rx="46" ry="14" fill="{RED}"/>
    <ellipse cx="-10" cy="-6" rx="20" ry="6" fill="#E8755F" opacity="0.7"/>
  </g>
</g>
"""

# Milk bottle, bread slice, egg — the three things this tile is named for.
DAIRY = f"""
<g transform="translate(150,156)">
  <g transform="translate(-48,0)">
    <rect x="-12" y="-92" width="24" height="18" rx="4" fill="{STEEL_DK}"/>
    <path d="M-12 -76 h24 l12 22 v72 a12 12 0 0 1 -12 12 h-36 a12 12 0 0 1 -12 -12 v-72 Z" fill="{CREAM}"/>
    <path d="M-24 -20 h48 v42 a12 12 0 0 1 -12 12 h-24 a12 12 0 0 1 -12 -12 Z" fill="#E2E6E0"/>
  </g>
  <!-- A slice, not a loaf. The domed-top-on-a-square silhouette is what
       says "bread" instantly; the rounded blob the first pass drew could
       equally have been a bar of soap. -->
  <g transform="translate(36,-10)">
    <path d="M-32 -6 a32 30 0 0 1 64 0 v46 a8 8 0 0 1 -8 8 h-48 a8 8 0 0 1 -8 -8 Z" fill="{GOLD_DK}"/>
    <path d="M-25 -4 a25 24 0 0 1 50 0 v42 a4 4 0 0 1 -4 4 h-42 a4 4 0 0 1 -4 -4 Z" fill="{GOLD_LT}"/>
  </g>
  <ellipse cx="62" cy="52" rx="24" ry="30" fill="{CREAM}"/>
  <ellipse cx="54" cy="42" rx="8" ry="11" fill="#FFFFFF" opacity="0.55"/>
</g>
"""

# A crisp packet and a bottle.
SNACKS = f"""
<g transform="translate(150,156)">
  <g transform="translate(-40,4) rotate(-8)">
    <path d="M-44 -56 h88 v96 h-88 Z" fill="{RED}"/>
    <path d="M-44 -56 h44 v96 h-44 Z" fill="{RED_DK}" opacity="0.35"/>
    <path d="M-52 -66 l8 10 h88 l8 -10 q-52 -8 -104 0 Z" fill="{RED_DK}"/>
    <path d="M-52 50 l8 -10 h88 l8 10 q-52 8 -104 0 Z" fill="{RED_DK}"/>
    <ellipse cx="0" cy="-12" rx="26" ry="18" fill="{GOLD_LT}" opacity="0.9"/>
    <rect x="-30" y="14" width="60" height="9" rx="4.5" fill="{CREAM}" opacity="0.75"/>
  </g>
  <g transform="translate(62,-4)">
    <rect x="-9" y="-92" width="18" height="16" rx="4" fill="{RED_DK}"/>
    <path d="M-9 -78 h18 l12 22 v78 a12 12 0 0 1 -12 12 h-30 a12 12 0 0 1 -12 -12 v-78 Z" fill="{GREEN}"/>
    <rect x="-22" y="-18" width="44" height="34" rx="5" fill="{CREAM}" opacity="0.85"/>
  </g>
</g>
"""

# Soap bar and a spray bottle.
HOMECARE = f"""
<g transform="translate(150,156)">
  <g transform="translate(46,2)">
    <path d="M-6 -96 h26 v16 h-26 Z" fill="{STEEL_DK}"/>
    <path d="M-34 -84 h26 v10 h-26 a5 5 0 0 1 0 -10 Z" fill="{STEEL_DK}"/>
    <rect x="-8" y="-80" width="30" height="18" rx="5" fill="{STEEL}"/>
    <path d="M-14 -62 h42 v78 a14 14 0 0 1 -14 14 h-14 a14 14 0 0 1 -14 -14 Z" fill="{GREEN}"/>
    <rect x="-10" y="-30" width="34" height="30" rx="5" fill="{CREAM}" opacity="0.85"/>
    <g fill="{GREEN_LT}" opacity="0.85">
      <circle cx="-52" cy="-74" r="6"/><circle cx="-66" cy="-60" r="4.5"/>
      <circle cx="-44" cy="-56" r="4"/>
    </g>
  </g>
  <g transform="translate(-54,26)">
    <rect x="-44" y="-24" width="88" height="48" rx="14" fill="{CREAM}"/>
    <rect x="-44" y="-24" width="88" height="20" rx="12" fill="#FFFFFF" opacity="0.5"/>
    <ellipse cx="0" cy="2" rx="22" ry="12" fill="{GOLD}" opacity="0.5"/>
  </g>
</g>
"""

# Blister strip and a bottle.
MEDICINE = f"""
<g transform="translate(150,156)">
  <g transform="translate(-42,10) rotate(-14)">
    <rect x="-54" y="-26" width="108" height="52" rx="10" fill="{STEEL}"/>
    <g fill="{CREAM}">
      <circle cx="-34" cy="-8" r="11"/><circle cx="-11" cy="-8" r="11"/>
      <circle cx="12" cy="-8" r="11"/><circle cx="35" cy="-8" r="11"/>
      <circle cx="-34" cy="14" r="11"/><circle cx="-11" cy="14" r="11"/>
      <circle cx="12" cy="14" r="11"/><circle cx="35" cy="14" r="11"/>
    </g>
  </g>
  <g transform="translate(56,-24)">
    <rect x="-30" y="-62" width="60" height="16" rx="5" fill="{STEEL_DK}"/>
    <path d="M-34 -46 h68 v84 a14 14 0 0 1 -14 14 h-40 a14 14 0 0 1 -14 -14 Z" fill="{GREEN_DK}"/>
    <rect x="-26" y="-14" width="52" height="34" rx="5" fill="{CREAM}" opacity="0.9"/>
    <g fill="{GREEN}">
      <rect x="-6" y="-8" width="12" height="22" rx="3"/>
      <rect x="-11" y="-3" width="22" height="12" rx="3"/>
    </g>
  </g>
</g>
"""

# A shopfront with an awning — the "all shops" tile.
SHOPS = f"""
<g transform="translate(150,152)">
  <rect x="-94" y="-34" width="188" height="106" rx="10" fill="{CREAM}" opacity="0.92"/>
  <path d="M-104 -34 h208 l-14 -34 h-180 Z" fill="{GREEN}"/>
  <g fill="{GREEN_DK}" opacity="0.35">
    <path d="M-90 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M-24 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M42 -34 l7 -34 h26 l-7 34 Z"/>
  </g>
  <rect x="-18" y="4" width="36" height="68" rx="4" fill="{GREEN_DK}"/>
  <circle cx="10" cy="40" r="3.5" fill="{GOLD}"/>
  <rect x="-76" y="0" width="42" height="34" rx="4" fill="{GREEN_DK}" opacity="0.6"/>
  <rect x="34" y="0" width="42" height="34" rx="4" fill="{GREEN_DK}" opacity="0.6"/>
</g>
"""

# ==========================================================================
# MEAT & FISH
# ==========================================================================

# A drumstick, three-quarter.
CHICKEN = f"""
<g transform="translate(150,156)">
  <path d="M-64 46 c-16 -16 -14 -40 4 -56 l50 -44 c20 -18 52 -16 70 4
           c18 20 16 50 -4 66 l-48 42 c-18 16 -40 12 -58 -4 Z" fill="{BROWN}"/>
  <path d="M-46 28 c-10 -10 -8 -26 4 -36 l46 -40 c14 -12 34 -10 46 4
           c-12 -4 -24 -2 -34 6 l-46 40 c-12 10 -14 20 -8 30 Z" fill="#A56C40"/>
  <g transform="translate(-72,52)">
    <rect x="-34" y="-12" width="46" height="22" rx="11" fill="{CREAM}" transform="rotate(-42 -11 -1)"/>
    <rect x="-46" y="-26" width="26" height="22" rx="11" fill="{CREAM}" transform="rotate(-42 -33 -15)"/>
    <rect x="-46" y="4" width="26" height="22" rx="11" fill="{CREAM}" transform="rotate(-42 -33 15)"/>
  </g>
  <ellipse cx="26" cy="-32" rx="20" ry="12" fill="#B07A48" opacity="0.5" transform="rotate(-40 26 -32)"/>
</g>
"""

# A bone-in cut on a board.
MUTTON = f"""
<g transform="translate(150,158)">
  <path d="M-96 44 h192 a12 12 0 0 1 0 24 h-192 a12 12 0 0 1 0 -24 Z" fill="{BROWN_DK}"/>
  <path d="M-74 -28 c4 -28 32 -44 62 -40 c30 4 52 22 60 46 c8 24 -6 48 -32 56
           c-30 10 -70 4 -86 -18 c-10 -14 -8 -30 -4 -44 Z" fill="{RED_DK}"/>
  <path d="M-64 -18 c4 -20 26 -32 50 -28 c24 4 42 18 48 36 c-16 -16 -40 -24 -64 -22
           c-16 2 -28 8 -34 14 Z" fill="{RED}"/>
  <g transform="translate(-52,-56)">
    <rect x="-10" y="-6" width="34" height="20" rx="10" fill="{CREAM}"/>
    <circle cx="-10" cy="-8" r="13" fill="{CREAM}"/>
    <circle cx="-10" cy="14" r="13" fill="{CREAM}"/>
  </g>
  <ellipse cx="24" cy="4" rx="18" ry="10" fill="#E07A64" opacity="0.45" transform="rotate(-18 24 4)"/>
</g>
"""

# A whole fish, side on.
FISH = f"""
<g transform="translate(150,152)">
  <path d="M-96 0 c30 -46 96 -60 150 -34 c14 7 26 18 34 34 c-8 16 -20 27 -34 34
           c-54 26 -120 12 -150 -34 Z" fill="#5FA8BC"/>
  <path d="M-96 0 c30 -46 96 -60 150 -34 c-40 -6 -96 8 -122 34 c26 26 82 40 122 34
           c-54 26 -120 12 -150 -34 Z" fill="#7FC2D4" opacity="0.55"/>
  <path d="M84 0 l42 -32 v64 Z" fill="#4A8D9E"/>
  <path d="M-10 -34 l14 -30 24 22 Z" fill="#4A8D9E"/>
  <path d="M-4 34 l16 28 22 -22 Z" fill="#4A8D9E"/>
  <circle cx="-56" cy="-6" r="11" fill="{CREAM}"/>
  <circle cx="-58" cy="-6" r="5" fill="{DARK}"/>
  <path d="M-30 -24 q10 24 0 48" stroke="#3E7C8C" stroke-width="5" fill="none"/>
  <g fill="#3E7C8C" opacity="0.5">
    <circle cx="6" cy="-10" r="7"/><circle cx="26" cy="2" r="7"/><circle cx="4" cy="14" r="7"/>
  </g>
</g>
"""

# A prawn, curled.
PRAWNS = f"""
<g transform="translate(150,150)">
  <path d="M64 -52 c-58 -24 -116 4 -122 52 c-4 34 22 60 56 60 c26 0 44 -16 44 -36
           c0 -16 -12 -26 -26 -26 c-12 0 -20 8 -20 16" fill="none"
        stroke="#E8886A" stroke-width="34" stroke-linecap="round"/>
  <path d="M64 -52 c-50 -20 -100 0 -114 38" fill="none"
        stroke="#F2A88E" stroke-width="14" stroke-linecap="round" opacity="0.75"/>
  <path d="M70 -56 l40 -14 -18 34 Z" fill="#D96F52"/>
  <circle cx="60" cy="-46" r="7" fill="{DARK}"/>
  <g stroke="#D96F52" stroke-width="5" stroke-linecap="round" fill="none">
    <path d="M74 -60 l30 -26"/><path d="M78 -48 l36 -12"/>
  </g>
  <g stroke="#D96F52" stroke-width="4" stroke-linecap="round" opacity="0.8">
    <path d="M-16 -22 l-10 -22"/><path d="M-46 -6 l-18 -16"/><path d="M-62 24 l-24 -4"/>
  </g>
</g>
"""

# A crab, face on.
CRAB = f"""
<g transform="translate(150,152)">
  <ellipse cx="0" cy="6" rx="66" ry="46" fill="#D9604E"/>
  <ellipse cx="0" cy="-4" rx="66" ry="40" fill="#E8755F"/>
  <ellipse cx="-24" cy="-12" rx="20" ry="12" fill="#F09A88" opacity="0.5"/>
  <circle cx="-22" cy="-30" r="9" fill="{CREAM}"/>
  <circle cx="22" cy="-30" r="9" fill="{CREAM}"/>
  <circle cx="-22" cy="-30" r="4.5" fill="{DARK}"/>
  <circle cx="22" cy="-30" r="4.5" fill="{DARK}"/>
  <path d="M-16 18 q16 12 32 0" stroke="{RED_DK}" stroke-width="5" fill="none" stroke-linecap="round"/>
  <g fill="#D9604E">
    <path d="M-66 -14 c-26 -6 -44 -22 -50 -44 c14 -2 22 4 26 12 c-10 -14 -6 -28 6 -34
             c8 14 6 26 -2 32 c10 -4 20 2 24 14 Z"/>
    <path d="M66 -14 c26 -6 44 -22 50 -44 c-14 -2 -22 4 -26 12 c10 -14 6 -28 -6 -34
             c-8 14 -6 26 2 32 c-10 -4 -20 2 -24 14 Z"/>
  </g>
  <g stroke="#C4523F" stroke-width="8" stroke-linecap="round" fill="none">
    <path d="M-56 22 l-34 22"/><path d="M-50 40 l-26 30"/>
    <path d="M56 22 l34 22"/><path d="M50 40 l26 30"/>
  </g>
</g>
"""

# Eggs in a tray.
EGGS = f"""
<g transform="translate(150,158)">
  <ellipse cx="-44" cy="-14" rx="30" ry="38" fill="{CREAM}"/>
  <ellipse cx="-54" cy="-28" rx="10" ry="14" fill="#FFFFFF" opacity="0.6"/>
  <ellipse cx="18" cy="-24" rx="30" ry="38" fill="#E8DCC4"/>
  <ellipse cx="8" cy="-38" rx="10" ry="14" fill="#FFFFFF" opacity="0.45"/>
  <ellipse cx="72" cy="-10" rx="28" ry="36" fill="{CREAM}"/>
  <path d="M-96 8 h192 a14 14 0 0 1 14 14 v28 a14 14 0 0 1 -14 14 h-192
           a14 14 0 0 1 -14 -14 v-28 a14 14 0 0 1 14 -14 Z" fill="{GOLD_DK}"/>
  <g fill="{BROWN_DK}" opacity="0.45">
    <ellipse cx="-44" cy="18" rx="26" ry="9"/>
    <ellipse cx="18" cy="18" rx="26" ry="9"/>
    <ellipse cx="72" cy="18" rx="24" ry="9"/>
  </g>
</g>
"""

# Dried fish on a line — how it is actually sold on the Godavari bank.
DRYFISH = f"""
<g transform="translate(150,150)">
  <path d="M-120 -72 q120 22 240 0" stroke="{BROWN_DK}" stroke-width="6" fill="none"/>
  <g fill="#9E8258">
    <g transform="translate(-72,6)">
      <path d="M-26 0 c10 -26 34 -34 52 -20 c8 6 12 14 12 20 c0 6 -4 14 -12 20
               c-18 14 -42 6 -52 -20 Z"/>
      <path d="M38 0 l22 -18 v36 Z"/>
      <circle cx="-12" cy="-4" r="4" fill="{DARK}"/>
      <path d="M-2 -64 v52" stroke="{BROWN_DK}" stroke-width="4"/>
    </g>
    <g transform="translate(6,22)">
      <path d="M-24 0 c9 -24 32 -31 48 -18 c8 5 11 13 11 18 c0 6 -3 13 -11 18
               c-16 13 -39 6 -48 -18 Z"/>
      <path d="M35 0 l20 -16 v32 Z"/>
      <circle cx="-11" cy="-4" r="3.6" fill="{DARK}"/>
      <path d="M0 -84 v62" stroke="{BROWN_DK}" stroke-width="4"/>
    </g>
    <g transform="translate(80,2)">
      <path d="M-22 0 c8 -22 29 -28 44 -17 c7 5 10 12 10 17 c0 5 -3 12 -10 17
               c-15 11 -36 5 -44 -17 Z"/>
      <path d="M32 0 l18 -15 v30 Z"/>
      <circle cx="-10" cy="-4" r="3.4" fill="{DARK}"/>
      <path d="M0 -62 v44" stroke="{BROWN_DK}" stroke-width="4"/>
    </g>
  </g>
</g>
"""

# A butcher's shopfront — same building as SHOPS, different awning and sign,
# so "all meat shops" is recognisably the same kind of tile.
MEATSHOPS = f"""
<g transform="translate(150,152)">
  <rect x="-94" y="-34" width="188" height="106" rx="10" fill="{CREAM}" opacity="0.92"/>
  <path d="M-104 -34 h208 l-14 -34 h-180 Z" fill="{RED}"/>
  <g fill="{RED_DK}" opacity="0.4">
    <path d="M-90 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M-24 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M42 -34 l7 -34 h26 l-7 34 Z"/>
  </g>
  <rect x="-18" y="4" width="36" height="68" rx="4" fill="{BROWN_DK}"/>
  <circle cx="10" cy="40" r="3.5" fill="{GOLD}"/>
  <g transform="translate(-54,16)">
    <path d="M-16 -12 c2 -12 14 -18 26 -16 c12 2 20 10 22 20 c2 10 -4 18 -14 22
             c-12 4 -28 0 -32 -10 c-3 -6 -3 -12 -2 -16 Z" fill="{RED_DK}"/>
  </g>
  <rect x="34" y="0" width="42" height="34" rx="4" fill="{BROWN_DK}" opacity="0.55"/>
</g>
"""

# ==========================================================================
# FOOD
# ==========================================================================

# A handi of biryani with the lid lifted.
BIRYANI = f"""
<g transform="translate(150,160)">
  <path d="M-72 -26 h144 v44 a44 44 0 0 1 -44 44 h-56 a44 44 0 0 1 -44 -44 Z" fill="{STEEL_DK}"/>
  <path d="M-72 -26 h144 v44 a44 44 0 0 1 -44 44 h-24 v-88 Z" fill="#7C8884" opacity="0.6"/>
  <ellipse cx="0" cy="-26" rx="72" ry="18" fill="{CREAM}"/>
  <g fill="#E8DCC4">
    <ellipse cx="-34" cy="-30" rx="16" ry="7" transform="rotate(-18 -34 -30)"/>
    <ellipse cx="4" cy="-36" rx="16" ry="7" transform="rotate(10 4 -36)"/>
    <ellipse cx="38" cy="-28" rx="15" ry="7" transform="rotate(-8 38 -28)"/>
  </g>
  <g fill="{GOLD}">
    <ellipse cx="-14" cy="-28" rx="11" ry="6" transform="rotate(24 -14 -28)"/>
    <ellipse cx="24" cy="-34" rx="10" ry="5" transform="rotate(-14 24 -34)"/>
  </g>
  <circle cx="-2" cy="-24" r="8" fill="{RED_DK}"/>
  <rect x="-84" y="-8" width="20" height="14" rx="6" fill="{STEEL}"/>
  <rect x="64" y="-8" width="20" height="14" rx="6" fill="{STEEL}"/>
  <g transform="translate(52,-72) rotate(16)">
    <ellipse cx="0" cy="0" rx="46" ry="11" fill="{STEEL}"/>
    <rect x="-8" y="-20" width="16" height="16" rx="7" fill="{STEEL_DK}"/>
  </g>
</g>
"""

# Idli and vada on a plate — the Andhra breakfast.
TIFFINS = f"""
<g transform="translate(150,158)">
  <ellipse cx="0" cy="34" rx="104" ry="30" fill="{STEEL_DK}"/>
  <ellipse cx="0" cy="28" rx="104" ry="30" fill="{STEEL}"/>
  <ellipse cx="0" cy="26" rx="84" ry="22" fill="#B9C2BD"/>
  <g>
    <ellipse cx="-52" cy="6" rx="36" ry="26" fill="{CREAM}"/>
    <ellipse cx="-52" cy="0" rx="36" ry="26" fill="#F6EFE0"/>
    <ellipse cx="-62" cy="-8" rx="12" ry="8" fill="#FFFFFF" opacity="0.6"/>
  </g>
  <g>
    <ellipse cx="20" cy="10" rx="34" ry="24" fill="{BROWN}"/>
    <ellipse cx="20" cy="4" rx="34" ry="24" fill="#A56C40"/>
    <ellipse cx="20" cy="4" rx="11" ry="8" fill="{STEEL}" opacity="0.45"/>
  </g>
  <g transform="translate(74,-6)">
    <ellipse cx="0" cy="0" rx="26" ry="16" fill="{GOLD_DK}"/>
    <ellipse cx="0" cy="-3" rx="26" ry="16" fill="{GOLD}"/>
  </g>
</g>
"""

# A karahi of curry.
CURRIES = f"""
<g transform="translate(150,156)">
  <path d="M-78 -14 a78 62 0 0 0 156 0 Z" fill="{STEEL_DK}"/>
  <ellipse cx="0" cy="-14" rx="78" ry="22" fill="#A03F30"/>
  <ellipse cx="0" cy="-16" rx="64" ry="16" fill="{RED}"/>
  <g fill="{GOLD}" opacity="0.9">
    <ellipse cx="-26" cy="-18" rx="12" ry="7"/>
    <ellipse cx="12" cy="-22" rx="11" ry="6"/>
    <ellipse cx="34" cy="-14" rx="9" ry="5"/>
  </g>
  <g fill="{LEAF}">
    <ellipse cx="-6" cy="-12" rx="9" ry="5" transform="rotate(-20 -6 -12)"/>
    <ellipse cx="24" cy="-24" rx="7" ry="4" transform="rotate(30 24 -24)"/>
  </g>
  <circle cx="-44" cy="-12" r="55" fill="none" stroke="{STEEL_DK}" stroke-width="0"/>
  <circle cx="-86" cy="-18" r="13" fill="{STEEL}"/>
  <circle cx="86" cy="-18" r="13" fill="{STEEL}"/>
  <g stroke="{CREAM}" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.35">
    <path d="M-26 -52 q10 -14 0 -28"/>
    <path d="M4 -58 q10 -14 0 -28"/>
    <path d="M32 -50 q10 -14 0 -26"/>
  </g>
</g>
"""

# A burger.
FASTFOOD = f"""
<g transform="translate(150,154)">
  <path d="M-78 -18 a78 56 0 0 1 156 0 Z" fill="{GOLD}"/>
  <path d="M-78 -18 a78 56 0 0 1 100 -52 a70 50 0 0 0 -70 52 Z" fill="{GOLD_LT}" opacity="0.5"/>
  <g fill="{CREAM}" opacity="0.9">
    <ellipse cx="-32" cy="-46" rx="6" ry="3.4"/><ellipse cx="2" cy="-56" rx="6" ry="3.4"/>
    <ellipse cx="34" cy="-44" rx="6" ry="3.4"/><ellipse cx="-8" cy="-34" rx="6" ry="3.4"/>
  </g>
  <path d="M-84 -18 h168 a10 10 0 0 1 0 20 h-168 a10 10 0 0 1 0 -20 Z" fill="{LEAF}"/>
  <path d="M-80 2 h160 a12 12 0 0 1 0 24 h-160 a12 12 0 0 1 0 -24 Z" fill="{BROWN}"/>
  <path d="M-74 26 h148 a10 10 0 0 1 0 20 h-148 a10 10 0 0 1 0 -20 Z" fill="{RED}"/>
  <path d="M-78 46 h156 a30 30 0 0 1 -30 26 h-96 a30 30 0 0 1 -30 -26 Z" fill="{GOLD}"/>
</g>
"""

# Laddu and barfi.
SWEETS = f"""
<g transform="translate(150,158)">
  <path d="M-100 40 h200 a12 12 0 0 1 0 24 h-200 a12 12 0 0 1 0 -24 Z" fill="{BROWN_DK}" opacity="0.5"/>
  <circle cx="-48" cy="0" r="46" fill="{GOLD_DK}"/>
  <circle cx="-48" cy="-4" r="46" fill="{GOLD}"/>
  <g fill="{GOLD_LT}" opacity="0.75">
    <circle cx="-64" cy="-20" r="7"/><circle cx="-40" cy="-28" r="6"/>
    <circle cx="-28" cy="-6" r="6"/><circle cx="-56" cy="6" r="6"/>
    <circle cx="-34" cy="14" r="5"/>
  </g>
  <g transform="translate(56,10)">
    <path d="M-42 -30 h84 v50 h-84 Z" fill="{CREAM}"/>
    <path d="M-42 -30 h84 v14 h-84 Z" fill="#E8DCC4"/>
    <g fill="{STEEL}" opacity="0.85">
      <rect x="-38" y="-30" width="76" height="8"/>
    </g>
    <g fill="{GREEN_DK}" opacity="0.55">
      <circle cx="-18" cy="0" r="5"/><circle cx="6" cy="8" r="5"/><circle cx="24" cy="-6" r="5"/>
    </g>
  </g>
</g>
"""

# A loaf and a slice of cake.
BAKERY = f"""
<g transform="translate(150,156)">
  <g transform="translate(-42,4)">
    <path d="M-56 18 c0 -34 12 -56 30 -56 h52 c18 0 30 22 30 56 a12 12 0 0 1 -12 12
             h-88 a12 12 0 0 1 -12 -12 Z" fill="{GOLD}"/>
    <path d="M-56 18 c0 -34 12 -56 30 -56 h20 c-14 4 -24 24 -24 56 Z" fill="{GOLD_LT}" opacity="0.5"/>
    <g stroke="{GOLD_DK}" stroke-width="5" stroke-linecap="round" opacity="0.7">
      <path d="M-26 -28 l10 16"/><path d="M-2 -32 l10 16"/><path d="M22 -28 l10 16"/>
    </g>
  </g>
  <g transform="translate(62,-16)">
    <path d="M-38 -26 h76 l-12 76 h-52 Z" fill="{CREAM}"/>
    <path d="M-38 -26 h76 l-3 20 h-70 Z" fill="{PINK}"/>
    <path d="M-33 6 h66 l-3 18 h-60 Z" fill="{BROWN}" opacity="0.65"/>
    <circle cx="0" cy="-32" r="9" fill="{RED}"/>
  </g>
</g>
"""

# A tall glass with a straw and a slice.
DRINKS = f"""
<g transform="translate(150,154)">
  <path d="M32 -96 l-14 84" stroke="{RED}" stroke-width="10" fill="none" stroke-linecap="round"/>
  <path d="M-46 -56 h92 l-12 112 a14 14 0 0 1 -14 12 h-40 a14 14 0 0 1 -14 -12 Z" fill="{CREAM}" opacity="0.35"/>
  <path d="M-40 -12 h80 l-8 68 a14 14 0 0 1 -14 12 h-36 a14 14 0 0 1 -14 -12 Z" fill="{GOLD}"/>
  <path d="M-44 -34 h88 l-2 22 h-84 Z" fill="{GOLD_LT}" opacity="0.7"/>
  <ellipse cx="0" cy="-56" rx="46" ry="12" fill="#FFFFFF" opacity="0.45"/>
  <g fill="{CREAM}" opacity="0.55">
    <circle cx="-18" cy="-44" r="7"/><circle cx="8" cy="-48" r="5"/><circle cx="24" cy="-40" r="4"/>
  </g>
  <g transform="translate(-58,-48) rotate(-18)">
    <path d="M0 0 a26 26 0 0 1 26 26 h-26 Z" fill="{GOLD_LT}"/>
    <path d="M0 0 a26 26 0 0 1 26 26" stroke="{GREEN}" stroke-width="5" fill="none"/>
  </g>
</g>
"""

# A restaurant front — the SHOPS building, in amber, with a hot sign.
FOODSHOPS = f"""
<g transform="translate(150,152)">
  <rect x="-94" y="-34" width="188" height="106" rx="10" fill="{CREAM}" opacity="0.92"/>
  <path d="M-104 -34 h208 l-14 -34 h-180 Z" fill="{GOLD}"/>
  <g fill="{GOLD_DK}" opacity="0.45">
    <path d="M-90 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M-24 -34 l7 -34 h26 l-7 34 Z"/>
    <path d="M42 -34 l7 -34 h26 l-7 34 Z"/>
  </g>
  <rect x="-18" y="4" width="36" height="68" rx="4" fill="{BROWN_DK}"/>
  <circle cx="10" cy="40" r="3.5" fill="{GOLD}"/>
  <g transform="translate(-54,14)">
    <ellipse cx="0" cy="10" rx="26" ry="8" fill="{BROWN_DK}"/>
    <path d="M-26 8 a26 20 0 0 1 52 0 Z" fill="{RED}"/>
    <g stroke="{BROWN_DK}" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.6">
      <path d="M-12 -16 q7 -9 0 -18"/><path d="M6 -18 q7 -9 0 -18"/>
    </g>
  </g>
  <rect x="34" y="0" width="42" height="34" rx="4" fill="{BROWN_DK}" opacity="0.55"/>
</g>
"""


TILES = [
    # grocery — one green family, walked across three grounds
    ("cat-veg.png",       VEG,       "g1"),
    ("cat-staples.png",   STAPLES,   "g2"),
    ("cat-oil.png",       OIL,       "g3"),
    ("cat-dairy.png",     DAIRY,     "g1"),
    ("cat-snacks.png",    SNACKS,    "g2"),
    ("cat-homecare.png",  HOMECARE,  "g3"),
    ("cat-medicine.png",  MEDICINE,  "g1"),
    ("cat-shops.png",     SHOPS,     "g2"),
    # meat — warm for land
    ("cat-chicken.png",   CHICKEN,   "m1"),
    ("cat-mutton.png",    MUTTON,    "m2"),
    ("cat-eggs.png",      EGGS,      "m2"),
    ("cat-meatshops.png", MEATSHOPS, "m1"),
    # seafood — cool for water
    ("cat-fish.png",      FISH,      "s1"),
    ("cat-prawns.png",    PRAWNS,    "s2"),
    ("cat-crab.png",      CRAB,      "s1"),
    ("cat-dryfish.png",   DRYFISH,   "s2"),
    # food — amber
    ("cat-biryani.png",   BIRYANI,   "f1"),
    ("cat-tiffins.png",   TIFFINS,   "f2"),
    ("cat-curries.png",   CURRIES,   "f1"),
    ("cat-fastfood.png",  FASTFOOD,  "f2"),
    ("cat-sweets.png",    SWEETS,    "f1"),
    ("cat-bakery.png",    BAKERY,    "f2"),
    ("cat-drinks.png",    DRINKS,    "f1"),
    ("cat-foodshops.png", FOODSHOPS, "f2"),
]


def render(svg: str, name: str, w: int, h: int, scale: int = 2) -> None:
    path = os.path.join(OUT, name)
    cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=path,
                     output_width=w * scale, output_height=h * scale)
    print(f"  {name:22s} {os.path.getsize(path)//1024} KB")


if __name__ == "__main__":
    for name, inner, ground in TILES:
        render(tile(inner, ground), name, 300, 300)
