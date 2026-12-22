"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createLayout, createView, createViewSelector } = require("../garden-layout.js");
const Scene = require("../ui/scene-data.js");
const { spawnSync } = require("node:child_process");

function flowers(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `plant-${String(index).padStart(3, "0")}`,
    name: "小花" + index,
    createdAt: index * 1000,
    species: "daisy",
  }));
}

function positions(layout) {
  return layout.plots.map(({ plant, slot }) => ({ id: plant.id, at: Scene.TALL[slot] }));
}

test("empty and non-array gardens are safe and retain one empty page", () => {
  for (const value of [[], null, undefined, {}, "flowers", 25]) {
    assert.deepEqual(createLayout(value, 100), {
      page: 0,
      pageCount: 1,
      plots: [],
      total: 0,
    });
  }
});

test("a full page fills 25 separate places inside both pictures", () => {
  const layout = createLayout(flowers(25));
  assert.equal(layout.total, 25);
  assert.equal(layout.pageCount, 1);
  assert.deepEqual(layout.plots.map(({ slot }) => slot), Array.from({ length: 25 }, (_, index) => index));
  // Percent of the picture. The beds lie between the fence and the lawn with the pot.
  for (const [places, [left, right, top, bottom], gap] of [
    [Scene.TALL, [8, 92, 24, 72], 6], [Scene.WIDE, [8, 92, 30, 68], 4],
  ]) {
    assert.equal(places.length, 25);
    for (const [x, y] of places) assert.ok(x > left && x < right && y > top && y < bottom, `${x}, ${y}`);
    for (const [index, [x, y]] of places.entries())
      for (const [otherX, otherY] of places.slice(index + 1))
        assert.ok(Math.hypot(x - otherX, y - otherY) >= gap, `${x},${y} is too close to ${otherX},${otherY}`);
  }
});

test("a small garden shows only its own flowers, in planting order", () => {
  const small = createLayout(flowers(8));
  assert.deepEqual(small.plots.map(({ plant, slot }) => [plant.id, slot]),
    flowers(8).map((plant, index) => [plant.id, index]));
  assert.deepEqual(positions(small).slice(0, 1), positions(createLayout(flowers(1))));
});

test("a longer goal makes a bigger flower and goals missing from old records stay in the middle", () => {
  const minutes = (value) => Scene.size(value * 60000);
  assert.deepEqual([1, 44, 45, 119, 120, 1440].map(minutes), ["small", "small", "medium", "medium", "large", "large"]);
  for (const missing of [undefined, null, NaN, 0, -1]) assert.equal(Scene.size(missing), "medium");
});

test("the yard gains one thing at a time as the hours add up", () => {
  const hours = (value) => Scene.items(value * 3600000);
  assert.deepEqual(hours(0), []);
  assert.deepEqual(hours(4.99), []);
  assert.deepEqual(hours(5), ["pond"]);
  assert.deepEqual(hours(20), ["pond", "shed"]);
  assert.deepEqual(hours(50), ["pond", "shed", "lantern"]);
  assert.deepEqual(hours(100), ["pond", "shed", "lantern", "tree"]);
  assert.deepEqual(hours(5000), ["pond", "shed", "lantern", "tree", "cat"]);
  assert.deepEqual(Scene.next(0), { id: "pond", leftMs: 5 * 3600000 });
  assert.deepEqual(Scene.next(199 * 3600000), { id: "cat", leftMs: 3600000 });
  assert.equal(Scene.next(200 * 3600000), null);
});

test("polling, input order, display-name changes, and later additions preserve existing positions", () => {
  const original = flowers(20);
  const before = positions(createLayout(original));
  const renamed = original.map((plant) => ({
    ...plant,
    name: "完全不同的名字",
  }));
  assert.deepEqual(positions(createLayout([...renamed].reverse())), before);
  const extended = positions(
    createLayout([...renamed, ...flowers(21).slice(20)]),
  );
  assert.equal(extended.length, 21);
  assert.deepEqual(extended.slice(0, 20), before);
  assert.deepEqual(
    original,
    flowers(20),
    "Layout must not reorder or mutate the original garden",
  );
});

