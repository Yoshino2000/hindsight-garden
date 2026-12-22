// Applies the colour scheme before the first paint. The saved choice lives in the plugin
// database; this cache only avoids a light flash while the store loads. "auto" follows the system,
// since Backglance does not tell plugin pages which theme it uses.
(function (root) {
  "use strict";
  const doc = root.document.documentElement;
  const media = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;
  let choice = "auto";
  try {
    const cached = root.localStorage?.getItem("garden-scheme");
    if (cached === "light" || cached === "dark") choice = cached;
  } catch (_) { /* Storage may be unavailable; follow the system. */ }
  function apply() {
    const dark = choice === "dark" || (choice === "auto" && Boolean(media?.matches));
    doc.dataset.scheme = dark ? "dark" : "light";
  }
  media?.addEventListener?.("change", apply);
  apply();
  root.GardenScheme = {
    get choice() { return choice; },
    set(value) {
      const next = value === "light" || value === "dark" ? value : "auto";
      // Re-read the system scheme on every call too, in case its change event never arrives.
      if (next === choice) return apply();
      choice = next;
      try {
        if (next === "auto") root.localStorage?.removeItem("garden-scheme");
        else root.localStorage?.setItem("garden-scheme", next);
      } catch (_) { /* The database still holds the choice. */ }
      apply();
    },
  };
})(self);
