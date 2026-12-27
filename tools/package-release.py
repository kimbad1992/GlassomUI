#!/usr/bin/env python3
"""Assemble the public download set from a clean release commit and verified media."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "skills" / "glassomui"
DEMOS = ROOT / "examples" / "GlassomUI-Demos.zip"


def run(*args):
    return subprocess.check_output(args, cwd=ROOT)


def bundle(path, prefix, entries):
    with ZipFile(path, "x") as archive:
        for name, data in sorted(entries.items()):
            info = ZipInfo(f"{prefix}/{name}")
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=6)


def sources(files):
    # Windows checkouts may have CRLF. Leave photos, fonts and video untouched.
    return {path.as_posix(): data.replace(b"\r\n", b"\n") if path.suffix in
            {".html", ".css", ".js", ".mjs", ".mts", ".json", ".svg", ".txt"} else data
            for path, data in files}


def assemble(out, photos, movies, apk):
    if run("git", "status", "--porcelain", "--", "skills/glassomui", "examples", "tools", "media"):
        raise ValueError("Commit the release sources before packaging")
    verify = runpy.run_path(str(ROOT / "tools" / "tests" / "release.py"))
    kit = runpy.run_path(str(KIT / "scripts" / "export.py"))
    version = json.loads((KIT / "tokens.json").read_text(encoding="utf-8"))["meta"]["version"]
    docs = f"https://github.com/kimbad1992/GlassomUI/tree/v{version}"
    for key, *_, sha in kit["SCENES"]:
        if hashlib.sha256((photos / (key + ".jpg")).read_bytes()).hexdigest() != sha:
            raise ValueError(f"Expected original photo: {key}.jpg")
    for movie in verify["MOVIES"]:
        if not (movies / movie).is_file():
            raise FileNotFoundError(movies / movie)
    if not apk.is_file():
        raise FileNotFoundError(apk)
    out.mkdir(parents=True)
    run("git", "-c", "core.autocrlf=false", "archive", "--format=zip", "--prefix=glassomui/",
        "--output=" + str(out / "glassomui.zip"), "HEAD:skills/glassomui")
    shutil.copyfile(DEMOS, out / DEMOS.name)
    shutil.copyfile(apk, out / "GlassomUI-Android-demo.apk")
    web = sources(kit["project_files"]("project", None))
    web.update({"fonts/" + name: data for name, data in sources(kit["project_files"]("fonts", None)).items()})
    web["glass/glassomui-webview.css"] = run(
        "node", "--input-type=module", "-e",
        "import {webviewCSS} from './skills/glassomui/scripts/webview-css.mjs';process.stdout.write(webviewCSS())")
    web["README.md"] = f"""# GlassomUI {version} 웹 시작 파일

[여울](index.html)을 열고 화면 설정에서 Prism, Dew, Tactile을 바꿔 보세요. 기본값은 Prism입니다.
[첫 화면](starter-minimal.html), [대시보드](dashboard.html), [목록 필터](list-filter.html),
[설정 시트](settings-sheet.html)도 이 폴더에서 바로 실행할 수 있습니다.

## 기존 앱에 적용하기

1. `glass` 폴더를 복사합니다. 예제의 Pretendard 글꼴을 쓴다면 `fonts`와 [라이선스](fonts/OFL.txt)도 보관하세요.
2. `glass/glassomui-all.css`와 `glass/glassomui.js`를 같은 버전으로 한 번씩 불러옵니다.
3. 마운트할 때 `GlassomUI.mount(root, {{style: 'tactile'}})`로 시작 스타일을 고릅니다.
   실행 중에는 `ui.update({{style: 'dew'}})`로 바꿉니다. WebGL 2를 쓸 수 없으면 Dew는 Prism으로 표시됩니다.

ES 모듈은 HTTP로 열고 `import {{mount}} from './glass/glassomui.mjs'`를 사용하세요.
CSS 레이어를 지원하지 않는 WebView에서는 `glassomui-webview.css`를 사용할 수 있습니다.
[웹 API와 지원 범위]({docs}/skills/glassomui/references/web.md)
""".encode()
    bundle(out / "GlassomUI-Web.zip", "glassomui-web", web)
    study = sources(kit["tactile_sources"](None))
    study["README.md"] = f"""# GlassomUI {version} · Tactile

압축을 모두 풀고 이 폴더에서 `python3 -m http.server 8000 --bind 127.0.0.1`을 실행하세요.
Windows에서는 `python`을 사용할 수 있습니다. [시연 열기](http://127.0.0.1:8000/)

모듈에서 빛줄기를 가로질러 움직이고 한 번 눌러 보세요. 갤러리에서는 유리 벽을 끌거나 내 영상을 열 수 있습니다.
스크롤에서는 휠과 터치 또는 자동 스크롤로 카드의 굴절을 비교하세요.
WebGL 2를 쓸 수 없거나 동작 줄이기가 켜져 있으면 갤러리는 사진 목록으로 바뀝니다.
동영상 재생을 지원하지 않는 브라우저에서는 영상 자리에 사진을 보여 줍니다.

`tactile.js`는 입력과 장면 전환을, `glass-wall.js`는 갤러리를, `glass/`는 공통 UI를 담당합니다.
[사용 방법과 자산 출처]({docs}/skills/glassomui/references/tactile.md) · [글꼴 라이선스](fonts/OFL.txt)
""".encode()
    bundle(out / "GlassomUI-Tactile-Study.zip", "glassomui-tactile", study)
    for filename, (kind, view) in verify["PAGES"].items():
        html = kit["offline_prism"]() if kind == "prism" else kit["offline_demo"](
            kind, photos if kind == "gallery" else None, view=view)
        (out / filename).write_bytes(html.encode())
    films = {"index.html": run("git", "show", "HEAD:media/films/index.html")}
    for name in verify["MOVIES"]:
        shutil.copyfile(movies / name, out / name)
        films[name] = (out / name).read_bytes()
    bundle(out / "GlassomUI-Videos.zip", "glassomui-videos", films)
    sums = "".join(f"{hashlib.sha256((out / name).read_bytes()).hexdigest()}  {name}\n"
                   for name in sorted(verify["FILES"]))
    (out / "SHA256SUMS").write_bytes(sums.encode("ascii"))
    subprocess.run([sys.executable, "tools/tests/release.py", str(out)], cwd=ROOT, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New directory outside the source tree, or under artifacts/")
    parser.add_argument("--photos", type=Path, required=True, help="Original mountain, city and forest JPEGs")
    parser.add_argument("--movies", type=Path, required=True, help="Eight full-size, checked MP4 files")
    parser.add_argument("--apk", type=Path, required=True, help="Signed Android sample demo APK")
    args = parser.parse_args()
    assemble(args.output.resolve(), args.photos, args.movies, args.apk)
