"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../core.js");
const I18n = require("../i18n.js");
const island = require("../island.js");

const zh = I18n.create("zh-CN");
const NOW = Date.parse("2026-11-01T10:00:00Z");

function stateWith(overrides = {}, plant = {}) {
  return {
    ...core.initialState(),
    active: {
      id: "p1", name: "阅读绣球", species: "hydrangea", targetMs: 60 * 60000, progressMs: 15 * 60000,
      rules: [{ type: "app", value: "reader", exact: true }], penalty: { enabled: false, kind: "percent", amount: 10, graceSeconds: 30 },
      createdAt: 0, ...plant,
    },
    focus: { app: "reader" },
    ...overrides,
  };
}

// The limits Hindsight checks, from its island component docs.
function checkLimits(content) {
  const runs = (component) => typeof component.text === "string" ? [component.text]
    : component.text.map((run) => typeof run === "string" ? run : run.text);
  const total = (component) => runs(component).reduce((sum, text) => sum + island.width(text), 0);
  for (const component of [content.closed.left, content.closed.right]) {
    if (component.type === "text") assert.ok(total(component) <= 6, JSON.stringify(component));
  }
  assert.ok(total(content.open.topRight) <= 20);
  assert.ok(total(content.open.bottomRight) <= 20);
  const [large, cells] = content.open.left;
  assert.ok(total(large) <= 8 && island.width(large.sub) <= 14);
  assert.ok(cells.colors.length <= 60 && cells.current < cells.colors.length);
  for (const component of [content.closed.left, content.open.topRight, content.open.bottomRight, large])
    for (const text of runs(component)) assert.ok(text.length > 0 && !/[\p{Cc}]/u.test(text));
  const timer = content.closed.right;
  assert.ok(Date.parse(timer.start) < Date.parse(timer.end));
  if (timer.pausedAt) {
    const at = Date.parse(timer.pausedAt);
    assert.ok(at >= Date.parse(timer.start) && at <= Date.parse(timer.end));
  }
}

test("the island shows nothing without a pot or when it is switched off", () => {
  assert.equal(island.content(core.initialState(), NOW, zh), null);
  assert.equal(island.content(stateWith({ island: false }), NOW, zh), null);
});

test("a growing pot shows its stage and a running countdown to bloom", () => {
  const content = island.content(stateWith(), NOW, zh);
  checkLimits(content);
  assert.equal(content.closed.left.text[0].text, "发芽");
  assert.equal(content.closed.right.end, new Date(NOW + 45 * 60000).toISOString());
  assert.equal(content.closed.right.start, new Date(NOW - 15 * 60000).toISOString());
  assert.equal(content.closed.right.pausedAt, undefined);
  assert.equal(content.open.left[0].sub, "正在生长");
  assert.deepEqual(content.open.left[1].colors, [island.COLORS.hydrangea, null, null, null]);
  assert.equal(content.open.left[1].current, 1);
  assert.deepEqual(content.open.right[1], { type: "button", id: "pause", icon: "Pause" });
  assert.equal(content.open.bottomRight.text[0].text, "目标 60 分钟");
});

test("a pot that is not growing holds its countdown, and a paused one offers to resume", () => {
  const waiting = island.content(stateWith({ focus: { app: "browser" } }), NOW, zh);
  assert.equal(waiting.closed.right.pausedAt, new Date(NOW).toISOString());
  assert.equal(waiting.open.left[0].sub, "暂未生长");
  assert.equal(waiting.open.right[1].id, "pause");
  const paused = island.content(stateWith({ paused: true }), NOW, zh);
  checkLimits(paused);
  assert.equal(paused.open.left[0].sub, "已暂停");
  assert.deepEqual(paused.open.right[1], { type: "button", id: "resume", icon: "Play" });
  const fresh = island.content(stateWith({ paused: true }, { progressMs: 0 }), NOW, zh);
  checkLimits(fresh);
  assert.equal(fresh.closed.right.pausedAt, fresh.closed.right.start);
});

test("long names and every language stay inside the island's width limits", () => {
  const name = "一个非常非常长的花名\n带换行和\u0007控制字符";
  for (const language of ["zh-CN", "en", "ja"]) {
    for (const progressMs of [0, 15 * 60000, 31 * 60000, 59 * 60000 + 59000]) {
      for (const overrides of [{}, { paused: true }, { focus: null }]) {
        const content = island.content(stateWith(overrides, { name, progressMs, species: "lavender" }), NOW, I18n.create(language));
        checkLimits(content);
      }
    }
  }
  const content = island.content(stateWith({}, { name: "Lavender for a very long reading afternoon" }), NOW, I18n.create("en"));
  assert.equal(content.open.topRight.text[0].text, "Lavender fo…");
  assert.equal(I18n.create("ja").t("暂未生长"), "成長待ち");
});

test("the sender skips unchanged layouts, follows drift and retries a failure after 30 s", async () => {
  const calls = [];
  let fail = false;
  const sync = island.createSync(async (method, params) => {
    calls.push([method, params]);
    if (fail) throw new Error("no island");
  });
  const plant = (minutes) => stateWith({}, { progressMs: minutes * 60000 });
  await sync.sync(plant(15), NOW, zh);
  // Two seconds of growth over two seconds of clock leave the bloom time where it was.
  await sync.sync(stateWith({}, { progressMs: 15 * 60000 + 2000 }), NOW + 2000, zh);
  assert.equal(calls.length, 1);
  // A deduction moves the bloom time by more than the drift allowance.
  await sync.sync(stateWith({}, { progressMs: 10 * 60000 }), NOW + 4000, zh);
  assert.equal(calls.length, 2);
  // Not growing: the countdown holds, and later ticks need nothing new.
  await sync.sync(stateWith({ focus: null }, { progressMs: 10 * 60000 }), NOW + 6000, zh);
  await sync.sync(stateWith({ focus: null }, { progressMs: 10 * 60000 }), NOW + 60000, zh);
  assert.equal(calls.length, 3);
  assert.ok(calls[2][1].closed.right.pausedAt);
  fail = true;
  await sync.sync(core.initialState(), NOW + 61000, zh);
  assert.deepEqual(calls[3], ["island.hide", {}]);
  await sync.sync(core.initialState(), NOW + 62000, zh);
  assert.equal(calls.length, 4);
  fail = false;
  await sync.sync(core.initialState(), NOW + 91000, zh);
  assert.equal(calls.length, 5);
  await sync.sync(core.initialState(), NOW + 93000, zh);
  assert.equal(calls.length, 5);
});
