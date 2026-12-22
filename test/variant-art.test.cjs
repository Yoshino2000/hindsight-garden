"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const C = require("../core.js"), V = require("../ui/variants.js");

function size(name) {
  const data = readFileSync(join(__dirname, "..", "assets", name));
  assert.equal(data.subarray(1, 4).toString(), "PNG", name);
  assert.ok([3, 6].includes(data[25]), `${name} keeps its transparent background`);
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

test("every flower has its own rare color, name and pictures", () => {
  assert.deepEqual(Object.keys(V.PALETTES), C.SPECIES.map((item) => item.id));
  assert.equal(new Set(Object.values(V.PALETTES).map((item) => item.name)).size, 8);
  for (const [id, { name, color }] of Object.entries(V.PALETTES)) {
    assert.match(color, /^#[\da-f]{6}$/i, id);
    assert.ok(name.endsWith(C.SPECIES.find((item) => item.id === id).name), name);
    const [width, height] = size(`${id}.png`);
    assert.equal(width % 5, 0, `${id} has five equal stages`);
    assert.ok(width > height);
    for (const suffix of ["", "-small", "-large"])
      assert.deepEqual(size(`garden/${id}${suffix}-hidden.png`), size(`garden/${id}${suffix}.png`), id + suffix);
  }
});