test("same-time flowers use a stable ID order rather than name or current array order", () => {
  const plants = [
    { id: "z", name: "A", createdAt: 100 },
    { id: "b", name: "Z", createdAt: 100 },
    { id: "a", name: "X", createdAt: 100 },
    { id: "oldest", name: "Y", createdAt: 0 },
  ];
  assert.deepEqual(
    createLayout(plants).plots.map(({ plant }) => plant.id),
    ["oldest", "a", "b", "z"],
  );
});

test("pagination never exceeds 25 flowers and clamps requested pages", () => {
  const plants = flowers(53);
  const first = createLayout(plants, -10);
  const middle = createLayout(plants, 1.9);
  const last = createLayout(plants, 99);
  assert.equal(first.page, 0);
  assert.equal(first.plots.length, 25);
  assert.equal(middle.page, 1);
  assert.equal(middle.plots[0].plant.id, "plant-025");
  assert.equal(last.page, 2);
  assert.equal(last.pageCount, 3);
  assert.equal(last.plots.length, 3);
  assert.equal(last.plots[0].plant.id, "plant-050");
  assert.equal(createLayout(plants, "2").page, 2);
  assert.equal(
    new Set(
      [first, middle, last].flatMap((layout) =>
        layout.plots.map(({ plant }) => plant.id),
      ),
    ).size,
    53,
  );
});

test("malformed records and duplicate IDs cannot create broken or duplicate plots", () => {
  const good = flowers(3);
  const mixed = [
    null,
    false,
    1,
    "plant",
    {},
    { id: "", createdAt: 0 },
    { id: "bad-time", createdAt: NaN },
    { id: "negative", createdAt: -1 },
    { id: "string-time", createdAt: "1" },
    { id: "x".repeat(129), createdAt: 0 },
    ...good,
    { ...good[0], name: "重复", createdAt: 5000 },
  ];
  const layout = createLayout(mixed);
  assert.equal(layout.total, 3);
  assert.deepEqual(
    layout.plots.map(({ plant }) => plant.id),
    good.map((plant) => plant.id),
  );
  assert.equal(layout.plots[0].plant.name, good[0].name);
  for (const page of [NaN, Infinity, -Infinity, {}, null, Symbol("page")]) {
    assert.equal(createLayout(good, page).page, 0);
  }
});

test("collections retain every valid flower beyond the old 200-plant limit", () => {
  const layout = createLayout(flowers(250).reverse(), 100);
  assert.equal(layout.total, 250);
  assert.equal(layout.pageCount, 10);
  assert.equal(layout.page, 9);
  assert.equal(layout.plots.length, 25);
  assert.equal(layout.plots[0].plant.id, "plant-225");
  assert.equal(layout.plots[24].plant.id, "plant-249");
});

function localAt(year, month, day, hours = 12, minutes = 0, seconds = 0, milliseconds = 0) {
  return new Date(year, month - 1, day, hours, minutes, seconds, milliseconds).getTime();
}

function bloomed(id, createdAt, bloomAt) {
  return { id, name: "花" + id, species: "daisy", createdAt, bloomAt };
}

test("an empty view always has one empty garden and the current local calendar week", () => {
  const now = localAt(2026, 10, 25);
  for (const mode of ["all", "week"]) {
    const view = createView([], { mode, now, page: 100 });
    assert.equal(view.mode, mode);
    assert.equal(view.week, "2026-10-19");
    assert.equal(view.total, 0);
    assert.equal(view.gardens.length, 1);
    assert.equal(view.gardens[0].count, 0);
    assert.equal(view.layout.page, 0);
    assert.equal(view.layout.total, 0);
    assert.deepEqual(view.weeks, [{
      key: "2026-10-19", start: localAt(2026, 10, 19, 0), end: localAt(2026, 10, 26, 0),
      count: 0, current: true, targetMs: 0, speciesCount: 0,
    }]);
  }
});

