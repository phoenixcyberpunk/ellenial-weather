// Every text in the page has a Swedish version, and {placeholders} match in both languages.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const window = {};
new Function("window", read("sv.js"))(window);
const SV = window.ELLENIAL_SV;

test("every tx() text is in sv.js", () => {
  const missing = [];
  for (const file of ["app.js", "usually.js", "place.js"]) {
    for (const m of read(file).matchAll(/\btx\((?:[^"()]*\? *)?"((?:[^"\\]|\\.)*)"(?! \+)/g)) {
      const key = JSON.parse('"' + m[1] + '"');
      if (!Object.hasOwn(SV, key)) missing.push(file + ": " + key);
    }
  }
  assert.deepEqual(missing, []);
});

test("placeholders match", () => {
  const names = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [en, sv] of Object.entries(SV)) assert.equal(names(sv), names(en), en);
});
