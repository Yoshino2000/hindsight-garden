# Development

Start with Backglance's plugin docs: [getting started](https://github.com/Tomotsugu-dev/backglance-plugins/blob/main/docs/en/getting-started.md), [API](https://github.com/Tomotsugu-dev/backglance-plugins/blob/main/docs/en/api.md) and [permissions](https://github.com/Tomotsugu-dev/backglance-plugins/blob/main/docs/en/permissions.md).

Plain JavaScript, no framework and no bundler. The page and the worker load the same small files with script tags and `importScripts`. Two-space indentation, double quotes, semicolons.

This file describes the current version. How it got here is in the `features-*.md` notes and the git history.

## Files

| File | What it does |
| --- | --- |
| `background.js` | Worker. Takes focus events and timer ticks one at a time, saves, then sends notifications |
| `core.js` | The rules, without side effects: matching, growing, losing progress, blooming, plans, badges |
| `store.js` | SQLite. One row for the changing state, one row per finished flower |
| `garden-layout.js` | Groups flowers into weeks and gardens of 25 |
| `island.js` | What the island shows |
| `i18n.js` | English and Japanese for every Chinese sentence |
| `ui/main.js` | The page |
| `ui/scene-data.js` | Where flowers stand, how big they are, what the yard gains and when |
| `ui/collection.js` | Badge groups, yard scenery, plan labels, suggested names |
| `ui/focus-status.js` | Why the flower is growing or not |
| `ui/plant-guide.js` | Notes about each flower, with sources |
| `ui/variants.js` | Names of the rare colors |
| `ui/ambience.js`, `ui/breeze.js` | Birds, butterflies, rain, fireflies, petals and wind |
| `ui/scheme.js` | Sets light or dark before the first paint |
| `ui/style.css` | Colors, type, buttons and form controls |
| `ui/scene.css` | The yard and everything standing in it |
| `ui/panels.css` | Planting, the current flower, album, badges and settings |
| `assets-source/` | Original drawings and prompts. Not packaged. See [artwork](artwork.md) |
| `scripts/` | Art builders, the local test host and the packager |

## The yard

The whole window is one picture. It is 480 units wide in a tall window and 720 in a wide one, and it is anchored to the bottom so the pot and the sign are always visible. `scene.css` picks the picture from the scenery, light or dark, and the shape of the window.

Flowers fill the plots in planting order. `garden-layout.js` gives each flower a plot number, and `scene-data.js` holds the position of each plot in both pictures, in percent. Renaming a flower or adding one never moves the others.

A page opens over the whole window. From 1000 px wide, and no closer to a square than 5:4, it takes a column on the right instead, and the picture moves left until the sign is clear of it. The same condition is in `panels.css` and in `narrow` in `main.js`.

The size comes from the time to bloom: under 45 minutes, under 2 hours, and longer.

The yard's extras depend on the total growing time of the flowers in the garden. An earlier week adds up only the weeks until then. Nothing about this is stored.

## Timing

- Only time the running worker has seen counts. There is no catching up after sleep or while Backglance was closed.
- A gap of more than ten seconds, or a clock that runs backwards, drops the current observation and any pending loss.
- `background.js` notes when each focus event arrived, and `core.js` settles up to that moment, even if the write before it was slow.
- The worker ticks every 2 seconds. A tick that changes nothing but the clock is kept in memory for up to 6 seconds.
- Leaving starts the seconds of grace once. Switching between other apps doesn't restart it. One loss per absence. Pausing or leaving the computer cancels it.

## Data

Schema 2, achievement revision 4 (badges are called achievements in the code), 64 MB. Things that must not change without a migration:

- keys in the saved state, achievement ids and flower ids
- `variantRoll`: drawn once when a flower is planted and never drawn again. Below 0.05 the flower is rare
- badges already earned. Removing flowers doesn't take them back

Triggers in the database refuse writes from old versions that would drop newer fields. Every write checks the version it read, and a conflict is read and tried again.

`createStore(..., { readonlyArchive: true })` hands the page the same frozen list until a flower changes. `renderGarden` returns early for the same view, so polling doesn't rebuild the page.

## Text

Chinese is the key and the source. `t()` looks up the page's own sentences. `message()` translates sentences that come from `core.js`, `store.js` and `background.js`, including ones with names in them. A test fails if a sentence has no translation.

Names, notes and category names written by people are never translated. Everything goes in through `textContent`.

## Limits of the host

The page runs in a sandboxed frame with a strict policy: no inline scripts, no `onclick`, no form navigation, nothing from outside the package. `../_page.js` is put there by Backglance and must not be in the zip.

## Run it

```
npm test
python3 scripts/preview.py --port 8766
python3 scripts/package.py
```

Tests need Node 22.13 and Python 3.11 or later. On Windows use `py -3`.

The preview needs the Backglance source in a folder called `Hindsight` next to this one. It takes the real page and worker bridges from there and uses the same sandbox and policy. Focus events and notifications are simulated, and the database is temporary.

The packager lists what goes in the zip. It stops if a file in `ui/` or `assets/` is missing from the list.
