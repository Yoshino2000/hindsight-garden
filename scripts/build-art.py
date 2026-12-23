"""Builds every picture outside assets/scene/ from the drawings in assets-source/.

Each drawing holds several things in a row on a transparent background. They are cut apart, scaled
together and set into equal cells, so no size or baseline depends on how a drawing was spaced.
The rare colours are the same flowers with only the petals recoloured. Needs numpy, scipy, Pillow.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SPECIES = ("sunflower", "hydrangea", "tulip", "daisy", "rose", "lavender", "cosmos", "lily")
CELL = (500, 800)  # one pot stage; five in a row
FLOWER = 640       # one garden flower, standing on the bottom edge
# Petal colour of each species (hue range in degrees, or "white") and the rare colour it becomes.
RARE = {
    "sunflower": ((22, 57), "#f08cb8"), "hydrangea": ((190, 310), "#f2965c"),
    "tulip": ((335, 28), "#4aa8e8"), "daisy": ("white", "#a77be0"),
    "rose": ((335, 28), "#6f7fe8"), "lavender": ((245, 325), "#4cc9a6"),
    "cosmos": ((295, 28), "#f5a13c"), "lily": ("white", "#ee7fa8"),
}


def load(path):
    a = np.asarray(Image.open(path).convert("RGBA")).copy()
    a[a[..., 3] < 128] = 0
    a[a[..., 3] > 0, 3] = 255
    labels, _ = ndimage.label(a[..., 3] > 0, structure=np.ones((3, 3)))
    small = np.bincount(labels.ravel()) < 60
    small[0] = False
    a[small[labels]] = 0
    return a


def cut(a, count):
    """The `count` biggest shapes, left to right, each cropped with the loose bits nearest to it,
    plus where its box was in the drawing."""
    solid, _ = ndimage.label(a[..., 3] > 0, structure=np.ones((3, 3)))
    sizes = np.bincount(solid.ravel()); sizes[0] = 0
    main = sorted(np.argsort(sizes)[-count:], key=lambda i: ndimage.center_of_mass(solid == i)[1])
    # Whole loose shapes go to one thing, so a petal is never cut between two.
    loose, m = ndimage.label(a[..., 3] > 0, structure=np.ones((3, 3)))
    far = np.stack([ndimage.minimum(ndimage.distance_transform_edt(solid != i), loose, np.arange(m + 1)) for i in main])
    owner = far.argmin(0)[loose]
    for k, i in enumerate(main): owner[solid == i] = k
    parts = []
    for k in range(count):
        mine = (owner == k) & (a[..., 3] > 0); ys, xs = np.nonzero(mine)
        x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        part = np.where(mine[..., None], a, 0).astype(np.uint8)[y0:y1, x0:x1]
        parts.append((part, (x0, y0, x1, y1)))
    return parts


def scaled(part, scale):
    return Image.fromarray(part).resize((round(part.shape[1] * scale), round(part.shape[0] * scale)), Image.Resampling.NEAREST)


def save(sheet, path, colours=95):
    """Flat colours and hard edges: a small palette holds the whole drawing."""
    a = np.asarray(sheet.convert("RGBA")); seen = a[..., 3] > 127
    if not seen.any(): raise ValueError(f"{path}: empty picture")
    # The palette is chosen from visible pixels only, then the background gets its own entry.
    swatch = Image.fromarray(a[seen][None, :, :3]).quantize(colours, Image.Quantize.MEDIANCUT, kmeans=3)
    flat = Image.fromarray(np.where(seen[..., None], a[..., :3], 0).astype(np.uint8)).quantize(palette=swatch, dither=0)
    index = np.where(seen, np.asarray(flat), colours).astype(np.uint8)
    out = Image.fromarray(index, "P"); out.putpalette((swatch.getpalette() + [0] * 768)[:colours * 3] + [0, 0, 0])
    out.save(path, optimize=True, transparency=colours)


def foot(part):
    """Centre of the pot's foot, measured on its lowest rows."""
    high = part.shape[0]
    xs = np.nonzero((part[int(high - max(6, high * .05)):high - 2, :, 3] > 0).any(0))[0]
    return (xs.min() + xs.max() + 1) / 2


