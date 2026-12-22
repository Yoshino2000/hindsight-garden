"""Builds assets/scene/ from the four bare and four finished drawings in assets-source/yard/.

Bare and finished drawings lie on top of each other, so each of the five things the yard gains over
time is cut out of the finished one. The rain, dusk and blossom looks are recoloured from the same
pixels, so every plot, path and sign stays exactly where scene-data.js and scene.css expect it.
Needs numpy, scipy and Pillow. Writes {tall,wide}-{day,night}[-rain|-dusk|-blossom][-items].png.
"""
import argparse
from pathlib import Path
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent.parent
options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
options.add_argument("--source", type=Path, default=ROOT / "assets-source" / "yard")
options.add_argument("--out", type=Path, default=ROOT / "assets" / "scene")
options = options.parse_args()
SRC, OUT = options.source, options.out
ORDER = ["lantern", "shed", "pond", "tree", "cat"]  # back to front; the tree always comes after lantern and shed
CUT = {
    "tall": dict(across=256,
        shed=[(222,-1),(257,-1),(257,107),(243,106),(238,100),(232,96),(229,91),(224,88),(220,86),(212,84),(212,39),(197,36),(197,29)],
        post=(212,219,60,67,85), wall=(220,226,62,88),
        pond=[(-1,84),(14,84),(19,93),(11,104),(10,111),(17,124),(27,131),(28,138),(41,150),(49,158),(56,168),(59,180),(57,190),(54,201),(46,206),(46,210),(38,214),(27,215),(16,222),(8,230),(-1,234)],
        cat=(94,189,141,219), nap=(214,296),
        above=[(-1,-1),(257,-1),(257,133),(247,128),(246,108),(238,98),(226,90),(215,83),(200,79),(185,76),(165,79),(150,78),(134,86),(118,87),(105,80),(92,75),(70,72),(50,73),(32,81),(20,88),(13,100),(-1,112)],
        corners=[(236,185,256,232),(0,340,56,384),(200,345,256,384)],
        lantern=[(85,41),(91,41),(95,45),(99,50),(99,62),(88,62),(88,50),(85,46)], light=(93,54), patches=(0,73,256,215), rock=111, reeds=84,
        crown=[(-1,-1),(142,-1),(136,8),(121,16),(119,30),(105,38),(92,38),(82,31),(70,32),(56,36),(46,40),(36,48),(27,57),(21,70),(18,84),(-1,100)]),
    "wide": dict(across=384,
        shed=[(339,-1),(385,-1),(385,80),(375,81),(366,74),(355,71),(346,67),(340,64),(334,61),(334,29),(321,27),(321,20)],
        post=(334,339,40,49,62), wall=(340,344,40,64),
        pond=[(-1,58),(16,58),(13,72),(11,84),(14,93),(21,100),(29,106),(36,111),(40,118),(41,128),(40,137),(36,143),(36,149),(30,151),(28,157),(20,164),(15,170),(14,178),(-1,178)],
        cat=(168,104,205,126), nap=(284,191), stake=(182,24,190,57),
        above=[(-1,-1),(385,-1),(385,110),(378,100),(376,84),(366,73),(350,68),(338,61),(322,57),(310,60),(300,62),(272,54),(250,61),(218,53),(200,58),(190,60),(170,60),(152,53),(125,58),(110,60),(85,52),(60,55),(35,56),(14,66),(10,84),(-1,84)],
        corners=[(362,105,384,180),(0,215,50,256),(335,220,384,256)],
        lantern=[(185,26),(192,26),(195,30),(199,36),(199,46),(188,46),(188,34),(185,32)], light=(193,40), patches=(100,54,330,135), rock=84, reeds=58,
        crown=[(-1,-1),(120,-1),(112,8),(94,18),(86,25),(72,25),(60,22),(46,21),(36,27),(27,32),(21,42),(17,56),(14,62),(-1,84)]),
}


