#!/usr/bin/env python3
"""Arabic glyph pages for Bedrock's font.

Bedrock has no Arabic font of its own, so the pack ships the pages the mod
uses: glyph_FE (Arabic Presentation Forms-B: every letter in its isolated,
final, initial and medial shape, plus lam-alef) and glyph_06 (Arabic
punctuation). The script shaper (scripts/lang/ar.js) only emits characters
from these two pages. Drawn from DejaVu Sans Bold (free licence).

Usage: python3 tools/gen_font.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "packs" / "RP" / "font"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
CELL = 32  # 512x512 page: 4x the detail of the vanilla 8px font
BASELINE = 25


def page(hi, keep):
    img = Image.new("RGBA", (CELL * 16, CELL * 16), (0, 0, 0, 0))
    font = ImageFont.truetype(FONT, 25)
    ascent, _ = font.getmetrics()
    for lo in range(256):
        cp = (hi << 8) | lo
        if not keep(cp):
            continue
        ch = chr(cp)
        glyph = Image.new("L", (CELL * 2, CELL), 0)
        ImageDraw.Draw(glyph).text((CELL // 2, BASELINE - ascent), ch, font=font, fill=255)
        box = glyph.getbbox()
        if not box:
            continue
        # Trim side bearings so letters sit tight and joins meet.
        x0, _, x1, _ = box
        glyph = glyph.crop((x0, 0, min(x1, x0 + CELL), CELL))
        cx, cy = (lo % 16) * CELL, (lo // 16) * CELL
        white = Image.new("RGBA", glyph.size, (255, 255, 255, 255))
        img.paste(white, (cx, cy), glyph.point(lambda a: 255 if a > 110 else 0))
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / f"glyph_{hi:02X}.png")


if __name__ == "__main__":
    page(0xFE, lambda cp: 0xFE70 <= cp <= 0xFEFC)
    page(0x06, lambda cp: cp in (0x060C, 0x061B, 0x061F, 0x066A, 0x066B, 0x066C) or 0x0660 <= cp <= 0x0669)
    print("font pages generated")
