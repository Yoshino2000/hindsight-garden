"""Build a deterministic installable ZIP and market-entry metadata; publish nothing."""

from pathlib import Path
import hashlib
import json
import re
import sys
import subprocess
import struct
import zipfile


ROOT = Path(__file__).resolve().parents[1]
SPECIES = ("sunflower", "hydrangea", "tulip", "daisy", "rose", "lavender", "cosmos", "lily")
AMBIENCE = ("swing", "butterfly", "bird-blue", "bird-robin", "bird-finch", "butterfly-amber", "butterfly-blue")
FILES = [
    "manifest.json", "icon.png", "background.js", "core.js", "store.js", "garden-layout.js", "i18n.js", "island.js",
    "ui/index.html", "ui/style.css", "ui/album.css", "ui/drawer.css", "ui/main.js", "ui/ambience.js", "ui/plant-guide.js", "ui/collection.js", "ui/features.css",
    "assets/collection/milestones.png", "assets/collection/themes.png",
    "ui/compact.css", "ui/achievements.css", "ui/themes.css", "ui/theme-effects.css", "ui/pond.css", "ui/focus.css", "ui/focus-status.js", "ui/variants.js", "ui/variants.css", "ui/breeze.js", "ui/breeze.css", "ui/bloom.css", "ui/glance.css", "ui/dark.css", "ui/scheme.js",
    *(f"assets/collection/props-{theme}.png" for theme in ("rain", "dusk", "blossom")),
    *(f"assets/{name}.png" for name in SPECIES),
    *(f"assets/garden/{name}.png" for name in SPECIES),
    *(f"assets/ambience/{name}.png" for name in AMBIENCE),
    "README.md", "README.en.md", "intro/zh/README.md", "docs/usage.zh-CN.md", "docs/usage.en.md", "docs/development.md",
    "docs/verification.md", "docs/releasing.md", "docs/artwork.md", "docs/artwork-ambience.md", "docs/artwork-ambience-070.md", "docs/plant-guide-sources.md", "docs/design-notes-forest.md", "docs/features-0110.md", "docs/artwork-collection-0110.md", "docs/features-0120.md", "docs/artwork-themes-0120.md",
    "docs/features-0130.md", "docs/features-0140.md", "docs/features-0150.md", "docs/screenshots/why-growth.jpg", "docs/screenshots/empty-garden.jpg", "docs/screenshots/meadow.jpg",
    "docs/features-0160.md", "docs/features-0170.md", "docs/features-0180.md", "docs/features-0200.md", "docs/features-0210.md", "docs/features-0220.md", "docs/features-0230.md", "docs/audit-0170.md", "docs/screenshots/breeze.jpg", "docs/screenshots/hidden-colors.jpg", "docs/screenshots/hidden-detail.jpg", "docs/screenshots/interface-en.jpg", "docs/screenshots/interface-ja.jpg",
    "docs/screenshots/garden.jpg", "docs/screenshots/album.jpg", "docs/screenshots/drawer.png", "docs/screenshots/current.png", "docs/screenshots/guide.png", "docs/screenshots/collection.jpg", "docs/screenshots/growing.png", "docs/screenshots/achievement.jpg", "docs/screenshots/rain.jpg", "docs/screenshots/dusk.jpg", "LICENSE",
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
    # ui/dark.css is generated from the light stylesheets; a stale copy would ship old colours.
    subprocess.run([sys.executable, "-X", "utf8", str(ROOT / "scripts" / "dark-theme.py"), "--check"], check=True)
    icon = (ROOT / "icon.png").read_bytes()
    png_size(icon)
    assert len(icon) <= 256 * 1024, "Icon exceeds Hindsight's 256 KB limit"
    for name in SPECIES:
        width, height = png_size((ROOT / "assets" / f"{name}.png").read_bytes())
        assert width > height and width >= 500, f"{name}: expected a five-column horizontal image strip"
        small_width, small_height = png_size((ROOT / "assets" / "garden" / f"{name}.png").read_bytes())
        assert min(small_width, small_height) >= 64, f"{name}: missing dedicated garden illustration"
    html = (ROOT / "ui/index.html").read_text(encoding="utf-8-sig")
    for name in ("milestones", "themes"):
        data = (ROOT / f"assets/collection/{name}.png").read_bytes()
        width, height = png_size(data)
        # Runtime atlases are resized copies of assets-source/; their cells must stay exact.
        assert width == height * 3 and height >= 200 and data[25] == 6, f"{name}: expected a 3:1 RGBA atlas"
    for theme in ("rain", "dusk", "blossom"):
        data = (ROOT / f"assets/collection/props-{theme}.png").read_bytes()
        width, height = png_size(data)
        assert height >= 400 and abs(width - height * 3) < height * 3 // 50 and data[25] == 6, f"{theme}: expected a three-cell RGBA atlas"
    for name in AMBIENCE:
        width, height = png_size((ROOT / "assets/ambience" / f"{name}.png").read_bytes())
        assert min(width, height) >= 64, f"{name}: missing ambience illustration"
        if name == "swing":
            assert width == height * 2, "Swing illustration needs two equal square layers"
        elif name.startswith("bird-"):
            assert width == height * 3, "Bird illustration needs three equal square poses"
    assert "../_page.js" in html, "Missing injected page bridge reference"
    assert "_page.js" not in FILES and "_worker.js" not in FILES
    destination = ROOT / "dist" / f'{manifest["id"]}-{manifest["version"]}.zip'
    destination.parent.mkdir(exist_ok=True)
    total = 0
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in FILES:
            data = (ROOT / name).read_bytes()
            if not name.endswith((".png", ".jpg")):
                data = data.decode("utf-8-sig").replace("\r\n", "\n").encode("utf-8")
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
            "zh-CN": "使用 Hindsight 活动累计种花，保存方案与任务记忆，查看周回顾、收藏成就和花园主题",
            "en": "Grow flowers from Hindsight activity, save planting plans and task notes, and explore weekly reviews, achievements and garden themes",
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
