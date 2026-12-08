"""Generate the 9 sample photos shipped with this template.

Replace public/photos/*.jpg with your own pictures instead — this script is
only here in case you want the original placeholder look back.
"""
from pathlib import Path
import random

from PIL import Image, ImageDraw, ImageFilter

W = H = 900
OUT = Path(__file__).resolve().parent.parent / "public" / "photos"

PALETTES = [
    ((10, 24, 30), (26, 60, 58), (255, 196, 120), (110, 220, 200)),
    ((20, 10, 26), (52, 24, 56), (255, 170, 140), (170, 150, 255)),
    ((8, 20, 18), (24, 56, 44), (255, 214, 140), (110, 230, 180)),
    ((24, 12, 16), (60, 26, 30), (255, 200, 150), (230, 120, 120)),
    ((10, 16, 30), (28, 38, 66), (210, 225, 255), (255, 210, 160)),
]


def gradient(top, bottom):
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = (y / (H - 1)) ** 1.2
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for i in range(9):
        rng = random.Random(100 + i)
        p = PALETTES[i % len(PALETTES)]
        im = gradient(p[0], p[1]).convert("RGBA")

        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([W * 0.15, H * 0.1, W * 0.85, H * 0.8], fill=p[2] + (60,))
        im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(120)))

        bok = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        bd = ImageDraw.Draw(bok)
        for _ in range(18):
            r = rng.uniform(10, 46)
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            bd.ellipse([x - r, y - r, x + r, y + r], fill=rng.choice([p[2], p[3], (255, 240, 210)]) + (int(rng.uniform(30, 90)),))
        im = Image.alpha_composite(im, bok.filter(ImageFilter.GaussianBlur(10)))

        vig = Image.new("L", (W, H), 0)
        ImageDraw.Draw(vig).ellipse([-W * 0.15, -H * 0.15, W * 1.15, H * 1.15], fill=255)
        vig = vig.filter(ImageFilter.GaussianBlur(160))
        im = Image.composite(im, Image.new("RGBA", (W, H), (0, 0, 0, 255)), vig)

        im.convert("RGB").save(OUT / f"{i + 1}.jpg", "JPEG", quality=86, optimize=True)
    print(f"wrote 9 placeholders to {OUT}")


if __name__ == "__main__":
    main()
