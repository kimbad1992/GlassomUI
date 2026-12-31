#!/usr/bin/env python3
"""프로젝트에 필요한 파일만 복사하거나 외부 의존성이 없는 HTML 예시를 만든다."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys

ASSETS = Path(__file__).resolve().parents[1] / "assets"
STYLES = ("prism", "dew", "tactile")
# 모든 스타일을 고를 수 없는 대상
LIMITED = {"prism": ("prism",), "tactile": ("tactile",), "apple": ("prism", "dew"), "glsl": ("prism",)}
PRESETS = {"minimal": "starter-minimal.html", "dashboard": "dashboard.html"}
TACTILE_VIEWS = {"tactile-wave": "modules", "tactile-gallery": "gallery", "tactile-scroll": "scroll"}
SOURCES = {
    "web": ASSETS / "web",
    "fonts": ASSETS / "demo" / "fonts",
    "templates": Path(__file__).resolve().parents[1] / "templates",
    **{p: ASSETS / "native" / p for p in ("android", "apple", "glsl")},
}


SCENES = [
    ("mountain", "Moraine Lake", "BANFF", "Farwestern",
     "https://commons.wikimedia.org/wiki/File%3AMoraine_Lake_Panorama.jpg",
     "75400e86ae81a2d95cde10328b29d2cfdc0ff3684c27a3b2ab8db4d26260ee0a"),
    ("city", "Manhattan Bridge", "NEW YORK", "Luca Bravo",
     "https://commons.wikimedia.org/wiki/File%3AManhattan_Bridge_sunset._%28Unsplash%29.jpg",
     "212a7099b8a88d81cfb9f6b7878f3fd69e2f8f660cbc5aabdea0006edf038cfe"),
    ("forest", "Redwoods", "CALIFORNIA", "Shawn Miller · Library of Congress",
     "https://commons.wikimedia.org/wiki/File%3AGrove_of_redwood_trees_in_Redwood_National_and_State_Parks%2C_June_24%2C_2024.jpg",
     "64029e80f31655f57abd2613dae268ce93a261872b377714ed3bf80f71afb573"),
]


def gallery_script(script, photos):
    if not photos:
        def image(match):
            payload = (ASSETS / "demo" / "wallpapers" / match[1]).read_bytes()
            return "data:image/webp;base64," + base64.b64encode(payload).decode("ascii")
        return re.sub(r"\.\./demo/wallpapers/([\w.-]+\.webp)", image, script)
    scenes = []
    for key, title, place, by, url, sha in SCENES:
        payload = (photos / (key + ".jpg")).read_bytes()
        if not payload.startswith(b"\xff\xd8"):
            raise ValueError(f"{key}.jpg 파일이 JPEG가 아닙니다.")
        entry = {"src": "data:image/jpeg;base64," + base64.b64encode(payload).decode("ascii")}
        if hashlib.sha256(payload).hexdigest() == sha:
            entry.update(title=title, place=place, by=by, url=url)
        else:
            # 외부에서 받은 파일에 예시 사진 작가의 이름을 붙이지 않는다.
            entry.update(title=key.title(), place="LOCAL", bundled=True)
        scenes.append(entry)
    start = script.index("const scenes = [")
    end = script.index("];", start) + 2
    return script[:start] + "const scenes = " + json.dumps(scenes) + ";" + script[end:]


def offline_fonts():
    fonts = ASSETS / "demo" / "fonts"

    def embed(match):
        data = (fonts / match[1]).read_bytes()
        return "url(data:font/woff2;base64," + base64.b64encode(data).decode("ascii") + ")"

    css = (fonts / "pretendard.css").read_text(encoding="utf-8")
    license_text = (fonts / "OFL.txt").read_text(encoding="utf-8")
    return "/*\n" + license_text + "\n*/\n" + re.sub(r"url\(([\w.-]+\.woff2)\)", embed, css)


def offline_prism():
    """Package the interactive optical study without frame capture or remote scripts."""
    base = ASSETS / "prism"

    def source(name):
        return (base / name).read_text(encoding="utf-8").strip()

    def photo(name):
        data = (ASSETS / "demo" / "wallpapers" / (name + ".webp")).read_bytes()
        return "data:image/webp;base64," + base64.b64encode(data).decode("ascii")

    parts = {
        "SCENES": json.dumps([photo(name) for name in ("skyline", "alpine", "forest")]),
        "COMMON": source("common.frag"),
        "PLATES": source("plates.frag"),
        "FINISH": source("finish.frag").replace("@@GLYPH@@", source("icon.frag")),
        "GLASS_CPU": source("canvas.js"),
        "EVENTS": source("events.js"),
    }
    token = re.compile(r"@@([A-Z_]+)@@")
    parts["GLASS_GPU"] = token.sub(lambda m: parts[m[1]], source("gpu.js"))
    script = token.sub(lambda m: parts[m[1]], source("main.js"))
    style = offline_fonts() + "\n" + source("look.css")
    contents = ("<style>\n" + style + "\n</style>\n" + source("ui.html.in")
                + "\n<script>\n" + script.replace("</script", "<\\/script") + "\n</script>\n")
    return source("window.html.in").replace("@@CONTENTS@@", contents)


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"스타일 적용 위치를 확인하세요. {old!r}")
    return source.replace(old, new, 1)


def project_files(platform, style, preset=None):
    """Resolve all defaults before creating the destination. Preserve original file bytes elsewhere."""
    if platform == "project":
        if preset in TACTILE_VIEWS:
            yield from tactile_sources(TACTILE_VIEWS[preset])
            return
        if preset == "home":
            demo = ASSETS / "demo"
            html = (demo / "index.html").read_text(encoding="utf-8").replace("../web/", "./glass/")
            html = replace_once(html, "<html ", f'<html data-initial-style="{style or "prism"}" ')
            yield Path("index.html"), html.encode()
            for name in ("demo.css", "demo.js"):
                yield Path(name), (demo / name).read_bytes()
            for folder in ("fonts", "wallpapers"):
                for name, data in directory_files(demo / folder):
                    yield Path(folder) / name, data
        elif preset in PRESETS:
            for name, data in project_files("templates", style):
                if name.name == PRESETS[preset]:
                    yield Path("index.html"), data
                    break
            else:
                raise ValueError(f"템플릿 파일이 없습니다. {PRESETS[preset]}")
        else:
            yield Path("index.html"), (ASSETS / "project" / "index.html").read_bytes()
            yield from project_files("templates", style)
        for name, data in project_files("web", style):
            yield Path("glass") / name, data
        return
    src = SOURCES[platform]
    for path, data in directory_files(src):
        if style:
            if platform == "web" and path.name == "glassomui.js":
                data = replace_once(data, b"const defaultStyle='prism';",
                                    f"const defaultStyle='{style}';".encode())
            elif platform == "android" and path.name == "GlassOptics.java":
                data = replace_once(data, b"DEFAULT_MATERIAL = Material.PRISM;",
                                    f"DEFAULT_MATERIAL = Material.{style.upper()};".encode())
            elif platform == "apple" and path.name == "GlassomUI.swift":
                data = replace_once(data, b"static let `default`: GlassomStyle = .prism",
                                    f"static let `default`: GlassomStyle = .{style}".encode())
            elif platform == "templates" and path.suffix == ".html":
                marker = b"GlassomUI.mount(root, {"
                data = replace_once(data, marker, marker + f"style: '{style}', ".encode())
        yield path, data


def directory_files(src):
    files = sorted(p for p in src.rglob("*") if p.is_file() and not p.name.startswith("."))
    if not files:
        raise ValueError(f"{src.name} 소스 파일이 없습니다. 스킬 패키지를 확인하세요.")
    for path in files:
        yield path.relative_to(src), path.read_bytes()


def tactile_sources(view):
    """Editable, same-origin version of the standalone study. No media in a normal project."""
    folder = ASSETS / "tactile"
    html = (folder / "index.html").read_text(encoding="utf-8")
    if view:
        html = replace_once(html, "<html ", f'<html data-initial-view="{view}" ')
    html = html.replace("../demo/", "./").replace("../web/", "./glass/")
    html = replace_once(html, "<!-- @@ICONS@@ -->",
                        (ASSETS / "web" / "glassomui-icons.svg").read_text(encoding="utf-8"))
    yield Path("index.html"), html.encode()
    for name in ("glass-wall.js", "tactile.js", "tactile.css", "atlas.webp", "afterglow.webm"):
        yield Path(name), (folder / name).read_bytes()
    for photo in ("skyline.webp", "alpine.webp", "forest.webp"):
        name = Path("wallpapers") / photo
        yield name, (ASSETS / "demo" / name).read_bytes()
    for name, data in project_files("fonts", None):
        yield Path("fonts") / name, data
    for name, data in project_files("web", "tactile"):
        yield Path("glass") / name, data


def offline_demo(kind="demo", photos=None, style=None, view=None):
    base = ASSETS / kind
    prefix = "" if kind == "demo" else "../demo/"
    read = lambda path: path.read_text(encoding="utf-8")
    html = read(base / "index.html")
    if view:
        if kind != "tactile" or view not in ("modules", "gallery", "scroll"):
            raise ValueError("Unsupported initial Tactile view")
        html = html.replace("<html ", f'<html data-initial-view="{view}" ', 1)
    if style:
        if kind not in ("demo", "catalog", "gallery", "tactile") or style not in STYLES or (
                kind == "tactile" and style != "tactile"):
            raise ValueError("Unsupported initial glass style")
        html = replace_once(html, "<html ", f'<html data-initial-style="{style}" ')
        if kind == "gallery" and style != "prism":
            link = '<link rel="stylesheet" href="gallery.css">'
            layer = f'<link rel="stylesheet" href="../web/glassomui-{style}.css">'
            html = replace_once(html, link, layer + "\n" + link)
    for css_file in (
        prefix + "fonts/pretendard.css",
        "../web/glassomui-tokens.css",
        "../web/glassomui.css",
        "../web/glassomui-kit.css",
        "../web/glassomui-dew.css",
        "../web/glassomui-tactile.css",
        "../web/glassomui-all.css",
        kind + ".css",
    ):
        link = f'<link rel="stylesheet" href="{css_file}">'
        if link not in html:
            continue
        css = offline_fonts() if css_file.endswith("pretendard.css") else read(base / css_file)
        html = html.replace(link, "<style>\n" + css + "\n</style>")

    wallpapers = ASSETS / "demo" / "wallpapers"

    def embed_photo(match):
        photo = (wallpapers / match[1]).read_bytes()
        return 'src="data:image/webp;base64,' + base64.b64encode(photo).decode("ascii") + '"'

    html = re.sub(r'src="(?:\.\./demo/)?wallpapers/([\w.-]+\.webp)"', embed_photo, html)
    if kind == "tactile":
        atlas = base64.b64encode((base / "atlas.webp").read_bytes()).decode("ascii")
        html = html.replace('src="atlas.webp"', f'src="data:image/webp;base64,{atlas}"')
        film = base64.b64encode((base / "afterglow.webm").read_bytes()).decode("ascii")
        html = html.replace('data-src="afterglow.webm"', f'data-src="data:video/webm;base64,{film}"')
    if "<!-- @@ICONS@@ -->" in html:
        html = html.replace("<!-- @@ICONS@@ -->", read(ASSETS / "web" / "glassomui-icons.svg"))
    scripts = []
    extras = ("glass-wall.js",) if kind == "tactile" else ()
    for js_file in ("../web/glassomui.js", *extras, kind + ".js"):
        html = html.replace(f'<script defer src="{js_file}"></script>', "")
        js = read(base / js_file)
        if js_file == "gallery.js":
            js = gallery_script(js, photos)
        elif js_file == "catalog.js":
            js = gallery_script(js, None)
        scripts.append("<script>\n" + js.replace("</script", "<\\/script") + "\n</script>")
    return html.replace("</body>", "\n".join(scripts) + "\n</body>")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=["project", "demo", "gallery", "prism", "catalog", "tactile", *SOURCES])
    parser.add_argument("--preset", choices=[*PRESETS, "home", *TACTILE_VIEWS],
                        help="project의 편집 가능한 시작 화면 (생략하면 여울과 템플릿 4종)")
    parser.add_argument("destination", type=Path, help="새 HTML 파일 또는 비어 있는 대상 디렉터리")
    parser.add_argument("--photos", type=Path, help="gallery에 넣을 mountain.jpg, city.jpg, forest.jpg가 있는 디렉터리")
    parser.add_argument("--style", choices=STYLES, type=str.lower,
                        help="project, web, templates, android, apple, demo, catalog, gallery의 시작 스타일 (기본 prism, apple은 prism과 dew)")
    parser.add_argument("--view", choices=["modules", "gallery", "scroll"], help="tactile의 시작 화면")
    parser.add_argument("--source", action="store_true", help="tactile 시안을 수정할 수 있는 앱 폴더로 내보내기")
    args = parser.parse_args()
    if args.preset and args.platform != "project":
        parser.error("--preset은 project에만 쓸 수 있습니다.")
    if args.preset in TACTILE_VIEWS and args.style not in (None, "tactile"):
        parser.error("tactile-* 프리셋은 --style tactile만 지원합니다.")
    if args.source and args.platform != "tactile":
        parser.error("--source는 tactile에만 쓸 수 있습니다.")
    if args.photos and args.platform != "gallery":
        parser.error("--photos는 gallery에만 쓸 수 있습니다.")
    if args.style and args.platform == "fonts":
        parser.error("fonts에는 --style을 적용할 수 없습니다.")
    if args.style and args.style not in LIMITED.get(args.platform, STYLES):
        parser.error(f"{args.platform}은 {', '.join(LIMITED[args.platform])}만 지원합니다. 다른 스타일은 project 또는 web을 사용하세요.")
    if args.view and args.platform != "tactile":
        parser.error("--view는 tactile에만 쓸 수 있습니다.")
    dest = args.destination.expanduser().absolute()
    if dest.is_symlink() or dest.resolve().is_relative_to(ASSETS.parent):
        parser.error("스킬 원본 밖의 새 경로를 지정하세요. 심볼릭 링크는 대상이 될 수 없습니다.")
    if not args.source and args.platform != "project" and args.platform not in SOURCES:
        if dest.suffix.lower() != ".html":
            parser.error("예시는 .html 파일 경로를 지정하세요.")
        body = offline_prism() if args.platform == "prism" else offline_demo(args.platform, args.photos, args.style, args.view)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("x", encoding="utf-8") as stream:
            stream.write(body)
    else:
        if dest.exists() and (not dest.is_dir() or any(dest.iterdir())):
            parser.error("이미 사용 중인 경로입니다. 새 디렉터리를 지정하세요.")
        files = tactile_sources(args.view) if args.source else project_files(args.platform, args.style, args.preset)
        for name, data in list(files):
            target = dest / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as sink:
                sink.write(data)
    print(dest)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        print(f"복사하지 못했습니다. {exc}", file=sys.stderr)
        sys.exit(1)
