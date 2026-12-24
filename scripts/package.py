"""Build a deterministic installable ZIP and market-entry metadata; publish nothing."""

from pathlib import Path
import hashlib
import json
import re
import struct
import zipfile


ROOT = Path(__file__).resolve().parents[1]
SPECIES = ("sunflower", "hydrangea", "tulip", "daisy", "rose", "lavender", "cosmos", "lily")
AMBIENCE = ("bird-blue", "bird-robin", "bird-finch", "butterfly", "butterfly-amber", "butterfly-blue")
SCENES = [f"assets/scene/{shape}-{light}{weather}{items}.png" for shape in ("tall", "wide") for light in ("day", "night")
          for weather in ("", "-rain", "-dusk", "-blossom") for items in ("", "-items")]
README_PICTURES = ("flowers", "pond", "shed", "lamp", "tree", "cat", "scenes", "lawn",
                   *(f"{name}.{lang}" for name in ("plant", "album", "badges") for lang in ("en", "zh-CN")))
# Everything the plugin needs to run. scripts/preview.py serves exactly these files.
RUNTIME = [
    "manifest.json", "icon.png", "background.js", "core.js", "store.js", "garden-layout.js", "i18n.js", "island.js",
    "ui/index.html", "ui/style.css", "ui/scene.css", "ui/panels.css",
    "ui/scheme.js", "ui/scene-data.js", "ui/main.js", "ui/ambience.js", "ui/plant-guide.js", "ui/collection.js",
    "ui/focus-status.js", "ui/variants.js", "ui/breeze.js",
    *SCENES,
    *(f"assets/{name}.png" for name in SPECIES),
    *(f"assets/garden/{name}{size}{rare}.png" for name in SPECIES for size in ("", "-small", "-large") for rare in ("", "-hidden")),
    *(f"assets/ambience/{name}.png" for name in AMBIENCE),
    *(f"assets/collection/{name}.png" for name in ("medals", "props", "yard")),
]
FILES = [
    *RUNTIME, "LICENSE", "README.md", "README.zh-CN.md", "intro/zh/README.md",
    "docs/usage.zh-CN.md", "docs/usage.en.md", "docs/artwork.md", "docs/plant-guide-sources.md",
    "docs/screenshots/garden.jpg", *(f"docs/readme/{name}.webp" for name in README_PICTURES),
]


def png_size(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data) < 33:
        raise ValueError("Image is not a PNG")
    if data[12:16] != b"IHDR":
        raise ValueError("Missing PNG header")
    return struct.unpack(">II", data[16:24])


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8-sig"))
    metadata = json.loads((ROOT / "package.json").read_text(encoding="utf-8-sig"))
    assert manifest["id"] == "hindsight-garden"
    assert re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"])
    assert metadata["version"] == manifest["version"], "Version mismatch"
    assert manifest["permissions"] == ["focus.changed", "focus.app", "focus.title", "focus.category",
                                       "categories.read", "super_categories.read", "notifications", "island"]
    assert manifest["storage_mb"] == 64 and manifest["runs_in_background"] is True
    assert manifest["opens_in"] == "window"
    for name in FILES:
        assert (ROOT / name).is_file(), f"Missing package file: {name}"
    unlisted = sorted(str(path.relative_to(ROOT)) for folder in ("ui", "assets") for path in (ROOT / folder).rglob("*")
                      if path.is_file() and path.name != ".DS_Store" and path.relative_to(ROOT).as_posix() not in FILES)
    assert not unlisted, f"Files the package would leave out: {unlisted}"
    icon = (ROOT / "icon.png").read_bytes()
    png_size(icon)
    assert len(icon) <= 256 * 1024, "Icon exceeds Backglance's 256 KB limit"
    for name in SPECIES:
        width, height = png_size((ROOT / "assets" / f"{name}.png").read_bytes())
        assert width % 5 == 0 and width > height, f"{name}: expected five equal stages side by side"
        for size in ("", "-small", "-large"):
            flower = (ROOT / f"assets/garden/{name}{size}.png").read_bytes()
            rare = (ROOT / f"assets/garden/{name}{size}-hidden.png").read_bytes()
            assert png_size(flower) == png_size(rare), f"{name}{size}: the rare color must fit the same place"
    for name in SCENES:
        # The five things the yard gains are drawn on five layers, each as large as the yard itself.
        if name.endswith("-items.png"):
            width, height = png_size((ROOT / name.replace("-items", "")).read_bytes())
            assert png_size((ROOT / name).read_bytes()) == (width * 5, height), f"{name}: expected five layers the size of the yard"
    html = (ROOT / "ui/index.html").read_text(encoding="utf-8-sig")
    for link in re.findall(r'(?:href|src)="([^"#]+)"', html):
        if link != "../_page.js":
            assert (ROOT / "ui" / link).resolve().relative_to(ROOT).as_posix() in FILES, f"Page file not packaged: {link}"
    assert "../_page.js" in html, "Missing injected page bridge reference"
    assert "_page.js" not in FILES and "_worker.js" not in FILES
    destination = ROOT / "dist" / f'{manifest["id"]}-{manifest["version"]}.zip'
    destination.parent.mkdir(exist_ok=True)
    total = 0
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in FILES:
            data = (ROOT / name).read_bytes()
            if not name.endswith((".png", ".jpg", ".webp")):
                text = data.decode("utf-8-sig").replace("\r\n", "\n")
                # The films in the READMEs are for GitHub and too heavy to ship; the package shows a still instead.
                data = re.sub(r"docs/media/time-garden\.[\w-]+\.webp", "docs/readme/scenes.webp", text).encode("utf-8")
            total += len(data)
            entry = zipfile.ZipInfo(name, date_time=(2026, 10, 25, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    assert total <= 100 * 1024 * 1024, "Unpacked package exceeds host limit"
    with zipfile.ZipFile(destination) as archive:
        assert set(archive.namelist()) == set(FILES)
        assert archive.testzip() is None
        assert json.loads(archive.read("manifest.json")) == manifest
        assert archive.read("icon.png") == icon
    digest = hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix(".zip.sha256").write_text(
        f"{digest}  {destination.name}\n", encoding="utf-8")
    entry = {
        "id": manifest["id"], "name": manifest["name"], "author": "Yoshino2000",
        "description": {
            "zh-CN": "用看书、编程这类时间养花，开了就自动栽进像素院子，后面还会多出小屋和大树",
            "en": "Grow flowers with reading or coding time. Blooms fill a pixel yard, and later a shed and a tree show up",
        },
        "repo": "Yoshino2000/hindsight-garden",
        "versions": [{
            "version": manifest["version"],
            "url": f'https://github.com/Yoshino2000/hindsight-garden/releases/download/{manifest["version"]}/{destination.name}',
            "sha256": digest, "permissions": manifest["permissions"],
            "storage_mb": manifest["storage_mb"],
        }],
    }
    (destination.parent / "market-entry.json").write_text(
        json.dumps(entry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"zip": str(destination), "bytes": destination.stat().st_size,
                      "unpacked_bytes": total, "sha256": digest, "files": FILES},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
