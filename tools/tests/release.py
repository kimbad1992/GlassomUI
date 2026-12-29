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
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
KIT = ROOT / "skills" / "glassomui"
PAGES = {
    "GlassomUI.html": ("demo", None),
    "GlassomUI-Catalog.html": ("catalog", None),
    "GlassomUI-Prism.html": ("prism", None),
    "STILL.html": ("gallery", None),
    "GlassomUI-Tactile.html": ("tactile", None),
    "GlassomUI-Gallery.html": ("tactile", "gallery"),
    "GlassomUI-Scroll.html": ("tactile", "scroll"),
}
MOVIES = {"GlassomUI.mp4", "GlassomUI-Prism.mp4", "GlassomUI-Styles.mp4", "GlassomUI-Catalog.mp4",
          "STILL.mp4", "GlassomUI-Tactile.mp4", "GlassomUI-Home.mp4", "GlassomUI-Web.mp4"}
FILES = set(PAGES) | MOVIES | {"glassomui.zip", "GlassomUI-Web.zip", "GlassomUI-Tactile-Study.zip",
                              "GlassomUI-Videos.zip", "GlassomUI-Demos.zip", "GlassomUI-Android-demo.apk"}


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
    baseline = command("git", "-c", "core.autocrlf=false", "archive", "--format=zip", "--prefix=glassomui/", "HEAD:skills/glassomui")
    skill = contents(io.BytesIO(baseline), "glassomui/")
    match_zip(contents(folder / "glassomui.zip", "glassomui/"), skill)
    # The badge, sheet and toast isolate the minor digit to keep their layout stable.
    catalog = skill["assets/catalog/index.html"].decode("utf-8")
    labels = re.findall(r'(\d+)\.<span class="cat-minor">(\d+)</span>\.(\d+)', catalog)
    check([".".join(parts) for parts in labels] == [version] * 3, "Catalog badge, sheet or toast version")
    sources = {"templates/": "", "assets/web/": "glass/", "assets/demo/fonts/": "fonts/"}
    expected = {dest + name[len(src):]: data for src, dest in sources.items()
                for name, data in skill.items() if name.startswith(src)}
    expected["index.html"] = skill["assets/project/index.html"]
    expected["glass/glassomui-webview.css"] = command(
        "node", "--input-type=module", "-e",
        "import {webviewCSS} from './skills/glassomui/scripts/webview-css.mjs';process.stdout.write(webviewCSS())")
    web = contents(folder / "GlassomUI-Web.zip", "glassomui-web/")
    check(version in web.pop("README.md").decode("utf-8"), "Web kit version")
    match_zip(web, expected)
    export = runpy.run_path(str(KIT / "scripts" / "export.py"))
    study = contents(folder / "GlassomUI-Tactile-Study.zip", "glassomui-tactile/")
    check(version in study.pop("README.md").decode("utf-8"), "Study version")
    expected_study = {path.as_posix(): data if path.suffix in {".webp", ".woff2", ".webm"} else
                      data.replace(b"\r\n", b"\n") for path, data in export["tactile_sources"](None)}
    match_zip(study, expected_study)

    demos = folder / "GlassomUI-Demos.zip"
    check(demos.read_bytes() == command("git", "show", "HEAD:examples/GlassomUI-Demos.zip"), "Demo ZIP differs")
    subprocess.run([sys.executable, "tools/pack-previews.py", "--check", str(demos)], cwd=ROOT, check=True)
    films = contents(folder / "GlassomUI-Videos.zip", "glassomui-videos/")
    check(films.pop("index.html") == command("git", "show", "HEAD:media/films/index.html"), "Playlist differs")
    check(films.keys() == MOVIES, "Movie set differs")
    for name, movie in films.items():
        check(movie[4:8] == b"ftyp" and movie == (folder / name).read_bytes(), f"Movie differs: {name}")
    with ZipFile(folder / "GlassomUI-Android-demo.apk") as apk:
        check({"AndroidManifest.xml", "resources.arsc", "classes.dex"} <= set(apk.namelist()), "APK entries")
        check(not any(n.lower().endswith((".keystore", ".jks", ".p12", ".key")) for n in apk.namelist()),
              "Unexpected key in APK")
        check(apk.testzip() is None, "APK CRC")
    print(f"ZIP contents match. Skill {len(skill)} files, web {len(web) + 1}, study {len(study) + 1}.")
    print("Verified demo ZIP, playlist, individual movies and APK structure.")


def verify_pages(folder):
    # Only run the exporter from the checked-out sources. Require the three
    # original, credited JPEGs in the public STILL example.
    export = runpy.run_path(str(KIT / "scripts" / "export.py"))
    for page, (kind, view) in PAGES.items():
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
            expected = export["offline_demo"](kind, view=view)
        check(actual == expected, f"HTML differs: {page}")
        print("Reproduced", page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("download", type=Path)
    folder = parser.parse_args().download.resolve(strict=True)
    check(not command("git", "status", "--porcelain", "--", "skills/glassomui", "examples", "media", "tools",
                      "README.md"), "Use a clean release checkout")
    version = json.loads((KIT / "tokens.json").read_text(encoding="utf-8"))["meta"]["version"]
    links = re.findall(r"/releases/download/v" + re.escape(version) + r"/([\w.-]+)",
                       (ROOT / "README.md").read_text(encoding="utf-8"))
    check(set(links) == FILES | {"SHA256SUMS"}, "Check README download links")
    check({p.name for p in folder.iterdir()} == FILES | {"SHA256SUMS"}, "Use a complete, separate download folder")
    checksums(folder)
    verify_bundles(folder, version)
    verify_pages(folder)
    print(f"GlassomUI {version} verified. {len(FILES)} SHA-256 checks including {len(MOVIES)} videos.")


if __name__ == "__main__":
    main()
