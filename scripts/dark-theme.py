"""Generate ui/dark.css from the light stylesheets.

Every colour in the interface is flipped in lightness (hue kept, saturation eased a little), so a
pair that read well in light mode still reads well in dark mode. The garden scene, flowers and
other painted art keep their own colours: their rules are restated unchanged, so a dark interface
rule cannot outrank them. Re-run after changing any stylesheet:

    python -X utf8 scripts/dark-theme.py

With --check it only reports whether ui/dark.css is current; scripts/package.py runs that check.
"""
import colorsys
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI = ROOT / "ui"
OUT = UI / "dark.css"
PREFIX = ':root[data-scheme="dark"]'

# Selectors for painted art: the garden and its props, flowers, visitors and theme previews.
ART = re.compile(
    r"garden-scene(?![\w-])|garden-landscape|garden-plants|garden-grid|garden-plot|garden-flower|garden-miniature"
    r"|ambience|visitor|bird|butterfly|flight-shadow|swing|plant-sprite|species-preview-art|pond"
    r"|theme-effects|theme-art|achievement-art|bloom-art|flower-detail-art"
    r"|scene-part|grass|\bstop\b"
)
COLOR = re.compile(
    r"#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b"
    r"|rgba?\([^)]*\)|hsla?\([^)]*\)|\b(?:white|black)\b"
)
SHADOWS = {"box-shadow", "text-shadow"}
COLOR_PROP = re.compile(r"(background|color|border|outline|fill|stroke|box-shadow|text-shadow)")


