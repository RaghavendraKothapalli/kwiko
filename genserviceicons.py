"""
Icons for the home-services vertical.

Fifteen glyphs, drawn to the same rules as the rest of the set: a 128px box,
solid fill, no outline, and every shape thick enough to survive being drawn at
20px in a category chip. The app tints these with `tintColor`, so only the
alpha channel matters — the fill colour below is arbitrary.

The hard constraint here is not draughtsmanship, it is size. A tile
illustration can afford a gooseneck tap with a highlight; a 20px chip cannot,
and the same drawing shrunk down turns into a grey smudge. So these are
deliberately blunter than assets/art: one silhouette, one idea, nothing that
needs more than about six pixels to be legible.

    python3 genserviceicons.py
"""

import cairosvg
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "icons")
os.makedirs(OUT, exist_ok=True)

INK = "#0A0C0A"


def icon(body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" '
            f'width="128" height="128"><g fill="{INK}" stroke="{INK}" '
            f'stroke-linecap="round" stroke-linejoin="round">{body}</g></svg>')


GLYPHS = {
    # The vertical's own mark. A broom says "housekeeping" with no competition
    # from any other icon in the app.
    "broom": """
        <rect x="58" y="10" width="12" height="52" rx="6" stroke="none"/>
        <path d="M40 62 h48 l10 34 a8 8 0 0 1 -8 10 h-52 a8 8 0 0 1 -8 -10 Z" stroke="none"/>
        <path d="M34 106 h60" stroke-width="0" fill="none"/>
        <g stroke="none">
          <rect x="34" y="100" width="9" height="18" rx="4"/>
          <rect x="49" y="100" width="9" height="18" rx="4"/>
          <rect x="64" y="100" width="9" height="18" rx="4"/>
          <rect x="79" y="100" width="9" height="18" rx="4"/>
        </g>
    """,

    "bucket": """
        <path d="M22 38 h84 l-11 68 a10 10 0 0 1 -10 8 h-42 a10 10 0 0 1 -10 -8 Z" stroke="none"/>
        <path d="M36 26 a28 16 0 0 1 56 0" fill="none" stroke-width="10"/>
    """,

    "shower": """
        <rect x="58" y="8" width="12" height="30" rx="6" stroke="none"/>
        <path d="M24 38 h80 a10 10 0 0 1 10 10 a10 10 0 0 1 -10 10 h-80
                 a10 10 0 0 1 -10 -10 a10 10 0 0 1 10 -10 Z" stroke="none"/>
        <g stroke="none">
          <ellipse cx="34" cy="78" rx="7" ry="12"/>
          <ellipse cx="64" cy="90" rx="7" ry="12"/>
          <ellipse cx="94" cy="78" rx="7" ry="12"/>
          <ellipse cx="49" cy="112" rx="6" ry="10"/>
          <ellipse cx="79" cy="112" rx="6" ry="10"/>
        </g>
    """,

    # A lidded pot, not a frying pan. A circle with a handle sticking out of
    # it is a magnifying glass at 20px; a lid and a knob are what make the
    # shape unambiguously cookware.
    "pan": """
        <rect x="24" y="52" width="80" height="56" rx="13" stroke="none"/>
        <rect x="14" y="38" width="100" height="15" rx="7.5" stroke="none"/>
        <rect x="57" y="20" width="15" height="18" rx="7.5" stroke="none"/>
        <rect x="2" y="62" width="24" height="13" rx="6.5" stroke="none"/>
        <rect x="102" y="62" width="24" height="13" rx="6.5" stroke="none"/>
    """,

    # Back, seat and arms as four separate bars with real gaps between them.
    # The first attempt overlapped them into one rounded rectangle, which at
    # 20px is exactly what it looked like.
    "sofa": """
        <rect x="30" y="34" width="68" height="26" rx="12" stroke="none"/>
        <rect x="30" y="70" width="68" height="24" rx="11" stroke="none"/>
        <rect x="6" y="44" width="22" height="50" rx="11" stroke="none"/>
        <rect x="100" y="44" width="22" height="50" rx="11" stroke="none"/>
        <rect x="14" y="96" width="12" height="18" rx="6" stroke="none"/>
        <rect x="102" y="96" width="12" height="18" rx="6" stroke="none"/>
    """,

    "shoe": """
        <path d="M8 96 c-2 -24 0 -40 4 -50 c4 -10 16 -13 24 -8 c9 6 12 15 26 22
                 c14 7 38 9 52 16 c12 6 14 14 14 24 Z" stroke="none"/>
        <rect x="4" y="96" width="124" height="16" rx="8" stroke="none"/>
    """,

    "iron": """
        <path d="M12 86 h104 a6 6 0 0 0 6 -6 c0 -28 -22 -46 -54 -46 h-30
                 a26 26 0 0 0 -26 26 v20 a6 6 0 0 0 6 6 Z" stroke="none"/>
        <path d="M46 32 c0 -14 12 -20 26 -20 c12 0 20 6 20 14" fill="none" stroke-width="11"/>
        <rect x="8" y="96" width="112" height="14" rx="7" stroke="none"/>
    """,

    "tap": """
        <rect x="46" y="54" width="18" height="46" rx="6" stroke="none"/>
        <rect x="22" y="94" width="66" height="16" rx="8" stroke="none"/>
        <rect x="26" y="40" width="58" height="16" rx="8" stroke="none"/>
        <path d="M55 46 C55 20 76 12 92 12 C106 12 112 22 112 34 L112 52"
              fill="none" stroke-width="17"/>
        <rect x="46" y="16" width="18" height="22" rx="8" stroke="none"/>
        <ellipse cx="112" cy="74" rx="8" ry="13" stroke="none"/>
    """,

    "plug": """
        <rect x="40" y="6" width="13" height="34" rx="6" stroke="none"/>
        <rect x="75" y="6" width="13" height="34" rx="6" stroke="none"/>
        <path d="M20 40 h88 v20 a44 44 0 0 1 -44 44 a44 44 0 0 1 -44 -44 Z" stroke="none"/>
        <rect x="57" y="100" width="14" height="22" rx="7" stroke="none"/>
    """,

    # The door and the controls are holes, punched with a mask. Filling them
    # white does nothing here: the app tints by ALPHA, so a white circle on a
    # black body is still fully opaque and the whole icon renders as a solid
    # slab. Only transparency reads as a hole.
    "washer": """
        <path fill-rule="evenodd" stroke="none" d="
          M30 8 h68 a16 16 0 0 1 16 16 v80 a16 16 0 0 1 -16 16
          h-68 a16 16 0 0 1 -16 -16 v-80 a16 16 0 0 1 16 -16 Z
          M64 78 m-27 0 a27 27 0 1 0 54 0 a27 27 0 1 0 -54 0 Z
          M53 20 h39 a7 7 0 0 1 0 14 h-39 a7 7 0 0 1 0 -14 Z
          M30 27 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 Z
        "/>
        <circle cx="64" cy="78" r="14" stroke="none"/>
    """,

    "roller": """
        <rect x="30" y="14" width="86" height="30" rx="10" stroke="none"/>
        <rect x="18" y="10" width="14" height="38" rx="6" stroke="none"/>
        <path d="M116 44 v18 a12 12 0 0 1 -12 12 h-36 a12 12 0 0 0 -12 12 v12"
              fill="none" stroke-width="12"/>
        <rect x="46" y="96" width="20" height="26" rx="9" stroke="none"/>
    """,

    "bug": """
        <ellipse cx="64" cy="76" rx="30" ry="40" stroke="none"/>
        <ellipse cx="64" cy="36" rx="20" ry="17" stroke="none"/>
        <g fill="none" stroke-width="10">
          <path d="M34 58 l-24 -14"/><path d="M32 80 l-26 6"/><path d="M36 100 l-22 20"/>
          <path d="M94 58 l24 -14"/><path d="M96 80 l26 6"/><path d="M92 100 l22 20"/>
          <path d="M54 22 l-12 -16"/><path d="M74 22 l12 -16"/>
        </g>
    """,

    "hammer": """
        <rect x="20" y="14" width="88" height="32" rx="11" stroke="none"/>
        <rect x="55" y="44" width="18" height="70" rx="9" stroke="none"/>
    """,

    "tank": """
        <ellipse cx="64" cy="30" rx="42" ry="14" stroke="none"/>
        <path d="M22 30 h84 v46 a14 14 0 0 1 -14 14 h-56 a14 14 0 0 1 -14 -14 Z" stroke="none"/>
        <rect x="56" y="8" width="16" height="14" rx="6" stroke="none"/>
        <g fill="none" stroke-width="11">
          <path d="M36 90 l-14 30"/><path d="M92 90 l14 30"/><path d="M32 108 h64"/>
        </g>
    """,

    "car": """
        <path d="M8 84 c0 -20 6 -30 16 -34 l10 -22 a14 14 0 0 1 13 -8 h34
                 a14 14 0 0 1 13 8 l10 22 c10 4 16 14 16 34 Z" stroke="none"/>
        <circle cx="34" cy="88" r="15" stroke="none"/>
        <circle cx="94" cy="88" r="15" stroke="none"/>
        <rect x="4" y="76" width="120" height="14" rx="7" stroke="none"/>
    """,
}


if __name__ == "__main__":
    for name, body in GLYPHS.items():
        path = os.path.join(OUT, f"{name}.png")
        cairosvg.svg2png(bytestring=icon(body).encode("utf-8"),
                         write_to=path, output_width=128, output_height=128)
        print(f"  {name:10s} {os.path.getsize(path)//1024} KB")
