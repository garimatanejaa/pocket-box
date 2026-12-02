import { test } from "node:test";
import assert from "node:assert/strict";
import { nextChoice, due, label, careLines, agentLines, stamp, snoozed, REMINDERS } from "../src/alerts.js";
import { createEngine } from "../src/engine.js";
import { grid } from "../src/screen.js";
import { createStats } from "../src/scenes/stats.js";
import { createStore, migrate } from "../src/store.js";
import { createHub } from "../src/scenes/hub.js";
import { createAgentWatcher } from "../src/agent.js";
import { IW } from "../src/config.js";
import { newPet } from "../src/pets.js";

const text = (g) => g.map((r) => r.join("")).join("\n");

test("reminder settings cycle through their choices and wrap to off", () => {
  for (const kind of Object.keys(REMINDERS)) {
    const c = REMINDERS[kind].choices;
    let m = 0;
    const seen = c.map(() => (m = nextChoice(kind, m)));
    assert.deepEqual(seen, [...c.slice(1), 0]);
  }
  assert.equal(label(0), "off");
  assert.equal(label(30), "30m");
});

test("due only when on and the interval passed; snooze returns in 5 minutes", () => {
  assert.equal(due(0, 10 * 60000, 0), false);
  assert.equal(due(0, 14 * 60000, 15), false);
  assert.equal(due(0, 15 * 60000, 15), true);
  const now = 1e9;
  assert.equal(due(snoozed(now, 45), now + 4 * 60000, 45), false);
  assert.equal(due(snoozed(now, 45), now + 5 * 60000, 45), true);
});

test("care banners fit the LCD, show the pet's name, and animate", () => {
  const pet = { ...newPet([]), name: "Waffle", type: "bird", xp: 30 };
  for (const kind of ["water", "eyes"]) {
    const frames = new Set();
    for (let n = 0; n < 8; n++) {
      const lines = careLines(kind, pet, n, { left: 12 });
      assert.ok(lines.every((l) => l.length <= IW - 4), lines.join("|"));
      const g = grid();
      stamp(g, lines);
      assert.match(text(g), /Waffle/);
      frames.add(lines.join("\n"));
    }
    assert.ok(frames.size > 1, `${kind} banner animates`);
  }
  assert.match(careLines("water", pet, 0)[0], /glug/);
  assert.match(careLines("eyes", pet, 0, { left: 0 }).at(-1), /d done/);
  assert.match(careLines("eyes", pet, 0, { left: 9 }).at(-1), /look/);
  assert.match(agentLines("codex")[0], /CODEX NEEDS YOU/);
});

test("overlay swallows keys, only flashes when asked, and passes keys on once gone", () => {
  const frames = [];
  const keys = [];
  let up = { flash: false, lines: () => agentLines("claude"), key: (k) => k === "d" && (up = null) };
  const e = createEngine({ write: (s) => frames.push(s), statusLines: () => [], overlay: () => up });
  e.go({ ms: 1e9, tick() {}, key: (k) => keys.push(k), render: grid, footer: () => ["", ""] });
  e.key("x");
  assert.deepEqual(keys, [], "key went to the overlay, not the scene");
  e.key("d");
  e.key("x");
  assert.deepEqual(keys, ["x"]);
  up = { flash: true, lines: () => ["hi"], key() {} };
  const [a, b] = [(e.draw(), frames.at(-1)), (e.draw(), frames.at(-1))];
  assert.notEqual(a, b, "flash alternates colours");
  e.stop();
});

test("store.care pays coins, counts today, and keeps a daily streak", () => {
  const s = createStore("/nonexistent-dir/x.json");
  const day = 864e5;
  const t0 = new Date(2026, 5, 10, 12).getTime();
  const coins = s.state.coins;
  s.care("water", 2, t0);
  s.care("water", 2, t0 + 1000);
  s.care("eyes", 1, t0 + 2000);
  assert.deepEqual(s.careToday(t0 + 3000), { glasses: 2, breaks: 1, streak: 1 });
  assert.equal(s.state.coins, coins + 5);
  s.care("water", 2, t0 + day);
  assert.deepEqual(s.careToday(t0 + day), { glasses: 1, breaks: 0, streak: 2 });
  assert.equal(s.careToday(t0 + 3 * day).streak, 0, "missed days break the streak");
  s.care("water", 2, t0 + 3 * day);
  assert.equal(s.careToday(t0 + 3 * day).streak, 1);
  assert.equal(migrate({}).care.glasses, 0);
});

test("stats screen sets water and eye reminders and shows today's count", () => {
  const state = migrate({});
  const store = { state, save() {}, toggle() {}, set: (k, v) => (state.settings[k] = v), gameStats: () => ({ plays: 0, ms: 0, coins: 0 }), high: () => 0, careToday: () => ({ glasses: 3, breaks: 1, streak: 2 }) };
  const stats = createStats({ store, games: [], back() {} });
  const t = () => text(stats.render());
  assert.match(t(), /water 3 today {2}streak 2d {2}eyes 1/);
  assert.match(t(), /w water off e eye off/);
  stats.key("w");
  stats.key("e");
  assert.match(t(), /w water 15m e eye 20m/);
});

test("agent mood: needs beats done, then fades; hub pets react", () => {
  let sessions = [{ id: "a", agent: "claude", state: "working", ts: 1, since: 0 }];
  const w = createAgentWatcher(() => sessions);
  assert.equal(w.mood(), null);
  sessions = [{ ...sessions[0], state: "idle", ts: 2 }];
  w.poll();
  assert.equal(w.mood(), "done");
  sessions = [{ ...sessions[0], state: "needs", ts: 3 }];
  w.poll();
  assert.equal(w.mood(), "needs");

  const state = migrate({});
  state.pets = [{ ...newPet([]), xp: 30 }];
  let re = null;
  const hub = createHub({ store: { state, save() {} }, games: [], play() {}, openMenu() {}, openStats() {}, quit() {}, reaction: () => re });
  const calm = text(hub.render());
  re = "done";
  hub.tick(); // odd tick: the cheering frame
  assert.notEqual(text(hub.render()), calm, "pet cheers");
  re = "needs";
  assert.match(text(hub.render()), /!/, "pet panics with a !");
});
