#!/usr/bin/env python3
"""Build a local, offline demo shelf from the skill's real exports and README captures."""
import argparse
import json
from pathlib import Path
import re
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "glassomui"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SKILL / "scripts"))
import export as kit  # noqa: E402

# Standalone examples inline the same fonts and photos. Store each byte sequence
# once. The launcher joins the slices only when opening or saving that page.
DATA = re.compile(r"(data:(?:image/webp|font/woff2|video/webm);base64,[A-Za-z0-9+/=]+)")


def pages():
    for style in kit.STYLES:
        for kind in ("demo", "catalog", "gallery"):
            yield f"{kind}-{style}", kit.offline_demo(kind, style=style)
    for view in ("modules", "gallery", "scroll"):
        yield f"tactile-{view}", kit.offline_demo("tactile", view=view)
    yield "prism", kit.offline_prism()


def library():
    chunks, index, documents = [], {}, {}

    def split(html):
        parts = []
        for chunk in DATA.split(html):
            if chunk not in index:
                index[chunk] = len(chunks)
                chunks.append(chunk)
            parts.append(index[chunk])
        return parts

    for name, html in pages():
        documents[name] = split(html)
    fonts = split(kit.offline_fonts())
    source = json.dumps({"chunks": chunks, "pages": documents, "fonts": fonts},
                        ensure_ascii=False, separators=(",", ":"))
    return ("const demos=" + source + ";\n").encode()


def members():
    def text(path):
        return path.read_text(encoding="utf-8").encode()

    yield "index.html", text(ROOT / "examples" / "showcase" / "index.html.in")
    yield "demos.js", library()
    yield "OFL.txt", text(kit.ASSETS / "demo" / "fonts" / "OFL.txt")
    for name in ("tactile", "tactile-gallery", "tactile-scroll", "prism"):
        yield f"images/{name}.webp", (SKILL / "references" / "images" / (name + ".webp")).read_bytes()
    yield "images/home.webp", (ROOT / "media" / "home.webp").read_bytes()
    for style in kit.STYLES:
        for kind in ("project", "demo", "catalog", "gallery"):
            cover = f"{kind}-{style}.webp"
            yield "images/" + cover, (ROOT / "examples" / "showcase" / "images" / cover).read_bytes()
        for path, data in kit.project_files("project", style):
            if path.suffix in {".html", ".js", ".mjs", ".mts", ".css", ".json", ".svg"}:
                data = data.replace(b"\r\n", b"\n")
            yield f"web/{style}/{path.as_posix()}", data


def verify(path):
    with zipfile.ZipFile(path) as archive:
        names = set()
        for name, data in members():
            if data != archive.read(name):
                raise ValueError(f"Stale demo file: {name}")
            names.add(name)
        if len(names) != len(archive.namelist()):
            raise ValueError("Unexpected or duplicate files in the archive")
        # Independently check that even embedded video, fonts and photos survive
        # the JavaScript serialization without any byte changes.
        js = archive.read("demos.js").decode()
        book = json.loads(js[len("const demos="):-2])
        for key, html in pages():
            if "".join(book["chunks"][n] for n in book["pages"][key]) != html:
                raise ValueError(f"Export mismatch: {key}")
        print(f'OK: {len(book["pages"])} standalone pages, {len(kit.STYLES)} web projects, '
              f'{len(names)} entries, {path.stat().st_size / 1048576:.2f} MiB')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Fresh output path, or an existing ZIP with --check")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not args.check:
        with zipfile.ZipFile(args.archive, "x") as archive:
            for name, data in members():
                info = zipfile.ZipInfo(name)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    verify(args.archive)


if __name__ == "__main__":
    main()