test("weekly gardens group by bloom date while both modes keep the stable planting order", () => {
  const plants = [
    bloomed("late-planted", localAt(2026, 10, 18), localAt(2026, 10, 20)),
    bloomed("old-plant", localAt(2026, 9, 1), localAt(2026, 10, 21)),
    bloomed("earlier-bloom", localAt(2026, 10, 2), localAt(2026, 10, 10)),
  ];
  const options = { now: localAt(2026, 10, 25), week: "2026-10-19" };
  const all = createView(plants, { ...options, mode: "all" });
  const week = createView(plants, { ...options, mode: "week" });
  assert.deepEqual(all.layout.plots.map(({ plant }) => plant.id), ["old-plant", "earlier-bloom", "late-planted"]);
  assert.deepEqual(week.layout.plots.map(({ plant }) => plant.id), ["old-plant", "late-planted"]);
  assert.equal(week.layout.total, 2);
  assert.equal(week.total, 3);
  assert.deepEqual(week.weeks.map(({ key, count, current }) => ({ key, count, current })), [
    { key: "2026-10-19", count: 2, current: true },
    { key: "2026-10-05", count: 1, current: false },
  ]);
});

test("weekly review assigns completed goals and species to the bloom week without inventing daily activity", () => {
  const plants = [
    { ...bloomed("cross-week", localAt(2026, 9, 1), localAt(2026, 10, 20)), species: "rose", targetMs: 3600000,
      progressMs: 3600000, taskNote: "读完一章", rules: [{ type: "app", value: "editor" }] },
    { ...bloomed("same-week", localAt(2026, 10, 21), localAt(2026, 10, 21)), species: "daisy", targetMs: 1800000 },
    { ...bloomed("earlier", localAt(2026, 10, 2), localAt(2026, 10, 10)), species: "rose", targetMs: 60000 },
  ];
  const before = structuredClone(plants);
  const view = createView(plants, { mode: "week", week: "2026-10-19", now: localAt(2026, 10, 25) });
  assert.deepEqual(view.review, {
    count: 2, speciesCount: 2, targetMs: 5400000,
    species: [{ id: "daisy", count: 1, targetMs: 1800000 }, { id: "rose", count: 1, targetMs: 3600000 }],
  });
  assert.deepEqual(view.weeks.map(({ key, targetMs, speciesCount }) => ({ key, targetMs, speciesCount })), [
    { key: "2026-10-19", targetMs: 5400000, speciesCount: 2 },
    { key: "2026-10-05", targetMs: 60000, speciesCount: 1 },
  ]);
  assert.equal(Object.hasOwn(view.review, "daily"), false);
  assert.equal(Object.hasOwn(view.review, "rules"), false);
  assert.equal(Object.hasOwn(view.review, "taskNote"), false);
  assert.deepEqual(plants, before);
  const all = createView(plants, { mode: "all", now: localAt(2026, 10, 25) });
  assert.equal(all.review.count, 3);
  assert.equal(all.review.speciesCount, 2);
  assert.equal(all.review.targetMs, 5460000);
  assert.deepEqual(createView(plants, { mode: "week", week: "2026-10-12", now: localAt(2026, 10, 25) }).review,
    { count: 0, speciesCount: 0, targetMs: 0, species: [] });
});

test("review keeps flower counts but never guesses missing or malformed goal durations from legacy metadata", () => {
  const now = localAt(2026, 10, 25);
  const invalid = [undefined, null, "60000", NaN, Infinity, -60000, 0, 60001, 30000, 86460000, Number.MAX_SAFE_INTEGER];
  const plants = invalid.map((targetMs, index) => ({
    ...bloomed(`legacy-${index}`, index, now), targetMs, progressMs: 60000, note: "完成30分钟",
  }));
  plants.push({ ...bloomed("good", 100, now), species: "rose", targetMs: 86400000 });
  plants.push({ ...bloomed("missing-species", 101, now), species: undefined, targetMs: 60000 });
  const view = createView(plants, { mode: "week", now });
  assert.equal(view.review.count, invalid.length + 2);
  assert.equal(view.review.targetMs, 86460000);
  assert.equal(view.review.speciesCount, 2);
  assert.deepEqual(view.review.species, [
    { id: "daisy", count: invalid.length, targetMs: 0 },
    { id: "rose", count: 1, targetMs: 86400000 },
  ]);
  assert.equal(view.weeks[0].targetMs, 86460000);
});

