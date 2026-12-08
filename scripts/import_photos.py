"""Prepare a folder of photos for the tree.

The polaroid print area is square, so each photo is turned into a square
without losing anything: the photo is fitted inside the square and the empty
space is filled with a blurred, darkened copy of itself. Nothing gets cropped,
which matters for photos with handwritten text or cards at the edges.

Files are written as public/photos/1.jpg … N.jpg, ready to be picked up by
the app. Re-run any time you add/replace photos:

    python3 scripts/import_photos.py ~/Pictures/my-photos

Polaroid frames, borders and the slight gloss are added at runtime, so the
files here should stay plain photos.
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

OUT = Path(__file__).resolve().parent.parent / "public" / "photos"
SIZE = 900
QUALITY = 88


def main(src_dir: str) -> None:
    src = Path(src_dir).expanduser()
    files = sorted(
        [p for p in src.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}],
        key=lambda p: p.name,
    )
    if not files:
        sys.exit(f"no images found in {src}")

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.jpg"):
        old.unlink()

    for i, path in enumerate(files, start=1):
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            # blurred cover as the background, full photo fitted on top
            background = ImageOps.fit(im, (SIZE, SIZE), method=Image.LANCZOS)
            background = background.filter(ImageFilter.GaussianBlur(SIZE / 22))
            background = background.point(lambda v: int(v * 0.72))
            foreground = ImageOps.contain(im, (SIZE, SIZE), method=Image.LANCZOS)
            canvas = background.copy()
            canvas.paste(
                foreground,
                ((SIZE - foreground.width) // 2, (SIZE - foreground.height) // 2),
            )
            canvas.save(OUT / f"{i}.jpg", "JPEG", quality=QUALITY, optimize=True, progressive=True)
        print(f"{path.name} -> {i}.jpg")

    print(f"\n{len(files)} photos written to {OUT}")
    print(f'Now set TOTAL_NUMBERED_PHOTOS = {len(files)} in src/config.ts and rebuild.')


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(Path.home() / "Pictures"))
