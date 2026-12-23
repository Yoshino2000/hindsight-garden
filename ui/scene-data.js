// What the yard looks like: where flowers stand, how big they are, and what has been added so far.
(function (root) {
  "use strict";
  const HOUR = 3600000;
  // Foot of each flower in planting order, in percent of the picture's width and height.
  const TALL = [[68.12, 42.5], [56.25, 62.92], [28.12, 26.17], [76.25, 26.67], [85.0, 63.5], [53.75, 42.33], [14.75, 27.17], [77.5, 51.0], [31.25, 43.92], [70.62, 62.5], [83.5, 32.33], [41.25, 27.25], [81.88, 41.83], [11.5, 62.0], [62.5, 69.67], [62.5, 49.67], [20.62, 33.67], [62.5, 26.5], [26.5, 50.0], [76.5, 69.83], [69.38, 32.83], [34.38, 33.92], [26.5, 61.5], [89.0, 69.17], [88.5, 48.17]];
  const WIDE = [[65.33, 33.5], [79.33, 57.5], [19.47, 32.5], [57.47, 59.2], [70.0, 57.0], [73.67, 32.5], [24.67, 57.5], [39.0, 32.5], [85.67, 34.0], [84.0, 65.5], [14.0, 41.5], [56.0, 33.0], [88.33, 56.5], [74.0, 65.2], [60.67, 41.8], [11.2, 33.8], [15.33, 57.0], [89.33, 40.8], [28.67, 65.2], [48.13, 65.2], [70.0, 41.8], [22.67, 41.4], [41.33, 40.2], [19.33, 65.2], [27.0, 33.5]];
  // The longer the goal, the bigger the plant.
  const SIZES = [["large", 2 * HOUR], ["medium", 45 * 60000], ["small", 0]];
  // Added once the flowers in the garden took this many hours. The pictures rely on this order:
  // the tree and its bushes are drawn around the shed and the lantern.
  const ITEMS = [["pond", 5], ["shed", 20], ["lantern", 50], ["tree", 100], ["cat", 200]];

  function size(targetMs) {
    // Flowers from before goals were stored keep the size they always had.
    if (!Number.isFinite(targetMs) || targetMs <= 0) return "medium";
    return SIZES.find(([, from]) => targetMs >= from)[0];
  }

  function items(totalMs) {
    return ITEMS.filter(([, hours]) => totalMs >= hours * HOUR).map(([id]) => id);
  }

  function next(totalMs) {
    const found = ITEMS.find(([, hours]) => totalMs < hours * HOUR);
    return found ? { id: found[0], leftMs: found[1] * HOUR - totalMs } : null;
  }

  const api = { TALL, WIDE, ITEMS, size, items, next };
  root.GardenScene = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
