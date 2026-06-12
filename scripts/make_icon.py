"""Generate images/icon.png, the 128px marketplace icon.

Rendered at 8x and downscaled with Lanczos so edges stay crisp.
Motif: a tall textarea outline holding multiline text bars, blue caret,
and a drag-resize grip in the corner. Flat, theme-dark background.

The committed icon was generated with Pillow 12.1.0; PNG encoder bytes
can drift across Pillow releases even when pixels are identical.
"""
from pathlib import Path

from PIL import Image, ImageDraw

S = 8  # supersample factor
W = 128 * S

BG = (31, 41, 51)          # dark slate, reads well on both marketplace themes
BOX = (96, 116, 134)       # textarea outline
LINE = (230, 237, 243)     # text bars
ACCENT = (64, 156, 255)    # caret + focus accent
GRIP = (140, 158, 173)     # resize grip

img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Background rounded square
d.rounded_rectangle([0, 0, W - 1, W - 1], radius=24 * S, fill=BG)

# Textarea outline, deliberately tall
d.rounded_rectangle(
    [20 * S, 16 * S, 108 * S, 112 * S],
    radius=8 * S,
    outline=BOX,
    width=3 * S,
)

# Text bars: varying widths suggest wrapped plain text
bars = [
    (30, 28, 98),
    (30, 42, 88),
    (30, 56, 96),
    (30, 70, 74),
]
for x0, y0, x1 in bars:
    d.rounded_rectangle(
        [x0 * S, y0 * S, x1 * S, (y0 + 7) * S], radius=3.5 * S, fill=LINE
    )

# Final short bar plus blue caret on the active line
d.rounded_rectangle([30 * S, 84 * S, 58 * S, 91 * S], radius=3.5 * S, fill=LINE)
d.rounded_rectangle([63 * S, 82 * S, 66 * S, 93 * S], radius=1.5 * S, fill=ACCENT)

# Drag-resize grip: two diagonal ticks inside the bottom-right corner
for off in (0, 7):
    d.line(
        [(92 + off) * S, 106 * S, (98 + off) * S, 100 * S],
        fill=GRIP,
        width=2 * S,
    )

img = img.resize((128, 128), Image.LANCZOS)
out = Path(__file__).resolve().parents[1] / "images" / "icon.png"
out.parent.mkdir(exist_ok=True)
img.save(out)
print(f"wrote {out}", img.size)
