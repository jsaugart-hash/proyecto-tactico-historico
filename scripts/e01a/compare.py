"""Compose the comparison from the two Playwright captures."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

root = Path(__file__).resolve().parents[2] / "docs" / "capturas"
pairs = (
    (root / "e00-escritorio.png", "E00  ·  Patio del olivar"),
    (root / "e01a" / "general.png", "E01A  ·  Barranco de la Encina"),
)
width, height = 1000, 705
result = Image.new("RGB", (2 * width + 60, height + 80), "#222a24")
draw = ImageDraw.Draw(result)
for index, (source, label) in enumerate(pairs):
    x = 20 + index * (width + 20)
    draw.text((x, 20), label, fill="#f3e5c7", font_size=22)
    with Image.open(source) as image:
        fitted = ImageOps.contain(image.convert("RGB"), (width, height), Image.Resampling.LANCZOS)
    result.paste(fitted, (x + (width - fitted.width) // 2, 55 + (height - fitted.height) // 2))
result.save(root / "e01a" / "comparativa.png", optimize=True)