def native(path, across):
    a = np.asarray(Image.open(path).convert("RGB")); h, w = a.shape[:2]; down = round(h * across / w)
    ys = (np.arange(down)[:, None] + np.array([.3, .5, .7])) * h / down
    xs = (np.arange(across)[:, None] + np.array([.3, .5, .7])) * w / across
    px = a[ys.astype(int)[:, None, :, None], xs.astype(int)[None, :, None, :]]
    return np.median(px.reshape(down, across, 9, 3), axis=2).astype(np.uint8)


def like_tall(wide, tall):
    """The two night drawings were painted apart: give the wide one the tall one's wood, lawn, path and grass tufts."""
    out = wide.astype(float).copy(); split = lambda a: [a[..., i].astype(int) for i in range(3)]
    near = lambda a, colour, reach: np.abs(a.astype(int) - colour).sum(2) < reach
    def common(a, x0, y0, x1, y1): return np.median(a[y0:y1, x0:x1].reshape(-1, 3), 0)
    lawn, path = common(wide, 330, 185, 360, 215), common(wide, 150, 108, 180, 114)
    lawn_to, path_to = common(tall, 105, 285, 118, 292), common(tall, 95, 200, 110, 206)
    r, g, b = split(wide); y, x = np.mgrid[:wide.shape[0], :wide.shape[1]]
    corner = ((x < 52) & (y > 213)) | ((x > 333) & (y > 218)) | (y < 62)
    teal = (y > 40) & (b > r + 20) & (g > r + 15) & (np.abs(g - b) <= 28) & (g + b < 200) & (~corner | near(wide, lawn, 26))
    out[teal] = wide[teal] * (lawn_to / lawn)
    on_path = (y > 56) & (y < 178) & near(wide, path, 34); out[on_path] = wide[on_path] + (path_to - path)
    def recolour(mask, source):
        """Same light and shade, other paint: the n-th brightest cell takes the n-th brightest colour."""
        source = source[np.argsort(source @ [.3, .59, .11], kind="stable")]; tone = wide[mask] @ [.3, .59, .11]
        rank = np.searchsorted(np.sort(tone), tone, "right") - 1
        out[mask] = source[(rank * (len(source) - 1) / max(len(tone) - 1, 1)).astype(int)]
    tr, tg, tb = split(tall)
    wood = lambda r, g: (r > g + 8) & (r > 45)
    recolour(box((186, 188, 321, 239), wide.shape) & wood(r, g), tall[box((118, 293, 252, 353), tall.shape) & wood(tr, tg)])
    recolour((y > 62) & ~corner & (g > r + 25) & (g + b > 200), tall[box((0, 275, 256, 293), tall.shape) & (tb > tr + 60) & (tb > 110)])
    return np.clip(out, 0, 255).astype(np.uint8)


def poly(points, shape):
    im = Image.new("1", (shape[1], shape[0])); ImageDraw.Draw(im).polygon(points, fill=1, outline=1)
    return np.asarray(im).copy()


def box(b, shape):
    m = np.zeros(shape[:2], bool); m[b[1]:b[3], b[0]:b[2]] = True; return m