def parse_color(text):
    text = text.strip()
    lower = text.lower()
    if lower == "white":
        return (1.0, 1.0, 1.0, 1.0)
    if lower == "black":
        return (0.0, 0.0, 0.0, 1.0)
    if lower.startswith("#"):
        h = lower[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        alpha = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (alpha,)
    if lower.startswith("rgb"):
        parts = [p for p in re.split(r"[\s,/]+", lower[lower.index("(") + 1:-1]) if p]
        rgb = [float(p[:-1]) / 100 if p.endswith("%") else float(p) / 255 for p in parts[:3]]
        alpha = parts[3] if len(parts) > 3 else "1"
        alpha = float(alpha[:-1]) / 100 if alpha.endswith("%") else float(alpha)
        return tuple(rgb) + (alpha,)
    return None  # hsl() is not used; leave it as written


def flip(r, g, b, text=False):
    h, l, _ = colorsys.rgb_to_hls(r, g, b)
    # Keep the chroma rather than the HLS saturation: a near-white cream has a tiny chroma but a
    # saturation near 1, and would otherwise turn into a loud mustard.
    chroma = max(r, g, b) - min(r, g, b)
    # Light panels become deep ones (not black), dark text becomes light text.
    # Dark text sits on the deepest panels once flipped, so it never ends up darker than this.
    # Light text was on a dark fill (a primary button), and flips to dark along with that fill.
    l = max(0.1 + 0.84 * (1 - l), 0.68) if text and l < 0.6 else 0.1 + 0.84 * (1 - l)
    chroma *= 0.8 if l < 0.4 else 0.95
    room = 1 - abs(2 * l - 1)
    return colorsys.hls_to_rgb(h, l, min(1, chroma / room) if room else 0)


def format_color(r, g, b, a):
    hexed = "#" + "".join(f"{round(max(0, min(1, v)) * 255):02x}" for v in (r, g, b))
    return hexed if a >= 0.999 else hexed + f"{round(a * 255):02x}"


def flip_colors(value, text=False):
    def swap(match):
        parsed = parse_color(match.group(0))
        if parsed is None:
            return match.group(0)
        r, g, b, a = parsed
        return format_color(*flip(r, g, b, text), a)
    return COLOR.sub(swap, value)


def is_text(prop):
    return prop in ("color", "caret-color", "-webkit-text-fill-color") or (
        prop.startswith("--") and ("text" in prop or "muted" in prop))


def split_top(value, sep=","):
    parts, depth, start = [], 0, 0
    for i, c in enumerate(value):
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
        elif c == sep and depth == 0:
            parts.append(value[start:i])
            start = i + 1
    parts.append(value[start:])
    return parts


def flip_shadow(value):
    # Soft shadows stay dark. A shadow with no blur is a drawn ring or edge, so it flips.
    out = []
    for shadow in split_top(value):
        lengths = re.findall(r"(?<![\w#.-])-?\d*\.?\d+(?:px|em|rem)?(?![\w%])", COLOR.sub(" ", shadow))
        blur = lengths[2] if len(lengths) > 2 else "0"
        out.append(flip_colors(shadow) if float(re.sub(r"[a-z]+$", "", blur) or 0) == 0 else shadow)
    return ",".join(out)


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def blocks(css):
    """Yield (prelude, body, nested) for each top-level block."""
    i, n = 0, len(css)
    while i < n:
        start = css.find("{", i)
        if start < 0:
            return
        depth, j = 1, start + 1
        while j < n and depth:
            if css[j] == "{":
                depth += 1
            elif css[j] == "}":
                depth -= 1
            j += 1
        prelude = css[i:start].strip()
        # Drop statements such as @import that end before this block.
        prelude = prelude.rsplit(";", 1)[-1].strip()
        body = css[start + 1:j - 1]
        yield prelude, body, "{" in body
        i = j


def declarations(body):
    for part in split_top(body, ";"):
        if ":" not in part:
            continue
        prop, value = part.split(":", 1)
        prop, value = prop.strip(), value.strip()
        if prop and value:
            yield prop, value


def prefixed(selector):
    selector = selector.strip()
    if selector.startswith(":root"):
        return PREFIX + selector[len(":root"):]
    if re.match(r"html\b", selector):
        return "html" + '[data-scheme="dark"]' + selector[4:]
    return f"{PREFIX} {selector}"


def rules(css, out, indent=""):
    for prelude, body, nested in blocks(css):
        if prelude.startswith("@keyframes") or prelude.startswith("@font-face"):
            continue
        if prelude.startswith("@"):
            inner = []
            rules(body, inner, indent + "  ")
            if inner:
                out.append(f"{indent}{prelude} {{")
                out.extend(inner)
                out.append(f"{indent}}}")
            continue
        # A colour taken from a variable is restated too: otherwise a dark rule for a plainer
        # selector would outrank it, e.g. a selected button's var(--leaf) fill.
        coloured = [(prop, value) for prop, value in declarations(body)
                    if (COLOR.search(value) or "var(--" in value and COLOR_PROP.match(prop))
                    and not (prop == "filter" or prop.startswith("mask"))
                    and not ("url(" in value and not prop.startswith("background"))]
        if not coloured:
            continue
        # A selector list can mix art and interface; each half gets its own rule.
        selectors = split_top(prelude)
        ui = [s for s in selectors if not ART.search(s)]
        art = [s for s in selectors if ART.search(s)]
        for group, flipped in ((ui, True), (art, False)):
            if not group:
                continue
            # A garden theme's palette variables paint the scene, so they keep their colours too.
            palette = all("data-theme=" in s for s in group)
            changed = [(prop, (flip_shadow(value) if prop in SHADOWS else flip_colors(value, is_text(prop)))
                        if flipped and not (palette and prop.startswith("--")) else value)
                       for prop, value in coloured]
            selector = ", ".join(prefixed(s) for s in group)
            body = "; ".join(f"{p}: {v}" for p, v in changed)
            out.append(f"{indent}{selector} {{ {body}; }}")


# Hand-tuned pieces where flipping is not enough: the glow behind the pot would turn into a dark
# hole, so it becomes a faint warm light instead. The garden themes tint the count badge with a
# palette colour; keep a hint of it, dimmed.
EXTRA = f"""{PREFIX} .scene-halo {{ background: radial-gradient(ellipse, #3a4030 15%, #2b2f25 55%, transparent 72%); }}
{PREFIX} #view-garden:not([data-theme="meadow"]) .garden-heading .badge {{ background: color-mix(in srgb, var(--pond-rim) 22%, #1e1d1a); }}"""


def generate():
    html = (UI / "index.html").read_text("utf-8")
    sheets = re.findall(r'<link rel="stylesheet" href="([^"]+)"', html)
    out = [
        "/* Generated by scripts/dark-theme.py from the light stylesheets; do not edit by hand. */",
        f"{PREFIX} {{ color-scheme: dark; }}",
    ]
    for name in sheets:
        if name == OUT.name:
            continue
        out.append(f"/* {name} */")
        rules(strip_comments((UI / name).read_text("utf-8")), out)
    out.append("/* Hand-tuned */")
    out.append(EXTRA)
    return ("\n".join(out) + "\n").encode("utf-8")


def main():
    css = generate()
    if "--check" in sys.argv[1:]:
        if not OUT.exists() or OUT.read_bytes() != css:
            sys.exit(f"{OUT.relative_to(ROOT)} is out of date; run scripts/dark-theme.py")
        return
    OUT.write_bytes(css)
    print(f"{OUT.relative_to(ROOT)}: {css.count(b'\n')} lines")


if __name__ == "__main__":
    main()
