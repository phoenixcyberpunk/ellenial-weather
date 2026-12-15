// Run with: node --test
const test = require("node:test");
const assert = require("node:assert");
const { uvByDate } = require("../lib/sources/openmeteo");

test("daily UV: middle value of the models that have one, per date", () => {
  const uv = uvByDate({
    time: ["2026-06-15", "2026-06-16", "2026-06-17"],
    uv_index_max_ecmwf_ifs: [6.2, 3, null],
    uv_index_max_icon_seamless: [5.8, null, null],
    uv_index_max_gfs_seamless: [7.1, 4, null]
  });
  assert.deepStrictEqual(uv, { "2026-06-15": 6.2, "2026-06-16": 3.5 });
});

test("daily UV: a plain uv_index_max column works too, and nothing breaks without daily data", () => {
  assert.deepStrictEqual(uvByDate({ time: ["2026-12-15"], uv_index_max: [0.4] }), { "2026-12-15": 0.4 });
  assert.deepStrictEqual(uvByDate(undefined), {});
  assert.deepStrictEqual(uvByDate({ time: ["2026-12-15"] }), {});
});
