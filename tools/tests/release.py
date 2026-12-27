#!/usr/bin/env python3
"""Compare a complete local release download with a clean checkout of the release tag."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import runpy
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
KIT = ROOT / "skills" / "glassomui"
PAGES = {"GlassomUI.html": "demo", "GlassomUI-Catalog.html": "catalog",
         "GlassomUI-Prism.html": "prism", "STILL.html": "gallery"}
MOVIES = {name.replace(".html", ".mp4") for name in PAGES} | {"GlassomUI-Styles.mp4"}
FILES = set(PAGES) | MOVIES | {"glassomui.zip", "GlassomUI-Web.zip"}


def check(ok, message):
    if not ok:
        raise ValueError(message)


def command(*args):
    return subprocess.check_output(args, cwd=ROOT)


def checksums(folder):
    manifest = {}
    for line in (folder / "SHA256SUMS").read_text(encoding="ascii").splitlines():
        digest, _, name = line.partition("  ")
        check(name in FILES and name not in manifest, f"Unexpected or repeated file: {name}")
        path = folder / name
        check(path.is_file() and not path.is_symlink() and path.stat().st_size, name)
        check(hashlib.sha256(path.read_bytes()).hexdigest() == digest, f"SHA-256: {name}")
        manifest[name] = digest
    check(FILES == manifest.keys(), f"Missing checksums: {FILES - manifest.keys()}")


def contents(source, prefix):
    # Never install or run a downloaded ZIP. Compare its named entries in memory.
    result = {}
    seen = set()
    with ZipFile(source) as archive:
        for entry in archive.infolist():
            name = entry.filename
            check(name.startswith(prefix) and "\\" not in name and ":" not in name, name)
            check(not any(p in ("", ".", "..") for p in name.rstrip("/").split("/")), name)
            check(name.casefold() not in seen and entry.external_attr >> 28 != 10, name)
            seen.add(name.casefold())
            if not entry.is_dir():
                result[name[len(prefix):]] = archive.read(entry)
    return result


def match_zip(actual, expected):
    check(expected.keys() == actual.keys(), f"ZIP files differ: {expected.keys() ^ actual.keys()}")
    for name, data in expected.items():
        check(actual[name] == data, f"ZIP content differs: {name}")


def verify_bundles(folder, version):
    baseline = command("git", "archive", "--format=zip", "--prefix=glassomui/", "HEAD:skills/glassomui")
    skill = contents(io.BytesIO(baseline), "glassomui/")
    match_zip(contents(folder / "glassomui.zip", "glassomui/"), skill)
    sources = {"templates/": "", "assets/web/": "glass/", "assets/demo/fonts/": "fonts/"}
    expected = {dest + name[len(src):]: data for src, dest in sources.items()
                for name, data in skill.items() if name.startswith(src)}
    expected["glass/glassomui-webview.css"] = command(
        "node", "--input-type=module", "-e",
        "import {webviewCSS} from './skills/glassomui/scripts/webview-css.mjs';process.stdout.write(webviewCSS())")
    web = contents(folder / "GlassomUI-Web.zip", "glassomui-web/")
    check(version in web.pop("README.md").decode("utf-8"), "Web kit version")
    match_zip(web, expected)
    print(f"Git and ZIP contents match. Skill {len(skill)} files, web {len(web) + 1} including its README.")


def verify_pages(folder):
    # Only run the exporter from the checked-out sources. Require the three
    # original, credited JPEGs in the public STILL example.
    export = runpy.run_path(str(KIT / "scripts" / "export.py"))
    for page, kind in PAGES.items():
        actual = (folder / page).read_text(encoding="utf-8")
        if kind == "gallery":
            with TemporaryDirectory() as tmp:
                photos = Path(tmp)
                images = re.findall(r"data:image/jpeg;base64,([A-Za-z0-9+/=]+)", actual)
                check(len(images) == len(export["SCENES"]), "STILL photo count")
                for image, (key, *_, digest) in zip(images, export["SCENES"]):
                    data = base64.b64decode(image, validate=True)
                    check(hashlib.sha256(data).hexdigest() == digest, f"STILL photo: {key}")
                    (photos / (key + ".jpg")).write_bytes(data)
                expected = export["offline_demo"](kind, photos)
        elif kind == "prism":
            expected = export["offline_prism"]()
        else:
            expected = export["offline_demo"](kind)
        check(actual == expected, f"HTML differs: {page}")
        print("Reproduced", page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("download", type=Path)
    folder = parser.parse_args().download.resolve(strict=True)
    check(not command("git", "status", "--porcelain", "--", "skills/glassomui"), "Use a clean skill checkout")
    version = json.loads((KIT / "tokens.json").read_text(encoding="utf-8"))["meta"]["version"]
    links = re.findall(r"/releases/download/v" + re.escape(version) + r"/([\w.-]+)",
                       (ROOT / "README.md").read_text(encoding="utf-8"))
    check(set(links) == FILES | {"SHA256SUMS"}, "Check README download links")
    checksums(folder)
    verify_bundles(folder, version)
    verify_pages(folder)
    print(f"GlassomUI {version} verified. {len(FILES)} SHA-256 checks including {len(MOVIES)} videos.")


if __name__ == "__main__":
    main()
