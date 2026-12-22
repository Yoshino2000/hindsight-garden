// The current pot on Backglance's island. Backglance draws the island and counts the timer down, so
// the worker only sends a new layout when what it shows changes: another plant, stage, growing or
// not, the language, or a remaining time that drifted. The last plugin to call island.show holds
// the island, so sending less also leaves it to other plugins such as Focus for longer.
(function (root) {
  "use strict";

  const COLORS = {
    sunflower: "#f2b134",
    hydrangea: "#7fa7d9",
    tulip: "#e8768a",
    daisy: "#f3d36b",
    rose: "#d9576b",
    lavender: "#a88bd6",
    cosmos: "#e88fc0",
    lily: "#f0a8c0",
  };
  const STAGES = ["种子", "发芽", "长叶", "结花苞", "开花"];
  const DRIFT_MS = 3000;
  const RETRY_MS = 30000;
  const CALL_MS = 8000;

  // Backglance measures text by display width: wide (CJK, emoji) characters count 2.
  function isWide(code) {
    return (code >= 0x1100 && code <= 0x115f) || (code >= 0x231a && code <= 0x231b) ||
      (code >= 0x23e9 && code <= 0x23f3) || (code >= 0x2600 && code <= 0x27bf) ||
      (code >= 0x2b1b && code <= 0x2b1c) || code === 0x2b50 || code === 0x2b55 ||
      (code >= 0x2e80 && code <= 0x303e) || (code >= 0x3041 && code <= 0x33ff) ||
      (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0xa000 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f000 && code <= 0x1faff) || (code >= 0x20000 && code <= 0x3fffd);
  }
  function width(text) {
    let total = 0;
    for (const char of text) total += isWide(char.codePointAt(0)) ? 2 : 1;
    return total;
  }
  // Island text is one line: control characters become spaces, and long text ends in "…".
  function fit(value, max) {
    const text = String(value ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
    if (width(text) <= max) return text;
    let out = "";
    for (const char of text) {
      if (width(out + char) + 1 > max) break;
      out += char;
    }
    return out.trimEnd() + "…";
  }

  function iso(ms) {
    return new Date(ms).toISOString();
  }

  // What the island shows for this state, or null when it shows nothing.
  function content(state, now, i18n) {
    const plant = state?.active;
    if (!plant || state.island === false) return null;
    const { t } = i18n;
    const core = root.GardenCore;
    const species = core.SPECIES.find((item) => item.id === plant.species) || core.SPECIES[0];
    const color = COLORS[species.id] || COLORS.sunflower;
    const stage = Math.min(3, core.stage(plant.progressMs, plant.targetMs));
    const growing = !state.paused && core.matches(plant.rules, state.focus);
    const left = Math.max(1000, plant.targetMs - plant.progressMs);
    const start = now - (plant.targetMs - left);
    const timer = { type: "timer", start: iso(start), end: iso(now + left), color };
    if (!growing) timer.pausedAt = iso(now);
    const status = growing ? t("正在长") : state.paused ? t("暂停了") : t("没在长");
    const stageName = t(STAGES[stage]);
    const name = fit(plant.name, 12) || fit(t(species.name), 12);
    return {
      closed: {
        left: { type: "text", text: [{ text: fit(stageName, 6), color, bold: true }] },
        right: timer,
      },
      open: {
        topRight: { type: "text", text: [{ text: name, bold: true },
          { text: " " + fit(`· ${t(species.name)}`, 19 - width(name)), dim: true }] },
        left: [
          { type: "text", text: [{ text: fit(stageName, 8), color, bold: true }], sub: fit(status, 14), size: "large" },
          { type: "cells", colors: [0, 1, 2, 3].map((index) => index < stage ? color : null), columns: 4, current: stage },
        ],
        right: [
          timer,
          state.paused ? { type: "button", id: "resume", icon: "Play" } : { type: "button", id: "pause", icon: "Pause" },
        ],
        bottomRight: { type: "text", text: [{ text: fit(t("一共 {0}", minutesText(plant.targetMs, t)), 20), dim: true }] },
      },
    };
  }

  function minutesText(ms, t) {
    const value = ms / 60000;
    return value < 1 ? t("{0} 秒", Math.floor(value * 60)) : t("{0} 分钟", Number(value.toFixed(1)));
  }

  // Everything but the timer's moving clock. A paused timer shows the same time left at any `now`.
  function signature(value) {
    if (!value) return "hidden";
    return JSON.stringify(value, (key, item) =>
      key === "start" || key === "end" || key === "pausedAt" ? undefined : item);
  }

  function withTimeout(promise) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("island request timed out")), CALL_MS);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  // One sender per worker. Calls go out one at a time, outside the store queue, so a slow island
  // never delays focus or growth. A failure waits RETRY_MS before trying again.
  function createSync(call, log = () => {}) {
    let shown = null;
    let shownEnd = null;
    let retryAt = -Infinity;
    let chain = Promise.resolve();
    function sync(state, now, i18n) {
      const next = content(state, now, i18n);
      const key = signature(next);
      const end = next ? Date.parse(next.closed.right.end) : null;
      const running = next && !next.closed.right.pausedAt;
      if (key === shown && !(running && Math.abs(end - shownEnd) > DRIFT_MS)) return chain;
      if (now < retryAt) return chain;
      shown = key;
      shownEnd = end;
      chain = chain.then(() => withTimeout(Promise.resolve().then(() =>
        next ? call("island.show", next) : call("island.hide", {}))))
        .catch((error) => {
          shown = null;
          retryAt = now + RETRY_MS;
          log(error);
        });
      return chain;
    }
    return { sync, idle: () => chain };
  }

  const api = { COLORS, content, signature, createSync, width, fit };
  root.GardenIsland = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