test("review respects the local Monday boundary and deduplication independently of the selected garden page", () => {
  const now = localAt(2026, 10, 26, 0);
  const plants = [
    { ...bloomed("sunday", 0, localAt(2026, 10, 25, 23, 59, 59, 999)), species: "rose", targetMs: 60000 },
    { ...bloomed("monday", 1, now), species: "daisy", targetMs: 120000 },
    { ...bloomed("monday", 2, now), species: "lily", targetMs: 180000 },
  ];
  const view = createView(plants, { mode: "week", now, page: 999 });
  assert.deepEqual(view.review, { count: 1, speciesCount: 1, targetMs: 120000,
    species: [{ id: "daisy", count: 1, targetMs: 120000 }] });
  assert.equal(view.weeks.find(({ key }) => key === "2026-10-19").targetMs, 60000);
  assert.equal(view.weeks.find(({ key }) => key === "2026-10-26").targetMs, 120000);
  const large = flowers(5001).map((plant, index) => ({ ...plant, bloomAt: now,
    species: index % 2 ? "rose" : "daisy", targetMs: 60000 }));
  const last = createView(large, { mode: "week", now, page: 200 });
  assert.equal(last.layout.plots.length, 1);
  assert.equal(last.review.count, 5001);
  assert.equal(last.review.targetMs, 5001 * 60000);
  assert.equal(last.review.speciesCount, 2);
  assert.deepEqual(last.review.species, [
    { id: "daisy", count: 2501, targetMs: 2501 * 60000 },
    { id: "rose", count: 2500, targetMs: 2500 * 60000 },
  ]);
});

test("Sunday's last millisecond and Monday midnight belong to different local weeks", () => {
  const plants = [
    bloomed("sunday", 0, localAt(2026, 10, 25, 23, 59, 59, 999)),
    bloomed("monday", 1, localAt(2026, 10, 26, 0)),
  ];
  const view = createView(plants, { mode: "week", now: localAt(2026, 10, 26, 0) });
  assert.equal(view.week, "2026-10-26");
  assert.deepEqual(view.layout.plots.map(({ plant }) => plant.id), ["monday"]);
  assert.equal(view.weeks.find(({ key }) => key === "2026-10-19").end, localAt(2026, 10, 26, 0));
});

test("weeks cross year boundaries using Monday dates instead of a year-number approximation", () => {
  const plants = [
    bloomed("new-year", 0, localAt(2027, 1, 1)),
    bloomed("sunday", 1, localAt(2027, 1, 3, 23, 59, 59, 999)),
    bloomed("new-week", 2, localAt(2027, 1, 4, 0)),
  ];
  const sunday = createView(plants, { mode: "week", now: localAt(2027, 1, 3) });
  assert.equal(sunday.week, "2026-12-28");
  assert.equal(sunday.layout.total, 2);
  assert.equal(sunday.weeks.find(({ key }) => key === "2026-12-28").end, localAt(2027, 1, 4, 0));
  const monday = createView(plants, { mode: "week", now: localAt(2027, 1, 4) });
  assert.equal(monday.week, "2027-01-04");
  assert.equal(monday.layout.total, 1);
});

test("only strict real Monday date keys are accepted and invalid selections fall back to this week", () => {
  const now = localAt(2026, 10, 25);
  for (const week of ["2026-10-20", "2026-02-30", "2025-02-29", "2026-13-01", "2026-00-01",
    "2026-10-00", "2026-2-02", "2026-10-19Z", " 2026-10-19", "2026-10-19 ", "", null, 20261019]) {
    assert.equal(createView([], { now, week }).week, "2026-10-19", String(week));
  }
  assert.equal(createView([], { now, week: "2024-02-26" }).week, "2024-02-26");
});

