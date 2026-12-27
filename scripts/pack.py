"""Package only sample files. Never include private owner exports or project metadata."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path("meeting")
files = ["Start.html", "Nawla.html", "Nawla-prices.pdf"]
files.extend(["drafts/dar-rumman.json", "drafts/lemon-house.json"])
for lang in ["ar", "en"]:
    files.append(f"campaign/captions-{lang}.txt")
    for item in ["jasmine-post", "pomegranate-story", "olive-counter"]:
        files.append(f"campaign/{item}-{lang}.png")

guide = (root / "Start.html").read_text(encoding="utf-8")
for name in files[1:]:
    if name not in guide:
        raise ValueError(f"No link to {name} in the meeting notes")
    if not (root / name).is_file() or (root / name).is_symlink():
        raise ValueError(f"Missing file or unexpected link at {name}")

target = Path("output/Nawla-pitch.zip")
pending = target.with_suffix(".pending.zip")
with ZipFile(pending, "w", ZIP_DEFLATED, compresslevel=6) as archive:
    for name in files:
        archive.write(root / name, name)
with ZipFile(pending) as archive:
    if archive.namelist() != files or archive.testzip() is not None:
        raise ValueError("Unexpected files or damaged archive")
    for name in files:
        if sha256(archive.read(name)).digest() != sha256((root / name).read_bytes()).digest():
            raise ValueError(f"Incorrect bytes for {name}")
pending.replace(target)
print(f"{target}: {len(files)} verified files, {target.stat().st_size:,} bytes")
