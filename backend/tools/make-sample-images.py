"""Regenerates backend/sample-images: gradient pictures in several formats, plus a not-really-HEIC.

Needs Pillow (`pip install pillow`); run from anywhere. The output is committed, so you only need this to change the samples.
"""
import colorsys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent / "sample-images"


def picture(label: str, hue: float, size=(1200, 800)) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size)
    pixels = image.load()
    for y in range(height):
        for x in range(0, width):
            t = (x / width + y / height) / 2
            r, g, b = colorsys.hls_to_rgb((hue + 0.12 * t) % 1, 0.62 - 0.28 * t, 0.65)
            pixels[x, y] = (int(r * 255), int(g * 255), int(b * 255))
    draw = ImageDraw.Draw(image)
    draw.ellipse((size[0] * 0.68, size[1] * 0.12, size[0] * 0.68 + 180, size[1] * 0.12 + 180), fill=(255, 255, 255))
    draw.text((48, height - 64), label, fill=(255, 255, 255))
    return image


def main() -> None:
    picture("cover", 0.92, (2400, 1600)).save(ROOT / "cover.jpg", quality=88)  # the "large JPEG"
    picture("bridge", 0.58).save(ROOT / "city" / "bridge.jpg", quality=85)
    picture("aurora", 0.40).save(ROOT / "nature" / "aurora.jpg", quality=85)
    picture("canyon", 0.05).save(ROOT / "nature" / "canyon.png")
    picture("dunes", 0.11).save(ROOT / "nature" / "dunes.webp", quality=80)
    (ROOT / "logo.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">'
        '<rect width="400" height="400" rx="48" fill="#0f766e"/><circle cx="200" cy="170" r="70" fill="#fff"/>'
        '<path d="M60 330 Q200 220 340 330" stroke="#fff" stroke-width="22" fill="none"/></svg>',
        encoding="utf-8",
    )
    (ROOT / "notes.txt").write_text("Not an image: listings must skip this file.\n", encoding="utf-8")
    # A HEIC container header with no picture inside. Browsers cannot show HEIC, which is the point.
    (ROOT / "nature" / "raw" / "IMG_0042.heic").write_bytes(b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic" + b"\x00" * 512)


if __name__ == "__main__":
    main()