test("a valid selected empty week survives deletion, including while viewing all flowers", () => {
  for (const mode of ["all", "week"]) {
    const view = createView([], { mode, now: localAt(2026, 10, 25), week: "2026-10-05" });
    assert.equal(view.week, "2026-10-05");
    assert.equal(view.gardens.length, 1);
    assert.equal(view.layout.total, 0);
    assert.deepEqual(view.weeks.map(({ key, count, current }) => ({ key, count, current })), [
      { key: "2026-10-19", count: 0, current: true },
      { key: "2026-10-05", count: 0, current: false },
    ]);
  }
});

test("missing and invalid bloom timestamps fall back to the planting date", () => {
  const createdAt = localAt(2026, 10, 20);
  const plants = [undefined, null, "flower", ...[undefined, null, NaN, Infinity, -1, "2026-10-12", 9e15]
    .map((bloomAt, index) => bloomed("fallback-" + index, createdAt + index, bloomAt))];
  const view = createView(plants, { mode: "week", now: localAt(2026, 10, 25) });
  assert.equal(view.total, 7);
  assert.equal(view.layout.total, 7);
  assert.equal(view.weeks[0].count, 7);
  assert.equal(createView([{ id: "bad-all-dates", createdAt: 9e15 }], { now: createdAt }).total, 0);
});

test("weekly pagination exposes every garden and clamps the current page independently of global totals", () => {
  const current = localAt(2026, 10, 21);
  const earlier = localAt(2026, 10, 7);
  const plants = flowers(60).map((plant, index) => ({ ...plant, bloomAt: index < 53 ? current : earlier }));
  const view = createView(plants, { mode: "week", now: current, page: 99 });
  assert.equal(view.total, 60);
  assert.equal(view.layout.total, 53);
  assert.equal(view.layout.page, 2);
  assert.equal(view.gardens.length, 3);
  assert.deepEqual(view.gardens.map(({ count }) => count), [25, 25, 3]);
  assert.deepEqual(view.gardens.map(({ page }) => page), [0, 1, 2]);
  assert.equal(new Set(view.gardens.flatMap(({ plots }) => plots.map(({ plant }) => plant.id))).size, 53);
  const all = createView(plants, { now: current, week: "2026-10-05", page: -100 });
  assert.equal(all.mode, "all");
  assert.equal(all.week, "2026-10-05");
  assert.equal(all.layout.page, 0);
  assert.equal(all.layout.total, 60);
  assert.deepEqual(all.gardens.map(({ count }) => count), [25, 25, 10]);
});

test("view deduplicates globally without truncating flowers or mutating the source", () => {
  const now = localAt(2026, 10, 21);
  const plants = flowers(205).map((plant) => ({ ...plant, bloomAt: now }));
  plants.unshift({ ...plants[0], name: "duplicate", createdAt: 1000000, bloomAt: localAt(2026, 10, 7) });
  plants.push({ id: "bad", createdAt: -1, bloomAt: now });
  const snapshot = structuredClone(plants);
  const view = createView(plants, { mode: "week", now, page: 99 });
  assert.equal(view.total, 205);
  assert.equal(view.layout.total, 205);
  assert.equal(view.gardens.length, 9);
  assert.equal(view.weeks.length, 1);
  assert.equal(view.weeks[0].count, 205);
  assert.equal(view.gardens[0].plots[0].plant.name, "小花0");
  assert.deepEqual(plants, snapshot);
});

test("large collections only build twelve album previews at a time without hiding any garden", () => {
  const now = localAt(2026, 10, 21);
  const plants = flowers(5001).map((plant) => ({ ...plant, bloomAt: now }));
  const first = createView(plants, { now });
  assert.equal(first.total, 5001);
  assert.equal(first.layout.pageCount, 201);
  assert.equal(first.gardens.length, 12);
  assert.equal(first.albumPageCount, 17);
  assert.equal(first.albumStart, 0);
  const next = createView(plants, { now, page: 12 });
  assert.equal(next.albumStart, 12);
  assert.equal(next.gardens[0].page, 12);
  assert.equal(next.gardens[0].plots[0].plant.id, "plant-300");
  const last = createView(plants, { now, page: 99999 });
  assert.equal(last.layout.page, 200);
  assert.equal(last.layout.plots.length, 1);
  assert.equal(last.layout.plots[0].plant.id, "plant-5000");
  assert.equal(last.albumPage, 16);
  assert.equal(last.albumStart, 192);
  assert.equal(last.gardens.length, 9);
  const seen = new Set();
  for (let page = 0; page < 201; page += 12) {
    for (const garden of createView(plants, { now, page }).gardens) {
      for (const { plant } of garden.plots) seen.add(plant.id);
    }
  }
  assert.equal(seen.size, 5001);
});