built = {}
for size, cut in CUT.items():
    across = cut["across"]
    for time in ("day", "night"):
        bare, full = native(SRC / f"bare-{size}-{time}.png", across), native(SRC / f"full-{size}-{time}.png", across)
        if (size, time) == ("wide", "night"): bare, full = (like_tall(a, built["tall", "night"][0]) for a in (bare, full))
        h, w = bare.shape[:2]
        # The two drawings share one lawn colour: measured on the front lawn.
        front = box((0, int(h * .73), w, h), bare.shape)
        lawn = lambda a: (a[..., 1].astype(int) > a[..., 0].astype(int) + 4) & (a[..., 1].astype(int) > a[..., 2].astype(int) + 60) if time == "day" else None
        if time == "day":
            shift = np.median(full[front & lawn(full)], 0) - np.median(bare[front & lawn(bare)], 0)
            below = box((0, int(h * .19), w, h), bare.shape) & lawn(bare)
            bare[below] = np.clip(bare[below] + shift, 0, 255)
        diff = np.abs(bare.astype(int) - full).sum(2)
        layers = {k: np.zeros((h, w, 4), np.uint8) for k in ORDER}
        def put(name, mask, source): layers[name][mask] = np.dstack([source, np.full((h, w), 255, np.uint8)])[mask]
        # Shed: its bushes hid the corner post and a bit of wall, so both are continued downwards.
        shed = poly(cut["shed"], full.shape); art = full.copy()
        x0, x1, y0, y1, y2 = cut["post"]
        for y in range(y1, y2): art[y, x0:x1 + 1] = full[y0 + (y - y0) % (y1 - y0), x0:x1 + 1]
        x0, x1, y0, y1 = cut["wall"]
        for y in range(y0, y1):
            for x in range(x1, x0 - 1, -1):
                r, g, b = art[y, x].astype(int)
                if g > r or b > r: art[y, x] = art[y, x + 1] if art[y, x + 1][0] > art[y, x + 1][1] else art[y - 1, x]
        put("shed", shed, art)
        yy, xx = np.mgrid[:h, :w]; r, g, b = (full[..., i].astype(int) for i in range(3))
        # Above the first rock only the reeds belong to the pond; the trunk behind them comes later.
        reed = (g > r * .92) & (g > b + (45 if time == "day" else 12)) & (g > (95 if time == "day" else 75))
        put("pond", poly(cut["pond"], full.shape) & ((yy > cut["rock"]) | reed), full)
        # The cat: everything inside its dark outline. It naps on the sign, where no flower can hide it.
        cx0, cy0, cx1, cy1 = cut["cat"]; around = full[cy0:cy1, cx0:cx1]
        for limit in range(330 if time == "day" else 130, 400, 10):  # until the outline closes
            dark, _ = ndimage.label(around.astype(int).sum(2) < limit, structure=np.ones((3, 3)))
            filled = max((ndimage.binary_fill_holes(dark == i) for i in range(1, dark.max() + 1)), key=lambda m: m.sum())
            if filled.sum() > .45 * filled.size: break
        asleep = np.zeros((h, w), bool); asleep[cy0:cy1, cx0:cx1] = ndimage.binary_dilation(filled, iterations=2)
        ys, xs = np.nonzero(filled); foot = ys.max() + 1; middle = (xs.min() + xs.max()) // 2
        layers["cat"][ys - foot + cut["nap"][1], xs - middle + cut["nap"][0]] = np.column_stack([around[ys, xs], np.full(len(ys), 255)])
        tree = poly(cut["above"], full.shape) & ~poly(cut["shed"], full.shape)
        corner = np.zeros((h, w), bool)
        for b in cut["corners"]: corner |= box(b, full.shape)
        put("tree", tree | (corner & (diff > 40)), full)
        px0, px1 = [c for c in cut["post"][:2]]; hide = box((px0, cut["post"][3], cut["wall"][1], cut["post"][4]), full.shape) & shed
        put("tree", hide & (full[..., 1].astype(int) >= full[..., 0]), full)
        r, g, b = (full[..., i].astype(int) for i in range(3))
        night = native(SRC / f"full-{size}-night.png", across); lamp = poly(cut["lantern"], full.shape)
        nr, ng, nb = (night[..., i].astype(int) for i in range(3))
        lamp &= ((nr + ng + nb < 190) & (ng <= nr + 6)) | ((nr > 190) & (ng > 120))
        sprite = night.copy()
        if time == "day":
            lit = (night[..., 0].astype(int) > 150) & (night[..., 2] < 130)
            sprite[lit] = np.clip(night[lit] * [.86, 1.0, 1.0] + [0, 26, 110], 0, 255); sprite[~lit] = np.clip(night[~lit] * 1.15 + 8, 0, 255)
        else:
            lx, ly = cut["light"]; far = np.hypot(xx - lx, (yy - ly) * 1.15)
            wood = (yy < cut["patches"][1]) & (bare[..., 0].astype(int) > bare[..., 1] + 10)
            glow = bare.copy()
            for radius, tint in ((26, (1.35, 1.12, .9)), (17, (1.9, 1.4, .85))):
                part = wood & (far < radius); glow[part] = np.clip(bare[part] * tint, 0, 255)
            put("lantern", wood & (far < 26), glow)
            put("lantern", box(cut["patches"], full.shape) & (r > 150) & (r > g + 35) & (r > b + 60) & ~shed & ~asleep, full)
            if "stake" in cut: put("lantern", box(cut["stake"], full.shape), full)
        put("lantern", lamp, sprite)
        if time == "day": put("tree", lamp, sprite)
        built[size, time] = bare, layers


