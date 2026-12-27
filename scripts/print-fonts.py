"""Freeze the same variable web fonts for printing with embedded TrueType glyphs."""
import json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

target = Path("tmp/pdfs")
target.mkdir(parents=True, exist_ok=True)
manifest = json.loads(Path(".cache/manifest.json").read_text(encoding="utf-8"))
faces = {
    "alexandria": ("Alexandria", [400, 700]),
    "aref-ruqaa": ("Ruqaa", [700]),
    "dm-sans": ("DM", [400, 600, 700]),
    "fraunces": ("Fraunces", [600]),
}
styles = []
for font, (family, weights) in faces.items():
    for value in weights:
        path = manifest["fontPaths"][font]
        face = TTFont("dist" + path)
        if "fvar" in face:
            coordinates = {a.axisTag: a.defaultValue for a in face["fvar"].axes}
            coordinates["wght"] = value
            face = instantiateVariableFont(face, coordinates, inplace=True)
        face.flavor = None
        name = f"{font}-{value}.ttf"
        face.save(target / name)
        styles.append(f"@font-face{{font-family:{family};font-weight:{value};src:url({name}) format('truetype')}}")
(target / "fonts.css").write_text("\n".join(styles), encoding="utf-8")
