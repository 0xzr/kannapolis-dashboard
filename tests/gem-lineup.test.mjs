// Only a local stub for the countdown, never a browser or external request.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.location = { search: "" };
const { gemLineup, countdown, whenText } = await import("../site/js/sections/gem.js");
delete globalThis.location;

const NativeDate = Date;
function clock(t, iso) {
  let now = NativeDate.parse(iso);
  globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  t.after(() => { globalThis.Date = NativeDate; });
  return (stamp) => { now = NativeDate.parse(stamp); };
}

const current = { title: "Feature", start: "2026-12-03", end: "2026-12-16", rating: "PG" };
const opening = { title: "Premiere", start: "2026-12-17", end: "2027-01-06", rating: "G", countdown: true };

test("unknown date text is not evidence a film is already playing", t => {
  clock(t, "2026-12-16T10:00Z");
  const unknown = { ...opening, start: null, end: null, dates: "Coming in January" };
  assert.equal(gemLineup({ films: [unknown, current] }).now, current);
  assert.equal(gemLineup({ films: [unknown] }).now, null);
  assert.deepEqual(gemLineup({ films: [unknown] }).next, [unknown]);
  const fallback = { ...unknown, dates: null }; // explicitly supplied by the Now-Playing page
  assert.equal(gemLineup({ films: [fallback, unknown] }).now, fallback);
});

test("a film with no known end date cannot throw while formatting the listing", t => {
  clock(t, "2026-12-16T10:00Z");
  assert.equal(whenText({ ...current, end: null }), "");
});

test("the opening timer releases itself even when its widget stays mounted", t => {
  const set = clock(t, "2026-12-16T06:00Z");
  const old = { Node: globalThis.Node, document: globalThis.document, setInterval, clearInterval };
  t.after(() => {
    for (const [k, v] of Object.entries(old)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  const timers = new Set();
  globalThis.Node = class {
    isConnected = true;
    dataset = {};
    append() {}
    setAttribute() {}
  };
  globalThis.document = { head: new Node(), createElement: () => new Node(), createTextNode: String };
  globalThis.setInterval = fn => { timers.add(fn); return fn; };
  globalThis.clearInterval = fn => timers.delete(fn);
  assert.ok(countdown({ films: [opening] }));
  assert.equal(timers.size, 1);
  set("2026-12-18T06:00Z");
  for (const tick of [...timers]) tick();
  assert.equal(timers.size, 0);
});