def ramp(value, stops):
    """Colours along a list of (position, colour) stops; value 0..1."""
    at = [s[0] for s in stops]; colours = np.array([s[1] for s in stops], float)
    return np.stack([np.interp(value, at, colours[:, i]) for i in range(3)], -1)


def tint(rgb, saturation, multiply, lift=(0, 0, 0)):
    rgb = rgb.astype(float); grey = (rgb @ [.3, .59, .11])[..., None]
    return np.clip((grey + (rgb - grey) * saturation) * multiply + lift, 0, 255)


def sky_of(bare, time, connected=True):
    r, g, b = (bare[..., i].astype(int) for i in range(3)); h = bare.shape[0]
    high = np.arange(h)[:, None] < h * .125
    if time == "day":
        blue = high & (b > r + 20) & (b > 150)
        cloud = high & ~blue & (r > 215) & (g > 205) & (b > 190)
    else:
        blue = high & (b > r + 14) & (b > g + 14) & (r + g + b < 260)
        cloud = high & ~blue & (b > r + 40) & (b > 120)
    if not connected:  # specks of sky between leaves
        if time == "night": blue &= (b > g + 34) & (b > 48)
        blue &= ndimage.binary_opening(blue | cloud, np.ones((2, 2)))
        return blue, cloud
    # Only what is connected to the top edge or enclosed by it is sky; the fence has pale pixels too.
    both, _ = ndimage.label(blue | cloud, structure=np.ones((3, 3)))
    keep = np.isin(both, np.unique(both[0][both[0] > 0]))
    return blue & keep, cloud & keep


def bands(shape, colours, bottom):
    """A sky in flat rows, as pixel art draws it."""
    rows = np.clip((np.arange(shape[0]) / bottom * len(colours)).astype(int), 0, len(colours) - 1)
    return np.repeat(np.array(colours, float)[rows][:, None], shape[1], 1)


def foliage(rgb, time):
    r, g, b = (rgb[..., i].astype(int) for i in range(3))
    if time == "day": return (g > r * .86) & (g > b + 12) & (r + g + b > 105)
    return (g > r) & (g >= b - 18) & (r + g + b > 80)


PINK = {"day": [(0, (96, 40, 66)), (.25, (176, 74, 112)), (.5, (232, 133, 163)), (.75, (250, 184, 200)), (1, (255, 231, 234))],
        "night": [(0, (44, 24, 62)), (.35, (104, 56, 112)), (.7, (166, 98, 150)), (1, (214, 150, 186))]}