test("distant historical blooms add only their own week rather than traversing empty decades", () => {
  const now = localAt(2026, 10, 21);
  const view = createView([bloomed("ancient", 0, localAt(1970, 1, 1))], { now });
  assert.equal(view.weeks.length, 2);
  assert.deepEqual(view.weeks.map(({ key }) => key), ["2026-10-19", "1969-12-29"]);
});

test("invalid options remain safe and the default clock uses the local current week", () => {
  for (const options of [null, false, "week", [], { mode: "other", now: NaN }, { now: Infinity }]) {
    const view = createView([], options);
    assert.equal(view.mode, "all");
    assert.equal(view.weeks.length, 1);
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(view.week));
    assert.equal(new Date(view.weeks[0].start).getDay(), 1);
    assert.equal(view.gardens.length, 1);
  }
});

test("local weeks span DST transitions by calendar dates rather than fixed 168-hour intervals", () => {
  const modulePath = require.resolve("../garden-layout.js");
  const source = `
    const assert = require("node:assert/strict");
    const { createView } = require(${JSON.stringify(modulePath)});
    function at(month, day, hour = 0, minute = 0, second = 0, ms = 0) {
      return new Date(2026, month - 1, day, hour, minute, second, ms).getTime();
    }
    for (const [month, sunday, monday, key, hours] of [
      [3, 8, 9, "2026-03-02", 167], [11, 1, 2, "2026-10-26", 169]
    ]) {
      const plants = [
        { id: "sunday", createdAt: 0, bloomAt: at(month, sunday, 23, 59, 59, 999) },
        { id: "monday", createdAt: 1, bloomAt: at(month, monday) }
      ];
      const view = createView(plants, { mode: "week", now: at(month, sunday, 12) });
      const current = view.weeks.find((week) => week.current);
      assert.equal(view.week, key);
      assert.equal((current.end - current.start) / 3600000, hours);
      assert.equal(new Date(current.start).getHours(), 0);
      assert.equal(new Date(current.end).getHours(), 0);
      assert.equal(new Date(current.end).getDay(), 1);
      assert.equal(current.end, at(month, monday));
      assert.deepEqual(view.layout.plots.map(({ plant }) => plant.id), ["sunday"]);
    }
  `;
  const result = spawnSync(process.execPath, ["-e", source], {
    env: { ...process.env, TZ: "America/New_York" }, encoding: "utf8", timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});

test("an immutable archive selector reuses a view without reading any archive entries on a hit", () => {
  const plants = Object.freeze(flowers(5001).map((plant) => Object.freeze({
    ...plant, bloomAt: localAt(2026, 10, 25), targetMs: 60000,
  })));
  let reads = 0;
  const archive = new Proxy(plants, { get(target, property, receiver) {
    reads++;
    return Reflect.get(target, property, receiver);
  } });
  const select = createViewSelector();
  const first = select(archive, { mode: "week", now: localAt(2026, 10, 25), page: 200 });
  const before = reads;
  const again = select(archive, { mode: "week", now: localAt(2026, 10, 25, 23), page: "200" });
  assert.strictEqual(again, first);
  assert.equal(reads, before, "A polling cache hit must not inspect length, filter, ids or records");
  assert.equal(again.total, 5001);
  assert.deepEqual(again.layout.plots.map(({ plant }) => plant.id), ["plant-5000"]);
});

test("a replaced archive invalidates the selector even when ids and length are unchanged", () => {
  const now = localAt(2026, 10, 25);
  const plants = Object.freeze([Object.freeze({ ...bloomed("same", now - 60000, now), targetMs: 60000 })]);
  const select = createViewSelector();
  const first = select(plants, { mode: "week", now });
  const changed = Object.freeze([Object.freeze({ ...plants[0], name: "A new name", taskNote: "New memory", variant: "hidden" })]);
  const next = select(changed, { mode: "week", now });
  assert.notStrictEqual(next, first);
  assert.equal(next.layout.plots[0].plant.name, "A new name");
  assert.equal(next.layout.plots[0].plant.taskNote, "New memory");
  assert.equal(next.layout.plots[0].plant.variant, "hidden");
  assert.deepEqual(next, createView(changed, { mode: "week", now }));
  assert.notStrictEqual(createView(changed, { now }), createView(changed, { now }),
    "The original API remains uncached");
});

test("selector pages, scope changes and selected empty weeks retain ordinary view semantics", () => {
  const now = localAt(2026, 10, 25);
  const plants = Object.freeze(flowers(61).map((plant, index) => Object.freeze({
    ...plant, bloomAt: index < 51 ? now : localAt(2026, 10, 15), targetMs: 60000,
  })));
  const select = createViewSelector();
  let previous;
  for (const options of [
    { mode: "week", week: "2026-10-19", page: 0, now },
    { mode: "week", week: "2026-10-19", page: 1, now },
    { mode: "week", week: "2026-10-12", page: 0, now },
    { mode: "week", week: "9999-12-27", page: 0, now },
    { mode: "all", week: "9999-12-27", page: 2, now },
    { mode: "week", week: "2026-10-12", page: -8, now },
  ]) {
    const view = select(plants, options);
    assert.deepEqual(view, createView(plants, options));
    assert.notStrictEqual(view, previous);
    assert.strictEqual(select(plants, { ...options, now: now + 1000 }), view);
    previous = view;
  }
});

test("selector current-week markers refresh across midnight even with a fixed selected empty week", () => {
  const plants = Object.freeze([]);
  const select = createViewSelector();
  const options = { mode: "week", week: "9999-12-27" };
  const before = select(plants, { ...options, now: localAt(2026, 10, 25, 23, 59, 59, 999) });
  const afterOptions = { ...options, now: localAt(2026, 10, 26, 0) };
  const after = select(plants, afterOptions);
  assert.notStrictEqual(after, before);
  assert.equal(before.weeks.find((week) => week.current).key, "2026-10-19");
  assert.equal(after.weeks.find((week) => week.current).key, "2026-10-26");
  assert.equal(after.week, "9999-12-27");
  assert.equal(after.layout.total, 0);
  assert.deepEqual(after, createView(plants, afterOptions));
});

test("selector invalidates on timezone changes, including two zones sharing the same current offset", () => {
  const modulePath = require.resolve("../garden-layout.js");
  const source = `
    const assert = require("node:assert/strict");
    const { createView, createViewSelector } = require(${JSON.stringify(modulePath)});
    const plants = Object.freeze([{ id: "boundary", createdAt: 0, bloomAt: Date.UTC(2026, 9, 25, 23, 30) }]);
    const options = { mode: "week", now: Date.UTC(2026, 9, 26, 12) };
    const select = createViewSelector();
    const utc = select(plants, options);
    const offset = new Date(options.now).getTimezoneOffset();
    process.env.TZ = "Africa/Abidjan";
    assert.equal(new Date(options.now).getTimezoneOffset(), offset);
    const otherUtc = select(plants, options);
    assert.notStrictEqual(otherUtc, utc);
    assert.deepEqual(otherUtc, createView(plants, options));
    process.env.TZ = "Asia/Shanghai";
    const shanghai = select(plants, options);
    assert.notStrictEqual(shanghai, otherUtc);
    assert.equal(utc.layout.total, 0);
    assert.equal(shanghai.layout.total, 1);
    assert.deepEqual(shanghai, createView(plants, options));
  `;
  const result = spawnSync(process.execPath, ["-e", source], {
    env: { ...process.env, TZ: "UTC" }, encoding: "utf8", timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});
