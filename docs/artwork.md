# Artwork

All pictures were made with the image tool in Codex (GPT-6.3 Astra) in December 2026 and then cut, aligned and recolored by scripts. They replace every picture from version 0.23.0 and earlier.

They are pixel art on one grid. The yard is the reference: every other picture was drawn with it attached, so that the palette, the outline and the light from the upper left match.

| Folder | What it holds |
| --- | --- |
| `assets-source/yard/` | The yard, empty and finished, for tall and wide windows, by day and by night |
| `assets-source/pots/` | Eight plants in the same pot, five stages each |
| `assets-source/flowers/` | Garden flowers in three sizes |
| `assets-source/*.png` | Goal pictures, weather props, birds, butterflies and the icon |
| `assets-source/prompts/` | The prompt for each drawing |
| `assets/` | What ships. Never edit these by hand |

## Rebuilding

```
python3 scripts/build-yard.py
python3 scripts/build-art.py
```

Both need numpy, scipy and Pillow.

`build-yard.py` cuts the pond, shed, lamp, tree and cat out of the finished yard and lays them over the empty one. Rain, evening and cherry blossom are recolored from the same drawing, so a flower bed is in the same place in all of them.

`build-art.py` cuts the rows apart, scales them together and puts every plant on the same baseline. A rare color is the same flower with only its petals recolored; the leaves stay as they are.

If a yard drawing changes, check the flower positions in `ui/scene-data.js` and the pot and sign positions at the top of `ui/scene.css`.

## License

The code is under the MIT license. The pictures come with the project for use and redistribution as far as the law allows. They are AI-generated, so no exclusive copyright is claimed.