def looks(size, time, bare, layers):
    h, w = bare.shape[:2]; blue, cloud = sky_of(bare, time); day = time == "day"
    lit = {k: built[size, "night"][1][k] for k in ("lantern", "shed")}
    yy, xx = np.mgrid[:h, :w]; rand = np.random.default_rng(7)
    r, g, b = (bare[..., i].astype(int) for i in range(3))
    path = (r > g + 18) & (g > b + 25) & (r > 200) & (yy > h * .25) & (yy < h * .72) if day else (r > b - 6) & (r > g + 14) & (r > 80) & (yy > h * .25) & (yy < h * .72)
    lawn = (g > r + 4) & (g > b + 60) & (yy > h * .2) if day else (b > r + 25) & (g > r) & (yy > h * .7)

    def grade(sky, things):
        def art(rgb): return np.clip(things(rgb), 0, 255).astype(np.uint8)
        out = art(bare); out[blue | cloud] = sky(blue, cloud)[blue | cloud].astype(np.uint8)
        strips = {k: np.dstack([art(v[..., :3]), v[..., 3]]) for k, v in layers.items()}
        for k in ("tree", "shed"):
            gap, white = sky_of(layers[k][..., :3], time, False); seen = layers[k][..., 3] > 0
            strips[k][(gap | white) & seen, :3] = sky(gap, white)[(gap | white) & seen].astype(np.uint8)
        return out, strips

    def rain_sky(_, cloud): return np.where(cloud[..., None], (176, 188, 194), (134, 152, 162)) if day else np.where(cloud[..., None], (58, 66, 92), (28, 34, 54))
    rain = grade(rain_sky, lambda c: tint(c, .72, (.84, .92, .97)) if day else tint(c, .75, (.86, .98, 1.04)))
    puddles = {"tall": [(118, 206, 17, 6), (128, 262, 9, 4), (130, 96, 8, 3)], "wide": [(180, 118, 20, 5), (268, 116, 13, 4), (95, 114, 10, 3)]}[size]
    for cx, cy, rx, ry in puddles:
        inside = path & (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1)
        rain[0][inside] = (120, 146, 160) if day else (52, 62, 98)
        rain[0][inside & (((xx - cx + rx * .3) / (rx * .45)) ** 2 + ((yy - cy + ry * .35) / (ry * .3)) ** 2 < 1)] = (176, 198, 206) if day else (92, 106, 150)
    yield "rain", *rain

    def dusk_sky(_, cloud):
        sky = bands(bare.shape, [(110, 84, 150), (158, 96, 150), (206, 112, 132), (236, 142, 116), (248, 178, 112)] if day else
                    [(34, 24, 66), (52, 30, 78), (82, 42, 88), (116, 58, 92), (150, 78, 90)], h * .125)
        sky[cloud] = (250, 196, 160) if day else (124, 74, 116)
        return sky
    dusk = grade(dusk_sky, lambda c: tint(c, .88, (.98, .82, .8), (6, 0, 12)) if day else tint(c, 1, (1.12, .92, .96)))
    for name in lit:  # the lamp and the window are already on
        glow = (lit[name][..., 3] > 0) & (lit[name][..., 0] > 190) & (lit[name][..., 1] > 120) & (lit[name][..., 2] < 150)
        if name == "lantern": glow &= poly(CUT[size]["lantern"], bare.shape)
        dusk[1][name][glow] = lit[name][glow]
        if name == "lantern": dusk[1]["tree"][glow & (dusk[1]["tree"][..., 3] > 0)] = lit[name][glow & (dusk[1]["tree"][..., 3] > 0)]
    yield "dusk", *dusk

    ground, strips = bare.copy(), {k: v.copy() for k, v in layers.items()}
    crown = strips["tree"]; leaf = foliage(crown[..., :3], time) & (crown[..., 3] > 0) & (yy < h * .36)
    leaf &= ~((xx < w * .1) & (yy > CUT[size]["reeds"])) & ~((xx > w * .88) & (yy > h * .16))
    tone = crown[..., :3].astype(float) @ [.3, .59, .11]; low, high = np.percentile(tone[leaf], (3, 97))
    crown[leaf, :3] = ramp(np.clip((tone[leaf] - low) / (high - low), 0, 1), PINK[time]).astype(np.uint8)
    # The cherry tree is there from the start; its neighbours still come with the hours.
    gap, white = sky_of(layers["tree"][..., :3], time, False)
    own = (crown[..., 3] > 0) & poly(CUT[size]["crown"], bare.shape) & ~gap & ~white
    parts, _ = ndimage.label(own); own = parts == np.bincount(parts.ravel())[1:].argmax() + 1
    ground[own] = crown[own][:, :3]
    fallen = (lawn | path) & (rand.random((h, w)) < .009)
    for dx in (0, 1): ground[np.roll(fallen, dx, 1) & (lawn | path)] = PINK[time][3 if day else 2][1]
    yield "blossom", ground, strips


OUT.mkdir(parents=True, exist_ok=True)
for (size, time), (bare, layers) in built.items():
    for look, ground, strips in [("", bare, layers), *looks(size, time, bare, layers)]:
        name = f"{size}-{time}" + (f"-{look}" if look else "")
        Image.fromarray(ground).save(OUT / f"{name}.png", optimize=True)
        Image.fromarray(np.hstack([strips[k] for k in ORDER])).save(OUT / f"{name}-items.png", optimize=True)
print(len(built) * 8, "pictures,", sum(f.stat().st_size for f in OUT.glob("*.png")) // 1024, "KB")