def read_pot(path):
    parts = [part for part, _ in cut(load(path), 5)]
    feet = [foot(part) for part in parts]; width = parts[0].shape[1]  # the first stage is the pot alone
    room = min(min((CELL[0] / 2 - 3) / max(cx, part.shape[1] - cx), (CELL[1] - 6) / part.shape[0]) for part, cx in zip(parts, feet))
    return parts, feet, width, room


def write_pot(drawing, size, path):
    parts, feet, width, _ = drawing; scale = size / width; sheet = Image.new("RGBA", (CELL[0] * 5, CELL[1]))
    for k, (part, cx) in enumerate(zip(parts, feet)):
        im = scaled(part, scale)
        sheet.paste(im, (round(CELL[0] / 2 - cx * scale) + k * CELL[0], CELL[1] - 2 - im.height))
    save(sheet, path)


def petals(a, name):
    rgb = a[..., :3].astype(float) / 255; high, low = rgb.max(-1), rgb.min(-1); spread = high - low
    sat = np.where(high > 0, spread / np.maximum(high, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(high == r, ((g - b) / np.maximum(spread, 1e-6)) % 6, np.where(high == g, (b - r) / np.maximum(spread, 1e-6) + 2, (r - g) / np.maximum(spread, 1e-6) + 4)) * 60
    seen = a[..., 3] > 0; want = RARE[name][0]
    if want == "white": return seen & (high > .5) & (sat < (.42 if name == "lily" else .24)) & ((sat < .2) | (hue < 62))
    first, last = want
    inside = (hue >= first) & (hue <= last) if first < last else (hue >= first) | (hue <= last)
    return seen & inside & (sat > (.1 if name == "hydrangea" else .16)) & (high > {"sunflower": .62, "rose": .15}.get(name, .2))


def rare(a, name):
    """The same drawing with its petals in the rare colour, light and shade kept."""
    out = a.copy(); mask = petals(a, name); goal = np.array([int(RARE[name][1][i:i + 2], 16) for i in (1, 3, 5)], float)
    tone = a[..., :3].astype(float) @ [.3, .59, .11]; low, mid, high = np.percentile(tone[mask], (2, 55, 98))
    at = np.interp(tone[mask], (low, mid, high), (0, .55, 1))[:, None]
    dark, light = goal * .42, goal + (255 - goal) * .68
    out[mask, :3] = np.where(at < .55, dark + (goal - dark) * at / .55, goal + (light - goal) * (at - .55) / .45).astype(np.uint8)
    return out


def flowers(sheet, names, size, scale, out):
    for name, (part, _) in zip(names, cut(load(sheet), 4)):
        for colour, art in (("", part), ("-hidden", rare(part, name))):
            im = scaled(art, scale)
            cell = Image.new("RGBA", (FLOWER, FLOWER)); cell.paste(im, ((FLOWER - im.width) // 2, FLOWER - 2 - im.height))
            save(cell, out / f"{name}{'' if size == 'medium' else '-' + size}{colour}.png")


def largest(sheet):
    return max(max(part.shape[:2]) for part, _ in cut(load(sheet), 4))


def props(path, out): row(cut(load(path), 3), 360, out, bottom=True)


def row(parts, cell, out, bottom=False):
    """Things drawn together, at one scale, centred in equal cells or standing on their bottom edge."""
    scale = min(min((cell - 4) / part.shape[0], (cell - 4) / part.shape[1]) for part, _ in parts)
    sheet = Image.new("RGBA", (cell * len(parts), cell))
    for k, (part, _) in enumerate(parts):
        im = scaled(part, scale)
        sheet.paste(im, (k * cell + (cell - im.width) // 2, cell - im.height - 2 if bottom else (cell - im.height) // 2))
    save(sheet, out, 200)


def poses(a, count, cell, out):
    """Wing positions of one animal. The head marks the same spot in each, so it does not jump."""
    parts = cut(a, count); top, bottom = min(b[1] for _, b in parts), max(b[3] for _, b in parts)
    width = max(b[2] - b[0] for _, b in parts); scale = min((cell - 4) / width, (cell - 4) / (bottom - top))
    sheet = Image.new("RGBA", (cell * count, cell))
    for k, (part, box) in enumerate(parts):
        im = scaled(part, scale)
        sheet.paste(im, (k * cell + round((cell + width * scale) / 2) - im.width, round((cell - (bottom - top) * scale) / 2 + (box[1] - top) * scale)))
    save(sheet, out)


def rows(a, count):
    """Splits a sheet of `count` rows at the emptiest lines between them."""
    used = (a[..., 3] > 0).any(1); labels, n = ndimage.label(used)
    if n != count: raise ValueError(f"expected {count} rows, found {n}")
    return [a[s[0]] for s in ndimage.find_objects(labels)]


def yard_icons(scene, out):
    """What the yard gains, in the order it gains it, cut from the scene itself."""
    strip = np.asarray(Image.open(scene / "tall-day-items.png")); w = strip.shape[1] // 5
    boxes = {2: (0, 126, 60, 186), 1: (196, 26, 256, 86), 0: (76, 32, 106, 62), 3: (0, 0, 92, 92), 4: (190, 262, 238, 310)}
    sheet = Image.new("RGBA", (128 * 5, 128))
    for k, frame in enumerate((2, 1, 0, 3, 4)):
        x0, y0, x1, y1 = boxes[frame]; piece = Image.fromarray(strip[:, frame * w:frame * w + w]).crop((x0, y0, x1, y1))
        sheet.paste(piece.resize((128, 128), Image.Resampling.NEAREST), (k * 128, 0))
    save(sheet, out, 200)


def animals(path, names, count, cell, out):
    for name, line in zip(names, rows(load(path), len(names))): poses(line, count, cell, out / f"{name}.png")


def medals(path, out):
    top, bottom = rows(load(path), 2)
    row(cut(top, 4) + cut(bottom, 4), 200, out)


def icon(path, out):
    part = cut(load(path), 1)[0][0]; im = scaled(part, 248 / max(part.shape[:2])); page = Image.new("RGBA", (256, 256))
    page.paste(im, ((256 - im.width) // 2, (256 - im.height) // 2)); save(page, out)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", type=Path, default=ROOT / "assets-source")
    parser.add_argument("--out", type=Path, default=ROOT / "assets")
    options = parser.parse_args(); source, out = options.source, options.out
    for folder in ("garden", "collection", "ambience"): (out / folder).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor() as pool:
        jobs = [
            pool.submit(medals, source / "medals.png", out / "collection" / "medals.png"),
            pool.submit(props, source / "props.png", out / "collection" / "props.png"),
            pool.submit(animals, source / "birds.png", ("bird-blue", "bird-robin", "bird-finch"), 3, 192, out / "ambience"),
            pool.submit(animals, source / "butterflies.png", ("butterfly", "butterfly-amber", "butterfly-blue"), 2, 128, out / "ambience"),
            pool.submit(icon, source / "icon.png", ROOT / "icon.png" if out == ROOT / "assets" else out / "icon.png"),
            pool.submit(yard_icons, out / "scene", out / "collection" / "yard.png"),
        ]
        sheets = [(size, source / "flowers" / f"{size}-{half}.png", names) for size in ("small", "medium", "large")
                  for half, names in (("a", SPECIES[:4]), ("b", SPECIES[4:]))]
        reach = list(pool.map(largest, [sheet for _, sheet, _ in sheets]))
        for (size, sheet, names), own in zip(sheets, reach):
            # The two medium sheets were drawn at different sizes; small and large ones match.
            side = own if size == "medium" else max(r for r, (s, *_) in zip(reach, sheets) if s == size)
            jobs.append(pool.submit(flowers, sheet, names, size, (FLOWER - 8) / side, out / "garden"))
        # The same pot everywhere: the widest one that still lets every plant fit its cell.
        drawings = list(pool.map(read_pot, [source / "pots" / f"{name}.png" for name in SPECIES]))
        size = min(width * room for _, _, width, room in drawings)
        jobs += [pool.submit(write_pot, drawing, size, out / f"{name}.png") for name, drawing in zip(SPECIES, drawings)]
        for job in jobs: job.result()
    print(f"pots {size:.0f} px wide,", {name: round(d[2] * d[3]) for name, d in zip(SPECIES, drawings)})
    print(sum(f.stat().st_size for f in out.rglob("*.png")) // 1024, "KB in", out)


if __name__ == "__main__":
    main()
