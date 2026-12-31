"""Validate the browser-printed catalog and its links before replacing the handout."""
import json
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from pypdf import PdfReader, PdfWriter

tmp = Path("tmp/pdfs")
source = PdfReader(tmp / "printed.pdf")
sections = json.loads((tmp / "pages.json").read_text(encoding="utf-8"))
if len(source.pages) != len(sections):
    raise ValueError(f"Expected {len(sections)} printed pages, got {len(source.pages)}")

output = PdfWriter()
output.add_metadata({"/Title": "Ghabra | دليل الأسعار | Retail and wholesale prices", "/Author": "Ghabra"})
for page in source.pages:
    output.add_page(page)

directory = Path("output/pdf")
directory.mkdir(parents=True, exist_ok=True)
target = directory / "Nawla-prices.pdf"
buffer = BytesIO()
output.write(buffer)
final = PdfReader(buffer)
if len(buffer.getbuffer()) > 2000000:
    raise ValueError("Check print assets. The handout should fit in 2 MB.")
if final.attachments or {"/OpenAction", "/AA"}.intersection(final.trailer["/Root"]):
    raise ValueError("Unexpected embedded file or document action")
for page, section in zip(final.pages, sections):
    content = page.extract_text()
    for code in section["codes"]:
        if code not in content:
            raise ValueError(f"Expected printed item {code}")
    urls = set()
    if "/AA" in page:
        raise ValueError("Unexpected page action")
    for ref in page["/Annots"]:
        link = ref.get_object()
        action = link.get("/A", {})
        if (link.get("/Subtype") != "/Link" or action.get("/S") != "/URI"
                or "/AA" in link or "/Next" in action):
            raise ValueError("Unexpected annotation or link action")
        urls.add(action["/URI"])
    if urls != {section["href"], *section["links"]}:
        raise ValueError("Check product and quick order destinations")
target.write_bytes(buffer.getvalue())
manifest = {"key": (tmp / "print-key.txt").read_text().strip(), "digest": sha256(target.read_bytes()).hexdigest()[:12]}
(directory / "edition.json").write_text(json.dumps(manifest) + "\n", encoding="utf-8")
print(f"{target}: {len(final.pages)} verified pages, {target.stat().st_size:,} bytes")
