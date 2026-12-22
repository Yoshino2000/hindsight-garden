// Small things that move in the yard. One timer per visitor; CSS does every flight and drop.
(function (root) {
  "use strict";

  function createVisitors(bird, butterfly, environment = {}) {
    const random = environment.random || Math.random;
    const now = environment.now || Date.now;
    const schedule = environment.setTimeout || setTimeout;
    const cancel = environment.clearTimeout || clearTimeout;
    let running = false;
    const visitors = [
      { node: bird, names: ["bird-blue", "bird-robin", "bird-finch"], min: 15000, max: 30000, remaining: 2500 },
      { node: butterfly, names: ["butterfly", "butterfly-amber", "butterfly-blue"], min: 24000, max: 40000, remaining: 6000 },
    ];

    function arm(visitor) {
      visitor.deadline = now() + visitor.remaining;
      visitor.timer = schedule(() => {
        visitor.timer = null;
        if (!running) return;
        const name = visitor.names[Math.floor(random() * visitor.names.length)];
        visitor.node.querySelector(".visitor-art").style.backgroundImage = `url("../assets/ambience/${name}.png")`;
        visitor.node.dataset.kind = name;
        visitor.node.dataset.direction = random() < 0.5 ? "left" : "right";
        visitor.node.style.setProperty("--flight-y", `${18 + random() * 9}%`);
        visitor.node.dataset.visiting = "true";
        visitor.remaining = visitor.min + Math.floor(random() * (visitor.max - visitor.min + 1));
        arm(visitor);
      }, visitor.remaining);
    }

    for (const visitor of visitors) {
      visitor.node.addEventListener("animationend", (event) => {
        if (event.target.classList?.contains("visitor-flight")) visitor.node.dataset.visiting = "false";
      });
    }

    return {
      setRunning(value) {
        if (running === value) return;
        running = value;
        for (const visitor of visitors) {
          if (running) arm(visitor);
          else {
            // display:none cancels a CSS route. End that visit explicitly rather than
            // restarting it into the already scheduled next visitor when shown again.
            visitor.node.dataset.visiting = "false";
            if (visitor.timer != null) {
              cancel(visitor.timer);
              visitor.timer = null;
              visitor.remaining = Math.max(0, visitor.deadline - now());
            }
          }
        }
      },
    };
  }

  // Rain, fireflies and petals. All of them are in the page; the theme decides which ones show.
  // [kind, left %, top % where it starts, delay in seconds]
  const EFFECTS = [
    ...Array.from({ length: 22 }, (_, i) => ["rain-drop", (i * 41 + 3) % 98, (i * 37) % 70, (i * 0.23) % 0.9]),
    ...[[12, 30, 0], [31, 47, 1.8], [48, 22, 3.1], [66, 55, 0.9], [84, 38, 2.4], [25, 66, 4]].map((at) => ["firefly", ...at]),
    ...[[6, 6, 0], [16, 2, 5], [28, 9, 9], [38, 4, 2.5], [22, 12, 12], [45, 1, 7]].map((at) => ["petal", ...at]),
  ];

  function createThemeEffects(scene) {
    if (!scene || scene.classList.contains("garden-miniature")) return null;
    const existing = scene.querySelector(".theme-effects");
    if (existing) return existing;
    const make = scene.ownerDocument;
    const effects = make.createElement("div");
    effects.className = "theme-effects";
    effects.setAttribute("aria-hidden", "true");
    for (const [kind, x, y, delay] of EFFECTS) {
      const item = make.createElement("span");
      item.className = kind;
      item.style.left = `${x}%`;
      item.style.top = `${y}%`;
      item.style.animationDelay = `${-delay}s`;
      effects.append(item);
    }
    scene.append(effects);
    return effects;
  }

  root.GardenAmbience = { createVisitors, createThemeEffects };
  if (typeof module !== "undefined" && module.exports) module.exports = root.GardenAmbience;
})(typeof globalThis !== "undefined" ? globalThis : self);
